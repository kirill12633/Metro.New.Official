// lang-selector.js — Метро New · выбор языка
// Версия: 2.0.0
// Один статический файл, сервер не нужен.
// Подключайте ПОСЛЕ cookies.js:  <script src=".../cookies.js"></script> <script src=".../lang-selector.js"></script>
//
// Как хранится выбор (согласовано с cookies.js):
//   есть согласие на «функциональные» cookie  → localStorage (на rememberDays дней), cookies.js продублирует в cookie
//   согласия нет / отказ                      → sessionStorage (до закрытия вкладки)
// Ключи: metro_new_language (язык), metro_new_language_selected (время выбора). Старые ключи
// metro_lang_selected / metro_lang_timer_start читаются и удаляются.
//
// Своя кнопка «Язык» в шапке сайта:  <button onclick="LangSelector.show()">Язык</button>

(function (window, document) {
    'use strict';

    if (window.LangSelector && window.LangSelector.version) return; // защита от двойной загрузки

    // ========== КОНФИГУРАЦИЯ ==========
    const CONFIG = Object.freeze({
        version: '2.0.0',
        rememberDays: 365,        // как долго помнить выбор (раньше в тексте было «24 часа», а в коде 365 дней)
        autoRedirect: true,       // с сохранённым языком переводить страницу на нужную языковую версию
        baseUrl: 'https://kirill12633.github.io/Metro.New.Official/'
    });

    const LANGS = {
        ru: { name: 'Русский', en: 'Russian', available: true },
        en: { name: 'English', en: 'English', available: true },
        uk: { name: 'Українська', en: 'Ukrainian', available: false },
        kk: { name: 'Қазақша', en: 'Kazakh', available: false },
        be: { name: 'Беларуская', en: 'Belarusian', available: false },
        de: { name: 'Deutsch', en: 'German', available: false },
        es: { name: 'Español', en: 'Spanish', available: false },
        fr: { name: 'Français', en: 'French', available: false },
        zh: { name: '中文', en: 'Chinese', available: false },
        ja: { name: '日本語', en: 'Japanese', available: false }
    };
    Object.keys(LANGS).forEach(function (k) { Object.freeze(LANGS[k]); });
    Object.freeze(LANGS);
    const CODES = Object.keys(LANGS);

    const KEY_LANG = 'metro_new_language';
    const KEY_TS = 'metro_new_language_selected';
    const LEGACY_LANG = 'metro_lang_selected';
    const LEGACY_TS = 'metro_lang_timer_start';
    const KEY_REDIRECTED = 'metro_lang_redirected';

    // ========== ТЕКСТЫ ==========
    const STR = {
        ru: {
            title: 'Выберите язык',
            sub: 'Choose your language',
            close: 'Закрыть',
            soon: 'Скоро',
            forYou: 'Для вас',
            current: 'Выбран',
            wip: 'Этот язык пока в разработке',
            chosen: 'Выбран язык: ',
            hintPersist: 'Выбор запомнится на год',
            hintSession: 'Выбор действует, пока открыта вкладка: функциональные cookie не разрешены',
            hintMemory: 'Браузер блокирует хранение данных: выбор действует только на этой странице'
        },
        en: {
            title: 'Choose your language',
            sub: 'Выберите язык',
            close: 'Close',
            soon: 'Soon',
            forYou: 'For you',
            current: 'Selected',
            wip: 'This language is still in development',
            chosen: 'Language selected: ',
            hintPersist: 'Your choice is remembered for a year',
            hintSession: 'Your choice lasts while this tab is open: functional cookies are not allowed',
            hintMemory: 'Your browser blocks storage: the choice only lasts on this page'
        }
    };

    function browserLang() {
        const l = ((navigator.language || navigator.userLanguage || 'en') + '').slice(0, 2).toLowerCase();
        return LANGS[l] ? l : 'en';
    }
    function uiLang() {
        const p = pageLang();
        if (p === 'ru' || p === 'en') return p;
        return browserLang() === 'ru' ? 'ru' : 'en';
    }
    function t(key) { return STR[uiLang()][key]; }

    // ========== ХРАНИЛИЩЕ ==========
    function store(name) { try { return window[name]; } catch (e) { return null; } }

    function persistentAllowed() {
        const M = window.MetroNewCookies;
        if (!M || typeof M.hasConsent !== 'function') return true;   // cookies.js не подключён — ограничений нет
        return M.hasConsent('functional') === true;
    }

    function readFrom(st, kLang, kTs) {
        if (!st) return null;
        try {
            const lang = st.getItem(kLang);
            if (!lang) return null;
            const ts = parseInt(st.getItem(kTs), 10);
            return { lang: lang, ts: isFinite(ts) ? ts : null };
        } catch (e) { return null; }
    }

    function validChoice(c) {
        if (!c || !Object.prototype.hasOwnProperty.call(LANGS, c.lang) || !LANGS[c.lang].available) return false;
        if (c.ts !== null && Date.now() - c.ts > CONFIG.rememberDays * 86400000) return false;   // срок вышел
        return true;
    }

    let memChoice = null;   // последний выбор на этой странице (всегда новее хранилища)

    function readChoice() {
        const cands = [
            memChoice,
            readFrom(store('localStorage'), KEY_LANG, KEY_TS),
            readFrom(store('sessionStorage'), KEY_LANG, KEY_TS),
            readFrom(store('localStorage'), LEGACY_LANG, LEGACY_TS)
        ];
        for (let i = 0; i < cands.length; i++) if (validChoice(cands[i])) return cands[i];
        return null;
    }

    function removeKeys(st, keys) {
        if (!st) return;
        keys.forEach(function (k) { try { st.removeItem(k); } catch (e) { /* ignore */ } });
    }

    // Возвращает, где сохранено: 'local' | 'session' | 'memory'
    function saveChoice(lang) {
        const ts = Date.now();
        memChoice = { lang: lang, ts: ts };
        const names = persistentAllowed() ? ['localStorage', 'sessionStorage'] : ['sessionStorage'];
        let mode = 'memory';
        for (let i = 0; i < names.length; i++) {
            const st = store(names[i]);
            if (!st) continue;
            try {
                st.setItem(KEY_LANG, lang);
                st.setItem(KEY_TS, String(ts));
                if (st.getItem(KEY_LANG) !== lang) continue;
                mode = names[i] === 'localStorage' ? 'local' : 'session';
                removeKeys(store(names[i] === 'localStorage' ? 'sessionStorage' : 'localStorage'), [KEY_LANG, KEY_TS]);
                break;
            } catch (e) { /* пробуем следующее хранилище */ }
        }
        removeKeys(store('localStorage'), [LEGACY_LANG, LEGACY_TS]);
        const M = window.MetroNewCookies;
        if (mode === 'local' && M && typeof M.syncLanguage === 'function') M.syncLanguage();
        return mode;
    }

    // Посетитель дал согласие на функциональные cookie уже ПОСЛЕ выбора языка — переносим выбор в постоянное хранилище
    window.addEventListener('metronew:consent', function () {
        if (!persistentAllowed()) return;
        const ss = store('sessionStorage'), ls = store('localStorage');
        try {
            const l = ss && ss.getItem(KEY_LANG);
            if (l && LANGS[l] && ls && !ls.getItem(KEY_LANG)) {
                ls.setItem(KEY_LANG, l);
                ls.setItem(KEY_TS, ss.getItem(KEY_TS) || String(Date.now()));
                removeKeys(ss, [KEY_LANG, KEY_TS]);
                if (window.MetroNewCookies && window.MetroNewCookies.syncLanguage) window.MetroNewCookies.syncLanguage();
            }
        } catch (e) { /* ignore */ }
    });

    // ========== АДРЕСА И ПЕРЕХОД ==========
    // Языковая папка сразу после /Metro.New.Official/ (или в корне при локальной проверке)
    const PATH_RE = new RegExp('^(.*\\/Metro\\.New\\.Official)?\\/(' + CODES.join('|') + ')(\\/|$)');

    function pageLang() {
        const m = window.location.pathname.match(PATH_RE);
        return m ? m[2] : null;
    }

    function baseHref() {
        const p = window.location.pathname;
        const i = p.indexOf('/Metro.New.Official/');
        return i !== -1 ? window.location.origin + p.slice(0, i) + '/Metro.New.Official/' : CONFIG.baseUrl;
    }

    function rootUrl(lang) { return baseHref() + lang + '/'; }

    // Та же страница на другом языке (если она в языковой папке)
    function deepUrl(lang) {
        if (!pageLang()) return null;
        const path = window.location.pathname.replace(PATH_RE, function (all, pre, l, tail) {
            return (pre || '') + '/' + lang + tail;
        });
        return window.location.origin + path + window.location.search + window.location.hash;
    }

    // Переходит на ту же страницу на нужном языке; если её нет — на главную языка
    function goTo(lang) {
        if (pageLang() === lang) return;
        const root = rootUrl(lang);
        const deep = deepUrl(lang);
        if (!deep || typeof window.fetch !== 'function') { window.location.assign(root); return; }
        let timer = null;
        const ctrl = typeof AbortController === 'function' ? new AbortController() : null;
        if (ctrl) timer = setTimeout(function () { ctrl.abort(); }, 2500);
        window.fetch(deep, { method: 'HEAD', cache: 'no-store', signal: ctrl ? ctrl.signal : undefined })
            .then(function (r) { clearTimeout(timer); window.location.assign(r.ok ? deep : root); })
            .catch(function () { clearTimeout(timer); window.location.assign(root); });
    }

    function maybeRedirect(lang) {
        if (!CONFIG.autoRedirect) return;
        if (window.location.pathname.indexOf('/language/') !== -1) return;
        if (pageLang() === lang) return;
        const ss = store('sessionStorage');
        try {                                              // один раз за сессию, чтобы не зацикливаться
            if (ss && ss.getItem(KEY_REDIRECTED)) return;
            if (ss) ss.setItem(KEY_REDIRECTED, '1');
        } catch (e) { /* ignore */ }
        goTo(lang);
    }

    // ========== ИНТЕРФЕЙС (Shadow DOM, стили сайта, без innerHTML и внешних иконок) ==========
    function h(tag, attrs) {
        const n = document.createElement(tag);
        const a = attrs || {};
        Object.keys(a).forEach(function (k) {
            const v = a[k];
            if (v === false || v == null) return;
            if (k === 'class') n.className = v;
            else if (k === 'text') n.textContent = v;
            else if (k.indexOf('on') === 0) n.addEventListener(k.slice(2), v);
            else n.setAttribute(k, v === true ? '' : v);
        });
        for (let i = 2; i < arguments.length; i++) {
            [].concat(arguments[i]).forEach(function (c) { if (c != null) n.append(c); });
        }
        return n;
    }

    // Переменные сайта наследуются в Shadow DOM — светлая/тёмная тема подхватывается сама
    const CSS = `
        :host { all: initial; }
        *, *::before, *::after { box-sizing: border-box; }
        .root {
            --c-bg: var(--bg-card, #182444); --c-bg2: var(--bg-secondary, #131c33);
            --c-tx: var(--text-primary, #f2f4fa); --c-tx2: var(--text-secondary, #a6b0cc); --c-tx3: var(--text-tertiary, #77819e);
            --c-ac: var(--accent, #FFD700); --c-acl: var(--accent-light, rgba(255,215,0,.15)); --c-acg: var(--accent-glow, rgba(255,215,0,.2));
            --c-bl: var(--blue, #4d94ff); --c-gr: var(--green, #34a853); --c-grl: var(--green-light, rgba(52,168,83,.15));
            --c-bd: var(--border, #253460); --c-sh: var(--shadow-lg, 0 16px 40px rgba(0,0,0,.6));
            --c-r: var(--radius, 12px); --c-rx: var(--radius-xl, 20px);
            font-family: 'Montserrat', system-ui, -apple-system, 'Segoe UI', Arial, sans-serif;
            color: var(--c-tx); font-size: 14px; line-height: 1.6;
        }
        button { font: inherit; }
        button:focus-visible, .ttl:focus-visible { outline: 3px solid var(--c-bl); outline-offset: 2px; }
        .grad { background: linear-gradient(135deg, var(--c-tx), var(--c-ac)); -webkit-background-clip: text;
            -webkit-text-fill-color: transparent; background-clip: text; }

        .ov { position: fixed; inset: 0; z-index: 2147483500; display: flex; align-items: center; justify-content: center;
            padding: 16px; background: rgba(10,12,20,.74); backdrop-filter: blur(10px); -webkit-backdrop-filter: blur(10px);
            animation: fade .3s ease; }
        .modal { position: relative; display: flex; flex-direction: column; width: 100%; max-width: 560px; max-height: 94vh;
            overflow: hidden; background: var(--c-bg); border: 1px solid var(--c-bd); border-radius: var(--c-rx);
            box-shadow: var(--c-sh), 0 20px 60px var(--c-acg); animation: pop .45s cubic-bezier(.34, 1.4, .64, 1); }
        .modal::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px; z-index: 1;
            background: linear-gradient(90deg, var(--c-ac), var(--c-bl)); }

        .head { position: relative; flex: none; padding: 32px 28px 4px; text-align: center; }
        .hico { width: 64px; height: 64px; margin: 0 auto 16px; border-radius: 18px; display: flex; align-items: center;
            justify-content: center; font-size: 1.9rem; background: var(--c-acl);
            border: 1px solid color-mix(in srgb, var(--c-ac) 30%, transparent); }
        .ttl { margin: 0 0 4px; font-size: 1.8rem; font-weight: 800; letter-spacing: -.7px; line-height: 1.2; }
        .sub { margin: 0; color: var(--c-tx2); font-size: .92rem; font-weight: 500; }
        .x { position: absolute; top: 16px; right: 16px; width: 44px; height: 44px; border-radius: 50%; background: transparent;
            border: 1px solid var(--c-bd); color: var(--c-tx2); font-size: 1.4rem; line-height: 1; cursor: pointer; transition: all .2s; }
        .x:hover { border-color: var(--c-ac); color: var(--c-ac); transform: rotate(90deg); }

        .grid { flex: 1; overflow-y: auto; display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 20px 28px 8px;
            -webkit-overflow-scrolling: touch; }
        .lang { display: flex; align-items: center; gap: 12px; width: 100%; padding: 12px 14px; text-align: left; cursor: pointer;
            color: var(--c-tx); background: var(--c-bg2); border: 1px solid var(--c-bd); border-radius: var(--c-r); transition: all .25s ease; }
        .lang:hover { border-color: var(--c-ac); transform: translateY(-3px); box-shadow: 0 10px 30px var(--c-acg); }
        .lang.current { border-color: var(--c-ac); background: var(--c-acl); }
        .lang[aria-disabled="true"] { opacity: .6; cursor: not-allowed; }
        .lang[aria-disabled="true"]:hover { transform: none; box-shadow: none; border-color: var(--c-bd); }
        .code { flex: none; width: 42px; height: 42px; border-radius: 12px; display: flex; align-items: center; justify-content: center;
            background: var(--c-acl); color: var(--c-ac); font-weight: 800; font-size: .82rem; letter-spacing: .6px; text-transform: uppercase; }
        .nm { flex: 1; min-width: 0; font-weight: 700; font-size: .93rem; line-height: 1.3; }
        .nm small { display: block; font-weight: 500; font-size: .72rem; color: var(--c-tx3); }
        .tag { flex: none; padding: 3px 9px; border-radius: 50px; font-size: .64rem; font-weight: 800; letter-spacing: .3px; white-space: nowrap; }
        .tag.you { background: var(--c-grl); color: var(--c-gr); }
        .tag.soon, .tag.cur { background: var(--c-acl); color: var(--c-ac); }

        .foot { flex: none; padding: 12px 28px 24px; text-align: center; }
        .hint { margin: 0; color: var(--c-tx3); font-size: .78rem; font-weight: 500; }

        .toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: 2147483600; width: max-content;
            max-width: min(92%, 440px); padding: 12px 24px; text-align: center; font-weight: 700; font-size: .86rem;
            background: var(--c-bg); color: var(--c-tx); border: 1px solid var(--c-ac); border-radius: 50px;
            box-shadow: var(--c-sh), 0 8px 30px var(--c-acg); animation: fade .25s ease; }

        @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes pop { from { transform: scale(.93) translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
        @media (max-width: 560px) {
            .head { padding: 26px 18px 2px; } .grid { grid-template-columns: 1fr; padding: 16px 18px 6px; gap: 8px; }
            .foot { padding: 10px 18px 20px; } .ttl { font-size: 1.5rem; }
        }
        @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
    `;

    let host = null, shadow = null, overlay = null, releaseTrap = null, lastFocus = null,
        prevOverflow = '', toastTimer = null, lastMode = 'local';

    function showToast(msg) {
        if (!shadow) return;
        const old = shadow.querySelector('.toast');
        if (old) old.remove();
        const el = h('div', { class: 'toast', role: 'status', text: msg });
        shadow.append(el);
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { el.remove(); }, 3000);
    }

    function hintText() {
        if (lastMode === 'memory') return t('hintMemory');
        return persistentAllowed() ? t('hintPersist') : t('hintSession');
    }

    function trapFocus(container, onClose) {
        function onKey(e) {
            if (e.key === 'Escape') { e.preventDefault(); if (onClose) onClose(); return; }
            if (e.key !== 'Tab') return;
            const f = Array.from(container.querySelectorAll('button'));
            if (!f.length) return;
            const first = f[0], last = f[f.length - 1], active = shadow.activeElement;
            if (e.shiftKey && (active === first || !container.contains(active))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && (active === last || !container.contains(active))) { e.preventDefault(); first.focus(); }
        }
        document.addEventListener('keydown', onKey, true);
        return function () { document.removeEventListener('keydown', onKey, true); };
    }

    function hideModal() {
        if (!overlay) return;
        if (releaseTrap) { releaseTrap(); releaseTrap = null; }
        const toastLeft = shadow.querySelector('.toast');       // уведомление дойдёт до конца, окно уходит сразу
        if (toastLeft) {
            const th = document.createElement('div');
            const sh = th.attachShadow({ mode: 'open' });
            sh.append(h('style', { text: CSS }), h('div', { class: 'root' }, toastLeft));
            document.body.appendChild(th);
            setTimeout(function () { th.remove(); }, 3000);
        }
        host.remove();
        host = shadow = overlay = null;
        document.documentElement.style.overflow = prevOverflow;
        if (lastFocus && lastFocus.focus && lastFocus.isConnected) lastFocus.focus();
        lastFocus = null;
    }

    function showModal() {
        if (overlay) return;
        if (!document.body) {
            document.addEventListener('DOMContentLoaded', showModal, { once: true });
            return;
        }
        lastFocus = document.activeElement;
        const choice = readChoice();
        const dismissible = !!choice;                            // пока язык не выбран — закрыть нельзя
        const suggested = browserLang();

        const buttons = CODES.map(function (code) {
            const data = LANGS[code];
            const isCurrent = choice ? choice.lang === code : false;
            const tag = !data.available ? h('span', { class: 'tag soon', text: t('soon') })
                : isCurrent ? h('span', { class: 'tag cur', text: t('current') })
                : (!choice && code === suggested) ? h('span', { class: 'tag you', text: t('forYou') }) : null;
            const btn = h('button', {
                class: 'lang' + (isCurrent ? ' current' : ''), type: 'button',
                'aria-disabled': data.available ? false : 'true', 'aria-current': isCurrent ? 'true' : false
            },
                h('span', { class: 'code', 'aria-hidden': 'true', text: code }),
                h('span', { class: 'nm' }, data.name, h('small', { text: data.en })),
                tag
            );
            btn.addEventListener('click', function () { selectLanguage(code); });
            return btn;
        });

        const title = h('h2', { class: 'ttl grad', id: 'ls-t', tabindex: '-1', text: t('title') });
        const closeBtn = dismissible
            ? h('button', { class: 'x', type: 'button', 'aria-label': t('close'), text: '×', onclick: hideModal }) : null;

        const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ls-t' },
            h('div', { class: 'head' },
                closeBtn,
                h('div', { class: 'hico', 'aria-hidden': 'true', text: '🌐' }),
                title,
                h('p', { class: 'sub', text: t('sub') })
            ),
            h('div', { class: 'grid', role: 'group', 'aria-label': t('title') }, buttons),
            h('div', { class: 'foot' }, h('p', { class: 'hint', id: 'ls-hint', text: hintText() }))
        );

        overlay = h('div', { class: 'ov' }, modal);
        if (dismissible) overlay.addEventListener('click', function (e) { if (e.target === overlay) hideModal(); });

        host = document.createElement('div');
        host.id = 'metro-lang-root';
        shadow = host.attachShadow({ mode: 'open' });
        shadow.append(h('style', { text: CSS }), h('div', { class: 'root' }, overlay));
        document.body.appendChild(host);

        prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
        releaseTrap = trapFocus(modal, dismissible ? hideModal : null);
        title.focus();
    }

    // ========== ВЫБОР ==========
    function selectLanguage(lang) {
        if (!Object.prototype.hasOwnProperty.call(LANGS, lang)) return false;
        const data = LANGS[lang];
        if (!data.available) { showToast(t('wip')); return false; }

        lastMode = saveChoice(lang);
        // Если выбор нельзя сохранить даже на время сессии — говорим об этом честно
        showToast(lastMode === 'memory' ? t('hintMemory') : t('chosen') + data.name);
        setTimeout(function () {
            hideModal();
            goTo(lang);
        }, 450);
        return true;
    }

    // ========== ЗАПУСК ==========
    function init() {
        const choice = readChoice();
        if (!choice) { showModal(); return; }
        maybeRedirect(choice.lang);
    }

    // ========== ПУБЛИЧНЫЙ API ==========
    window.LangSelector = Object.freeze({
        version: CONFIG.version,
        select: selectLanguage,
        show: showModal,
        hide: hideModal,
        getSavedLang: function () { const c = readChoice(); return c ? c.lang : null; },
        setLang: function (lang) { return selectLanguage(lang); },
        languages: LANGS,
        isTimerExpired: function () { return !readChoice(); },   // совместимость с v1: «выбор отсутствует или устарел»
        init: init
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window, document);
