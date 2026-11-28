// cookies.js — Метро New · менеджер согласия на cookie
// Версия: 4.0.0
// Ориентирован на: GDPR / ePrivacy (рекомендации EDPB и CNIL), 152-ФЗ, Google Consent Mode v2
//
// Принципы:
//  1. До согласия не пишется ни одного необязательного cookie / ключа localStorage.
//  2. «Принять все» и «Отклонить все» — равнозначные по виду и размеру кнопки.
//  3. Чекбоксы по умолчанию выключены. Согласие можно отозвать так же легко, как дать.
//  4. Согласие хранится с версией, датой и сроком действия (180 дней), затем спрашиваем снова.
//  5. Весь интерфейс — через DOM API и textContent (без innerHTML) внутри Shadow DOM.
//
// Подключение: <script src=".../cookies.js"></script> — ДО любых скриптов аналитики/рекламы.
// Для своего кода:
//   MetroNewCookies.whenConsent('analytics', () => { /* подключить аналитику */ });
//   MetroNewCookies.setCookie('name', 'value', 30, 'functional');   // запишет только при согласии
//   <button data-cookie-settings>Настройки cookie</button>         // открывает окно настроек

(function (window, document) {
    'use strict';

    if (window.MetroNewCookies && window.MetroNewCookies.version) return; // защита от двойной загрузки

    // ========== КОНФИГУРАЦИЯ ==========
    const CONFIG = Object.freeze({
        version: '4.0.0',
        consentVersion: 4,              // увеличьте при смене политики/категорий — баннер покажется снова
        consentName: 'mn_consent',
        consentDays: 180,               // срок действия согласия (рекомендация CNIL — до 6 месяцев)
        languageCookie: 'metro_new_language',
        languageKey: 'metro_new_language',
        sameSite: 'Lax',
        showReopenButton: true,         // плавающая кнопка «Настройки cookie»
        consentEndpoint: null,          // https://... — необязательный журнал согласий (без персональных данных)
        policyUrl: {
            ru: 'https://kirill12633.github.io/Metro.New.Official/ru/help/cookies/',
            en: 'https://kirill12633.github.io/Metro.New.Official/ru/help/cookies/' // замените, когда появится /en/
        }
    });

    const CATEGORIES = ['functional', 'analytics', 'advertising'];
    const NAME_RE = /^[A-Za-z0-9_\-]{1,64}$/;      // имена, которые мы создаём
    const TOKEN_RE = /^[^\s;=,"\\]{1,128}$/;       // имена, которые можно удалять
    const LANG_RE = /^[a-z]{2}(-[A-Za-z]{2,4})?$/;
    const IS_HTTPS = window.location.protocol === 'https:';

    // На GitHub Pages cookie с Path=/ видны всем проектам одного пользователя,
    // поэтому ограничиваем путь папкой сайта.
    const COOKIE_PATH = (window.location.hostname.endsWith('github.io') &&
        window.location.pathname.indexOf('/Metro.New.Official/') === 0) ? '/Metro.New.Official/' : '/';

    // Cookie прежних версий (v3) — удаляются при первом запуске
    const LEGACY = ['cookie_consent', 'cookie_consent_type', 'cookie_consent_date',
        'cookie_preferences', 'cookie_banner_hidden'];

    // Какие cookie к какой категории относятся (для очистки при отказе/отзыве)
    const CATALOG = {
        functional: [/^metro_new_language(_selected)?$/, /^metro_new_theme$/],
        analytics: [/^_ga(_.*)?$/, /^_gid$/, /^_gat(_.*)?$/, /^_ym/, /^_clck$/, /^_clsk$/],
        advertising: [/^_fbp$/, /^_fbc$/, /^_gcl_/, /^IDE$/, /^_ttp$/, /^_tt_/]
    };
    const FUNCTIONAL_STORAGE = ['metro_new_language', 'metro_new_language_selected', 'metro_new_theme'];

    // ========== ТЕКСТЫ ==========
    const STR = {
        ru: {
            title: 'Мы используем cookie',
            text: 'Необходимые cookie нужны для работы сайта. Остальные — для запоминания языка и темы, статистики и рекламы — включаются только с вашего согласия. Выбор можно изменить в любой момент.',
            policy: 'Подробнее о cookie',
            acceptAll: 'Принять все',
            rejectAll: 'Отклонить все',
            customize: 'Настроить',
            settingsTitle: 'Настройки cookie',
            intro: 'Выберите, какие cookie разрешить. Отказ не ограничивает работу сайта.',
            necessary: 'Строго необходимые',
            necessaryDesc: 'Хранят ваш выбор по cookie и обеспечивают работу сайта. Отключить нельзя.',
            always: 'Всегда включены',
            functional: 'Функциональные',
            functionalDesc: 'Запоминают язык и тему оформления.',
            analytics: 'Аналитические',
            analyticsDesc: 'Анонимная статистика посещений для улучшения сайта.',
            advertising: 'Рекламные',
            advertisingDesc: 'Персонализация рекламы и измерение её эффективности.',
            save: 'Сохранить выбор',
            close: 'Закрыть',
            reset: 'Сбросить все настройки',
            resetConfirm: 'Сбросить все настройки?\n\nБудут удалены все необязательные cookie, сохранённый язык и тема. Баннер появится снова.',
            reopen: 'Настройки cookie',
            savedAll: 'Приняты все cookie',
            savedNone: 'Используются только необходимые cookie',
            saved: 'Настройки cookie сохранены',
            resetDone: 'Настройки сброшены',
            reload: 'Страница перезагрузится, чтобы применить отказ'
        },
        en: {
            title: 'We use cookies',
            text: 'Necessary cookies keep the site working. The others — remembering language and theme, statistics and advertising — are turned on only with your consent. You can change your choice at any time.',
            policy: 'More about cookies',
            acceptAll: 'Accept all',
            rejectAll: 'Reject all',
            customize: 'Customize',
            settingsTitle: 'Cookie settings',
            intro: 'Choose which cookies to allow. Declining does not limit how the site works.',
            necessary: 'Strictly necessary',
            necessaryDesc: 'Store your cookie choice and keep the site working. Cannot be turned off.',
            always: 'Always on',
            functional: 'Functional',
            functionalDesc: 'Remember your language and theme.',
            analytics: 'Analytics',
            analyticsDesc: 'Anonymous visit statistics to improve the site.',
            advertising: 'Advertising',
            advertisingDesc: 'Ad personalization and ad performance measurement.',
            save: 'Save choice',
            close: 'Close',
            reset: 'Reset all settings',
            resetConfirm: 'Reset all settings?\n\nAll optional cookies, the saved language and theme will be removed. The banner will appear again.',
            reopen: 'Cookie settings',
            savedAll: 'All cookies accepted',
            savedNone: 'Only necessary cookies are used',
            saved: 'Cookie settings saved',
            resetDone: 'Settings reset',
            reload: 'The page will reload to apply your refusal'
        }
    };

    function currentLang() {
        const m = window.location.pathname.match(/\/(ru|en)(\/|$)/);
        if (m) return m[1];
        const html = (document.documentElement.lang || '').slice(0, 2).toLowerCase();
        if (STR[html]) return html;
        try {
            const s = (localStorage.getItem(CONFIG.languageKey) || '').slice(0, 2).toLowerCase();
            if (STR[s]) return s;
        } catch (e) { /* localStorage недоступен */ }
        return 'ru';
    }
    function t(key) { return (STR[currentLang()] || STR.ru)[key]; }

    // ========== РАБОТА С COOKIE ==========
    function getCookie(name) {
        if (!TOKEN_RE.test(name)) return null;
        try {
            const parts = document.cookie ? document.cookie.split('; ') : [];
            for (const part of parts) {
                const i = part.indexOf('=');
                if (i > 0 && part.slice(0, i) === name) {
                    return decodeURIComponent(part.slice(i + 1));
                }
            }
        } catch (e) { /* битая кодировка — считаем, что cookie нет */ }
        return null;
    }

    // Внутренняя запись без проверки согласия (нужна самому менеджеру)
    function writeCookie(name, value, days) {
        if (!NAME_RE.test(name)) return false;
        try {
            let s = name + '=' + encodeURIComponent(value) +
                '; Max-Age=' + Math.round(days * 86400) +
                '; Path=' + COOKIE_PATH +
                '; SameSite=' + CONFIG.sameSite;
            if (IS_HTTPS) s += '; Secure';
            if (s.length > 3800) return false;            // лимит браузера ~4 КБ
            document.cookie = s;
            return getCookie(name) === value;
        } catch (e) { return false; }
    }

    function domainVariants() {
        const host = window.location.hostname;
        const out = [null];
        if (!host || host === 'localhost' || host.indexOf(':') !== -1 || /^[\d.]+$/.test(host)) return out;
        const parts = host.split('.');
        for (let i = 0; i <= parts.length - 2; i++) {
            const d = parts.slice(i).join('.');
            out.push(d, '.' + d);
        }
        return out;
    }

    function pathVariants() {
        const dir = window.location.pathname.replace(/[^/]*$/, '') || '/';
        return Array.from(new Set(['/', COOKIE_PATH, dir]));
    }

    // Удаляет cookie по всем вероятным Path/Domain (аналитика часто ставит Domain=.site)
    function deleteCookie(name) {
        if (!TOKEN_RE.test(name)) return false;
        const domains = domainVariants();
        const paths = pathVariants();
        for (const p of paths) {
            for (const d of domains) {
                let s = name + '=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=' + p +
                    '; SameSite=' + CONFIG.sameSite;
                if (d) s += '; Domain=' + d;
                if (IS_HTTPS) s += '; Secure';
                document.cookie = s;
            }
        }
        return true;
    }

    function listCookieNames() {
        return document.cookie.split(';')
            .map(function (s) { return s.split('=')[0].trim(); })
            .filter(Boolean);
    }

    function removeStorage(keys) {
        keys.forEach(function (k) {
            try { localStorage.removeItem(k); } catch (e) { /* ignore */ }
        });
    }

    // Удаляет всё, на что нет согласия
    function purgeByConsent(c) {
        const names = listCookieNames();
        CATEGORIES.forEach(function (cat) {
            if (c[cat]) return;
            names.forEach(function (n) {
                if (CATALOG[cat].some(function (re) { return re.test(n); })) deleteCookie(n);
            });
        });
        if (!c.functional) removeStorage(FUNCTIONAL_STORAGE);
    }

    function deleteAllNonEssential() {
        listCookieNames().forEach(function (n) {
            if (n !== CONFIG.consentName) deleteCookie(n);
        });
        removeStorage(FUNCTIONAL_STORAGE);
    }

    function cleanupLegacy() {
        LEGACY.forEach(deleteCookie);
    }

    // ========== ЗАПИСЬ СОГЛАСИЯ ==========
    const FALLBACK_KEY = 'mn_consent_fallback'; // только если браузер не принимает cookie

    function newId() {
        try {
            const a = new Uint8Array(8);
            window.crypto.getRandomValues(a);
            return Array.from(a, function (b) { return ('0' + b.toString(16)).slice(-2); }).join('');
        } catch (e) {
            return Math.random().toString(16).slice(2, 18);
        }
    }

    function validRecord(r) {
        if (!r || typeof r !== 'object' || r.v !== CONFIG.consentVersion) return false;
        const ts = Date.parse(r.ts);
        if (isNaN(ts)) return false;
        const age = Date.now() - ts;
        if (age < -300000 || age > CONFIG.consentDays * 86400000) return false;
        const c = r.c;
        if (!c || typeof c !== 'object') return false;
        return CATEGORIES.every(function (k) { return typeof c[k] === 'boolean'; });
    }

    function parseRecord(raw) {
        if (!raw || raw.length > 1000) return null;
        try {
            const r = JSON.parse(raw);
            if (!validRecord(r)) return null;
            return {
                v: r.v, id: String(r.id || '').slice(0, 32), ts: r.ts,
                c: { functional: r.c.functional, analytics: r.c.analytics, advertising: r.c.advertising }
            };
        } catch (e) { return null; }
    }

    function readConsent() {
        let rec = parseRecord(getCookie(CONFIG.consentName));
        if (!rec) {
            try { rec = parseRecord(localStorage.getItem(FALLBACK_KEY)); } catch (e) { rec = null; }
        }
        return rec;
    }

    function storeConsent(rec) {
        const raw = JSON.stringify(rec);
        if (writeCookie(CONFIG.consentName, raw, CONFIG.consentDays)) {
            removeStorage([FALLBACK_KEY]);
        } else {
            try { localStorage.setItem(FALLBACK_KEY, raw); } catch (e) { /* ignore */ }
        }
    }

    function clearConsent() {
        deleteCookie(CONFIG.consentName);
        removeStorage([FALLBACK_KEY]);
    }

    // ========== СОСТОЯНИЕ И СОБЫТИЯ ==========
    let state = null;               // текущая запись согласия или null
    const listeners = [];

    function snapshot() {
        if (!state) return null;
        return {
            necessary: true,
            functional: state.c.functional,
            analytics: state.c.analytics,
            advertising: state.c.advertising,
            timestamp: state.ts
        };
    }

    function notify(initial) {
        const detail = snapshot();
        try {
            window.dispatchEvent(new CustomEvent('metronew:consent', { detail: detail }));
        } catch (e) { /* ignore */ }
        listeners.slice().forEach(function (cb) {
            try { cb(detail, !!initial); } catch (e) { /* ошибка подписчика не ломает остальных */ }
        });
    }

    // Google Consent Mode v2 (безопасно, даже если gtag ещё не загружен)
    function gtag() { (window.dataLayer = window.dataLayer || []).push(arguments); }
    function consentMode(kind, c) {
        const g = function (b) { return b ? 'granted' : 'denied'; };
        gtag('consent', kind, {
            analytics_storage: g(c.analytics),
            ad_storage: g(c.advertising),
            ad_user_data: g(c.advertising),
            ad_personalization: g(c.advertising),
            functionality_storage: g(c.functional),
            personalization_storage: g(c.functional),
            security_storage: 'granted'
        });
    }

    function syncLanguage(allowed) {
        if (!allowed) { deleteCookie(CONFIG.languageCookie); deleteCookie(CONFIG.languageCookie + '_selected'); return; }
        try {
            const lang = localStorage.getItem(CONFIG.languageKey);
            if (lang && LANG_RE.test(lang)) {
                writeCookie(CONFIG.languageCookie, lang, 365);
                writeCookie(CONFIG.languageCookie + '_selected', 'true', 365);
            }
        } catch (e) { /* ignore */ }
    }

    function sendLog(rec) {
        const url = CONFIG.consentEndpoint;
        if (!url || typeof url !== 'string' || url.indexOf('https://') !== 0 || !navigator.sendBeacon) return;
        try {
            navigator.sendBeacon(url, JSON.stringify({ id: rec.id, v: rec.v, ts: rec.ts, c: rec.c }));
        } catch (e) { /* ignore */ }
    }

    function commit(choices) {
        const prev = state ? state.c : null;
        const c = {
            functional: !!choices.functional,
            analytics: !!choices.analytics,
            advertising: !!choices.advertising
        };
        state = { v: CONFIG.consentVersion, id: (state && state.id) || newId(), ts: new Date().toISOString(), c: c };
        storeConsent(state);
        purgeByConsent(c);
        syncLanguage(c.functional);
        consentMode('update', c);
        sendLog(state);
        notify(false);

        // Уже загруженные скрипты аналитики/рекламы нельзя «выгрузить» — перезагружаем страницу
        const revoked = prev && ((prev.analytics && !c.analytics) || (prev.advertising && !c.advertising));
        return !!revoked;
    }

    // ========== ИНТЕРФЕЙС (Shadow DOM, без innerHTML) ==========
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
            const kids = [].concat(arguments[i]);
            kids.forEach(function (c) { if (c != null) n.append(c); });
        }
        return n;
    }

    const CSS = `
        :host { all: initial; }
        *, *::before, *::after { box-sizing: border-box; }
        .root { font-family: 'Montserrat', system-ui, -apple-system, 'Segoe UI', Arial, sans-serif; color: #f2f4fa; font-size: 14px; line-height: 1.5; }
        button { font: inherit; cursor: pointer; }
        button:focus-visible, a:focus-visible, input:focus-visible { outline: 3px solid #ffffff; outline-offset: 2px; }

        .banner { position: fixed; left: 0; right: 0; bottom: 0; z-index: 2147483000; background: rgba(13,21,38,.98);
            border-top: 3px solid #FFD700; box-shadow: 0 -4px 30px rgba(0,0,0,.5);
            padding: 16px 20px calc(16px + env(safe-area-inset-bottom, 0px)); animation: up .35s ease; }
        .banner.out { transition: transform .25s ease, opacity .25s ease; transform: translateY(100%); opacity: 0; }
        .wrap { max-width: 1200px; margin: 0 auto; display: flex; flex-wrap: wrap; gap: 16px; align-items: center; justify-content: space-between; }
        .txt { flex: 2 1 280px; min-width: 0; }
        .ttl { margin: 0 0 4px; font-size: 16px; font-weight: 700; color: #FFD700; }
        .desc { margin: 0; font-size: 13px; color: #d5dbeb; }
        .desc a { color: #FFD700; font-weight: 600; }
        .acts { display: flex; flex-wrap: wrap; gap: 10px; flex: 1 1 auto; justify-content: flex-end; }

        .btn { min-height: 44px; padding: 10px 22px; border-radius: 30px; font-weight: 700; font-size: 14px;
            transition: transform .2s ease, background .2s ease; }
        .btn:hover { transform: translateY(-1px); }
        .btn.main { background: #FFD700; color: #0d1526; border: 2px solid #FFD700; }
        .btn.ghost { background: transparent; color: #f2f4fa; border: 2px solid rgba(255,215,0,.55); }
        .btn.ghost:hover { background: rgba(255,215,0,.08); }
        .link { background: none; border: none; color: #aab3cc; text-decoration: underline; padding: 10px 4px; min-height: 44px; }
        .link:hover { color: #f2f4fa; }

        .ov { position: fixed; inset: 0; z-index: 2147483001; background: rgba(13,21,38,.9); backdrop-filter: blur(6px);
            display: flex; align-items: center; justify-content: center; padding: 16px; animation: fade .25s ease; }
        .modal { background: linear-gradient(145deg, #182444, #0d1526); border: 1px solid rgba(255,215,0,.2); border-radius: 24px;
            width: 100%; max-width: 500px; max-height: 92vh; overflow: auto; padding: 26px; box-shadow: 0 30px 60px rgba(0,0,0,.8); }
        .mh { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 8px; }
        .mt { margin: 0; font-size: 21px; color: #FFD700; }
        .x { background: none; border: none; color: #aab3cc; font-size: 26px; line-height: 1; width: 44px; height: 44px; border-radius: 50%; }
        .x:hover { color: #fff; }
        .intro { margin: 0 0 16px; color: #d5dbeb; font-size: 13px; }
        .row { display: flex; justify-content: space-between; align-items: center; gap: 14px; margin-bottom: 12px; padding: 14px 16px;
            background: rgba(255,255,255,.05); border-radius: 12px; border-left: 3px solid rgba(255,215,0,.4); }
        label.row { cursor: pointer; }
        .row.fixed { border-left-color: #FFD700; }
        .info strong { display: block; font-weight: 600; }
        .info .sub { display: block; font-size: 12px; color: #aab3cc; }
        .always { color: #5fd07c; font-weight: 600; font-size: 13px; white-space: nowrap; }
        input[type=checkbox] { width: 24px; height: 24px; accent-color: #FFD700; cursor: pointer; flex: none; }
        .mf { display: flex; flex-wrap: wrap; gap: 10px; justify-content: space-between; align-items: center; margin-top: 18px; }

        .reopen { position: fixed; left: 14px; bottom: 14px; z-index: 2147482999; width: 44px; height: 44px; border-radius: 50%;
            background: #0d1526; color: #FFD700; border: 2px solid #FFD700; font-size: 20px; line-height: 1;
            box-shadow: 0 4px 16px rgba(0,0,0,.4); }
        .reopen[hidden] { display: none; }
        .toast { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%); z-index: 2147483002; max-width: 90%;
            background: #FFD700; color: #0d1526; padding: 12px 24px; border-radius: 30px; font-weight: 700; text-align: center;
            box-shadow: 0 10px 40px rgba(0,0,0,.3); opacity: 0; pointer-events: none; transition: opacity .25s ease; }
        .toast.on { opacity: 1; }

        @keyframes up { from { transform: translateY(100%); opacity: 0; } to { transform: none; opacity: 1; } }
        @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
        @media (max-width: 600px) { .acts { justify-content: stretch; } .acts .btn { flex: 1 1 100%; } }
        @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
    `;

    let host = null, shadow = null, wrapper = null, bannerEl = null, modalEl = null,
        reopenEl = null, toastEl = null, lastFocus = null, releaseTrap = null,
        toastTimer = null, prevOverflow = '';

    function ensureHost() {
        if (host && host.isConnected) return;
        host = document.createElement('div');
        host.id = 'metro-cookie-root';
        shadow = host.attachShadow({ mode: 'open' });
        wrapper = h('div', { class: 'root' });
        toastEl = h('div', { class: 'toast', role: 'status', 'aria-live': 'polite' });
        reopenEl = h('button', {
            class: 'reopen', type: 'button', hidden: true, 'aria-label': t('reopen'), title: t('reopen'), text: '🍪',
            onclick: function () { openSettings(reopenEl); }
        });
        wrapper.append(toastEl, reopenEl);
        shadow.append(h('style', { text: CSS }), wrapper);
        document.body.appendChild(host);
    }

    function toast(msg) {
        if (!toastEl) return;
        toastEl.textContent = msg;
        toastEl.classList.add('on');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 4000);
    }

    function showReopen(show) {
        if (!reopenEl) return;
        reopenEl.hidden = !(show && CONFIG.showReopenButton && !bannerEl);
        reopenEl.setAttribute('aria-label', t('reopen'));
        reopenEl.title = t('reopen');
    }

    function policyHref() {
        const l = currentLang();
        const u = CONFIG.policyUrl[l] || CONFIG.policyUrl.ru;
        return /^https:\/\//.test(u) ? u : '#';
    }

    // ---------- Баннер ----------
    function showBanner() {
        ensureHost();
        if (bannerEl) return;
        const link = h('a', { href: policyHref(), target: '_blank', rel: 'noopener noreferrer', text: t('policy') });
        const customizeBtn = h('button', { class: 'btn ghost', type: 'button', text: t('customize') });
        customizeBtn.addEventListener('click', function () { openSettings(customizeBtn); });

        bannerEl = h('div', {
            class: 'banner', role: 'dialog', 'aria-modal': 'false',
            'aria-labelledby': 'mn-bt', 'aria-describedby': 'mn-bd'
        },
            h('div', { class: 'wrap' },
                h('div', { class: 'txt' },
                    h('p', { class: 'ttl', id: 'mn-bt', text: '🍪 ' + t('title') }),
                    h('p', { class: 'desc', id: 'mn-bd' }, t('text') + ' ', link)
                ),
                h('div', { class: 'acts' },
                    h('button', { class: 'btn main', type: 'button', text: t('rejectAll'), onclick: function () { choose(false); } }),
                    h('button', { class: 'btn main', type: 'button', text: t('acceptAll'), onclick: function () { choose(true); } }),
                    customizeBtn
                )
            )
        );
        wrapper.append(bannerEl);
        showReopen(false);
    }

    function hideBanner() {
        if (!bannerEl) return;
        const b = bannerEl;
        bannerEl = null;
        b.classList.add('out');
        setTimeout(function () { b.remove(); }, 260);
        showReopen(!!state);
    }

    function choose(all) {
        const reload = commit({ functional: all, analytics: all, advertising: all });
        hideBanner();
        finish(all ? t('savedAll') : t('savedNone'), reload);
    }

    function finish(msg, reload) {
        ensureHost();
        showReopen(true);
        if (reload) {
            toast(t('reload'));
            setTimeout(function () { window.location.reload(); }, 1500);
        } else {
            toast(msg);
        }
    }

    // ---------- Окно настроек ----------
    function trapFocus(container, onClose) {
        const SEL = 'button, a[href], input:not([disabled])';
        function onKey(e) {
            if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
            if (e.key !== 'Tab') return;
            const f = Array.from(container.querySelectorAll(SEL));
            if (!f.length) return;
            const first = f[0], last = f[f.length - 1], active = shadow.activeElement;
            if (e.shiftKey && (active === first || !container.contains(active))) { e.preventDefault(); last.focus(); }
            else if (!e.shiftKey && (active === last || !container.contains(active))) { e.preventDefault(); first.focus(); }
        }
        document.addEventListener('keydown', onKey, true);
        return function () { document.removeEventListener('keydown', onKey, true); };
    }

    function openSettings(opener) {
        ensureHost();
        if (modalEl) return;
        lastFocus = opener || null;
        const cur = state ? state.c : { functional: false, analytics: false, advertising: false };
        const inputs = {};

        function info(name, desc) {
            return h('span', { class: 'info' }, h('strong', { text: name }), h('span', { class: 'sub', text: desc }));
        }

        const rows = [
            h('div', { class: 'row fixed' }, info(t('necessary'), t('necessaryDesc')), h('span', { class: 'always', text: t('always') }))
        ];
        CATEGORIES.forEach(function (cat) {
            const input = h('input', { type: 'checkbox', id: 'mn-' + cat });
            input.checked = !!cur[cat];                   // по умолчанию выключено
            inputs[cat] = input;
            rows.push(h('label', { class: 'row', for: 'mn-' + cat }, info(t(cat), t(cat + 'Desc')), input));
        });

        const closeBtn = h('button', { class: 'x', type: 'button', 'aria-label': t('close'), text: '×', onclick: closeSettings });
        const policy = h('a', { class: 'link', href: policyHref(), target: '_blank', rel: 'noopener noreferrer', text: t('policy') });

        const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mn-mt' },
            h('div', { class: 'mh' }, h('h2', { class: 'mt', id: 'mn-mt', text: t('settingsTitle') }), closeBtn),
            h('p', { class: 'intro', text: t('intro') }),
            rows,
            h('div', { class: 'mf' },
                h('button', { class: 'btn main', type: 'button', text: t('save'), onclick: function () {
                    const reload = commit({
                        functional: inputs.functional.checked,
                        analytics: inputs.analytics.checked,
                        advertising: inputs.advertising.checked
                    });
                    closeSettings(true);
                    hideBanner();
                    finish(t('saved'), reload);
                } }),
                h('button', { class: 'btn ghost', type: 'button', text: t('close'), onclick: closeSettings })
            ),
            h('div', { class: 'mf' },
                policy,
                h('button', { class: 'link', type: 'button', text: t('reset'), onclick: resetAll })
            )
        );

        modalEl = h('div', { class: 'ov', onclick: function (e) { if (e.target === modalEl) closeSettings(); } }, modal);
        wrapper.append(modalEl);

        prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';
        releaseTrap = trapFocus(modal, closeSettings);
        closeBtn.focus();
    }

    function closeSettings(skipFocus) {
        if (!modalEl) return;
        if (releaseTrap) { releaseTrap(); releaseTrap = null; }
        modalEl.remove();
        modalEl = null;
        document.documentElement.style.overflow = prevOverflow;
        if (skipFocus === true) return;
        const target = (lastFocus && lastFocus.isConnected) ? lastFocus : (reopenEl && !reopenEl.hidden ? reopenEl : null);
        if (target && target.focus) target.focus();
    }

    // ---------- Сброс ----------
    function resetAll() {
        if (!window.confirm(t('resetConfirm'))) return;
        deleteAllNonEssential();
        clearConsent();
        cleanupLegacy();
        const blank = { functional: false, analytics: false, advertising: false };
        const hadTracking = state && (state.c.analytics || state.c.advertising);
        state = null;
        consentMode('update', blank);
        notify(false);
        closeSettings(true);
        showBanner();
        toast(t('resetDone'));
        if (hadTracking) setTimeout(function () { window.location.reload(); }, 1500);
    }

    // ========== ПУБЛИЧНЫЙ API ==========
    function hasConsent(category) {
        if (!category) return !!state;                       // совместимость с v3: «решение принято?»
        if (category === 'necessary') return true;
        return !!(state && state.c[category] === true);
    }

    // Запись cookie из кода сайта — только если пользователь разрешил категорию
    function setCookie(name, value, days, category) {
        const cat = category || 'functional';
        if (cat !== 'necessary' && !hasConsent(cat)) return false;
        return writeCookie(name, String(value), typeof days === 'number' ? days : 365);
    }

    function onChange(cb) {
        if (typeof cb !== 'function') return function () {};
        listeners.push(cb);
        return function () {
            const i = listeners.indexOf(cb);
            if (i !== -1) listeners.splice(i, 1);
        };
    }

    function whenConsent(category, cb) {
        if (typeof cb !== 'function') return;
        if (hasConsent(category)) { cb(); return; }
        const off = onChange(function () {
            if (hasConsent(category)) { off(); cb(); }
        });
    }

    function apiShowBanner() {
        if (document.body) showBanner();
    }

    function init() {
        cleanupLegacy();
        state = readConsent();
        const initial = state ? state.c : { functional: false, analytics: false, advertising: false };
        consentMode('default', initial);

        if (state) {
            purgeByConsent(state.c);
            syncLanguage(state.c.functional);
            ensureHost();
            showReopen(true);
            notify(true);
        } else {
            showBanner();
        }

        // Любая ссылка/кнопка с атрибутом data-cookie-settings открывает настройки (для футера сайта)
        document.addEventListener('click', function (e) {
            const el = e.target && e.target.closest ? e.target.closest('[data-cookie-settings]') : null;
            if (el) { e.preventDefault(); openSettings(el); }
        });
    }

    window.MetroNewCookies = Object.freeze({
        version: CONFIG.version,
        // Согласие
        hasConsent: hasConsent,
        getConsent: snapshot,
        acceptAll: function () { choose(true); },
        rejectAll: function () { choose(false); },
        acceptNecessary: function () { choose(false); },     // совместимость с v3
        whenConsent: whenConsent,
        onChange: onChange,
        // Cookie
        getCookie: getCookie,
        setCookie: setCookie,
        deleteCookie: deleteCookie,
        syncLanguage: function () { syncLanguage(hasConsent('functional')); },
        // Интерфейс
        showBanner: apiShowBanner,
        hideBanner: hideBanner,
        showSettings: function () { ensureHost(); openSettings(null); },
        resetAll: resetAll
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window, document);
