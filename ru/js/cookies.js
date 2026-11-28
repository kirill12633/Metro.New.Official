// cookies.js — Метро New · менеджер согласия на cookie
// Версия: 4.1.0
// Один статический файл: ничего не нужно на сервере. Положите в репозиторий и подключите
//   <script src="/Metro.New.Official/cookies.js"></script>   (в <head> или в начале <body>, ДО аналитики)
//
// Как подключать аналитику и рекламу (скрипты НЕ запускаются до согласия):
//   <script type="text/plain" data-cookie-category="analytics" src="https://.../script.js"></script>
//   <script type="text/plain" data-cookie-category="analytics">/* встроенный код */</script>
//   <iframe data-cookie-category="advertising" data-src="https://..."></iframe>
// Категории: functional | analytics | advertising. После согласия скрипты запускаются автоматически.
//
// Для своего кода:
//   MetroNewCookies.whenConsent('analytics', () => { ... });
//   MetroNewCookies.setCookie('name', 'value', 30, 'functional');       // пишет только при согласии
//   MetroNewCookies.registerCookies('analytics', ['_my_cookie', /^_x_/]); // чтобы cookie чистились при отказе
//   <a href="#" data-cookie-settings>Настройки cookie</a>                // ссылка в футер

(function (window, document) {
    'use strict';

    if (window.MetroNewCookies && window.MetroNewCookies.version) return; // защита от двойной загрузки

    // ========== КОНФИГУРАЦИЯ ==========
    const CONFIG = Object.freeze({
        version: '4.1.0',
        consentVersion: 4,              // увеличьте при смене политики/категорий — баннер покажется снова
        consentName: 'mn_consent',
        consentDays: 180,               // срок действия согласия (рекомендация CNIL — до 6 месяцев)
        languageCookie: 'metro_new_language',
        languageKey: 'metro_new_language',
        sameSite: 'Lax',
        showReopenButton: true,         // плавающая кнопка 🍪 «Настройки cookie»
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
    const DEBUG = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) ||
        window.location.search.indexOf('cookie-debug') !== -1;

    function log(level) {
        if (!DEBUG || !window.console || !console[level]) return;
        console[level].apply(console, ['[MetroNewCookies]'].concat([].slice.call(arguments, 1)));
    }

    // На GitHub Pages cookie с Path=/ видны всем проектам одного пользователя,
    // поэтому ограничиваем путь папкой сайта.
    const COOKIE_PATH = (window.location.hostname.endsWith('github.io') &&
        window.location.pathname.indexOf('/Metro.New.Official/') === 0) ? '/Metro.New.Official/' : '/';

    // Cookie прежних версий (v3) — удаляются при первом запуске
    const LEGACY = ['cookie_consent', 'cookie_consent_type', 'cookie_consent_date',
        'cookie_preferences', 'cookie_banner_hidden'];

    // Реестр известных cookie. Удаляются ТОЛЬКО cookie из этого реестра — чужие не трогаем.
    // Свои cookie добавляйте через MetroNewCookies.registerCookies(category, [...]).
    const REGISTRY = {
        functional: [/^metro_new_language(_selected)?$/, /^metro_new_theme$/],
        analytics: [/^_ga(_.*)?$/, /^_gid$/, /^_gat(_.*)?$/, /^_ym/, /^_clck$/, /^_clsk$/],
        advertising: [/^_fbp$/, /^_fbc$/, /^_gcl_/, /^IDE$/, /^_ttp$/, /^_tt_/]
    };
    const FUNCTIONAL_STORAGE = ['metro_new_language', 'metro_new_language_selected', 'metro_new_theme'];

    // Известные трекеры: для подсказки в консоли, если они подключены «напрямую», без блокировки
    const TRACKER_HOSTS = {
        'googletagmanager.com': 'analytics', 'google-analytics.com': 'analytics', 'mc.yandex.ru': 'analytics',
        'static.hotjar.com': 'analytics', 'clarity.ms': 'analytics',
        'connect.facebook.net': 'advertising', 'analytics.tiktok.com': 'advertising',
        'doubleclick.net': 'advertising', 'googlesyndication.com': 'advertising'
    };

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
            necessaryDesc: 'Хранят ваш выбор по cookie и обеспечивают работу сайта.',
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
            resetConfirm: 'Сбросить все настройки?\n\nБудут удалены известные необязательные cookie, сохранённый язык и тема. Баннер появится снова.',
            reopen: 'Настройки cookie',
            savedAll: 'Приняты все cookie',
            savedNone: 'Используются только необходимые cookie',
            saved: 'Настройки cookie сохранены',
            resetDone: 'Настройки сброшены',
            reload: 'Страница перезагрузится, чтобы применить отказ',
            notSaved: 'Браузер блокирует хранение данных: выбор действует только пока открыта эта страница или вкладка'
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
            necessaryDesc: 'Store your cookie choice and keep the site working.',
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
            resetConfirm: 'Reset all settings?\n\nKnown optional cookies, the saved language and theme will be removed. The banner will appear again.',
            reopen: 'Cookie settings',
            savedAll: 'All cookies accepted',
            savedNone: 'Only necessary cookies are used',
            saved: 'Cookie settings saved',
            resetDone: 'Settings reset',
            reload: 'The page will reload to apply your refusal',
            notSaved: 'Your browser blocks storage: the choice only lasts while this page or tab stays open'
        }
    };

    const ICONS = { necessary: '🔒', functional: '🎨', analytics: '📊', advertising: '🎯' };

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

    function categoryOf(name) {
        for (const cat of CATEGORIES) {
            if (REGISTRY[cat].some(function (re) { return re.test(name); })) return cat;
        }
        return null;
    }

    // Регистрация собственных cookie: строки — точное имя, RegExp — шаблон
    function registerCookies(category, patterns) {
        if (CATEGORIES.indexOf(category) === -1 || !Array.isArray(patterns)) return false;
        patterns.forEach(function (p) {
            if (p instanceof RegExp) REGISTRY[category].push(p);
            else if (typeof p === 'string' && TOKEN_RE.test(p)) {
                REGISTRY[category].push(new RegExp('^' + p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));
            }
        });
        return true;
    }

    // Удаляет cookie категорий, на которые нет согласия. Только из реестра — чужие cookie не трогаем.
    function purgeByConsent(c) {
        const names = listCookieNames();
        names.forEach(function (n) {
            const cat = categoryOf(n);
            if (cat && !c[cat]) deleteCookie(n);
        });
        if (!c.functional) removeStorage(FUNCTIONAL_STORAGE);
    }

    // Для «Сбросить»: все известные необязательные cookie (из реестра)
    function deleteClassified() {
        listCookieNames().forEach(function (n) {
            if (n !== CONFIG.consentName && categoryOf(n)) deleteCookie(n);
        });
        removeStorage(FUNCTIONAL_STORAGE);
    }

    function cleanupLegacy() {
        LEGACY.forEach(deleteCookie);
    }

    function reportUnclassified() {
        if (!DEBUG) return;
        const odd = listCookieNames().filter(function (n) {
            return n !== CONFIG.consentName && !categoryOf(n);
        });
        if (odd.length) {
            log('warn', 'Cookie без категории (не будут очищаться при отказе). Добавьте через registerCookies():', odd.join(', '));
        }
    }

    // ========== БЛОКИРОВКА СКРИПТОВ ДО СОГЛАСИЯ ==========
    function safeUrl(v) {
        try {
            const u = new URL(v, window.location.href);
            return (u.protocol === 'https:' || u.protocol === 'http:') ? u.href : null;
        } catch (e) { return null; }
    }

    // Запускает <script type="text/plain" data-cookie-category="..."> и <iframe data-src="...">
    function activateCategory(cat) {
        const scripts = document.querySelectorAll('script[type="text/plain"][data-cookie-category="' + cat + '"]');
        Array.prototype.forEach.call(scripts, function (old) {
            const s = document.createElement('script');
            Array.prototype.forEach.call(old.attributes, function (a) {
                if (a.name === 'type' || a.name === 'data-cookie-category') return;
                s.setAttribute(a.name, a.value);
            });
            if (old.getAttribute('src')) {
                const src = safeUrl(old.getAttribute('src'));
                if (!src) { old.remove(); return; }
                s.src = src;
                s.async = false;                      // сохраняем порядок выполнения
            } else {
                s.text = old.text;
            }
            old.parentNode.replaceChild(s, old);
        });

        const frames = document.querySelectorAll('iframe[data-cookie-category="' + cat + '"][data-src]');
        Array.prototype.forEach.call(frames, function (f) {
            const src = safeUrl(f.getAttribute('data-src'));
            if (src) { f.setAttribute('src', src); f.removeAttribute('data-src'); }
        });
    }

    function activateGranted(c) {
        CATEGORIES.forEach(function (cat) { if (c[cat]) activateCategory(cat); });
    }

    // Подсказка разработчику: трекер подключен обычным <script>, и менеджер не может его остановить
    function auditTrackers() {
        if (!DEBUG) return;
        Array.prototype.forEach.call(document.querySelectorAll('script[src]'), function (s) {
            if (s.getAttribute('type') === 'text/plain') return;
            let host = '';
            try { host = new URL(s.src, window.location.href).hostname; } catch (e) { return; }
            Object.keys(TRACKER_HOSTS).forEach(function (h) {
                if ((host === h || host.endsWith('.' + h)) && !hasConsent(TRACKER_HOSTS[h])) {
                    log('warn', 'Трекер подключен без блокировки (' + host + '). Замените на ' +
                        '<script type="text/plain" data-cookie-category="' + TRACKER_HOSTS[h] + '" src="...">');
                }
            });
        });
    }

    // ========== ЗАПИСЬ СОГЛАСИЯ ==========
    const FALLBACK_KEY = 'mn_consent_fallback'; // запасное хранилище, если браузер не принимает cookie
    let persistMode = 'none';                   // cookie | storage | session | memory | none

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
        if (rec) { persistMode = 'cookie'; return rec; }
        try {
            rec = parseRecord(localStorage.getItem(FALLBACK_KEY));
            if (rec) { persistMode = 'storage'; return rec; }
        } catch (e) { /* ignore */ }
        try {
            rec = parseRecord(sessionStorage.getItem(FALLBACK_KEY));
            if (rec) { persistMode = 'session'; return rec; }
        } catch (e) { /* ignore */ }
        persistMode = 'none';
        return null;
    }

    function clearFallbacks() {
        removeStorage([FALLBACK_KEY]);
        try { sessionStorage.removeItem(FALLBACK_KEY); } catch (e) { /* ignore */ }
    }

    // Пытается сохранить согласие: cookie → localStorage → sessionStorage → только в памяти страницы
    function storeConsent(rec) {
        const raw = JSON.stringify(rec);
        if (writeCookie(CONFIG.consentName, raw, CONFIG.consentDays)) {
            clearFallbacks();
            return 'cookie';
        }
        try {
            localStorage.setItem(FALLBACK_KEY, raw);
            if (localStorage.getItem(FALLBACK_KEY) === raw) return 'storage';
        } catch (e) { /* ignore */ }
        try {
            sessionStorage.setItem(FALLBACK_KEY, raw);
            if (sessionStorage.getItem(FALLBACK_KEY) === raw) return 'session';
        } catch (e) { /* ignore */ }
        return 'memory';
    }

    function clearConsent() {
        deleteCookie(CONFIG.consentName);
        clearFallbacks();
        persistMode = 'none';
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
            timestamp: state.ts,
            persisted: persistMode === 'cookie' || persistMode === 'storage'
        };
    }

    function hasConsent(category) {
        if (!category) return !!state;                       // совместимость с v3: «решение принято?»
        if (category === 'necessary') return true;
        return !!(state && state.c[category] === true);
    }

    function notify() {
        const detail = snapshot();
        try {
            window.dispatchEvent(new CustomEvent('metronew:consent', { detail: detail }));
        } catch (e) { /* ignore */ }
        listeners.slice().forEach(function (cb) {
            try { cb(detail); } catch (e) { /* ошибка подписчика не ломает остальных */ }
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

    // Сохраняет выбор. Возвращает { reload, mode }: нужна ли перезагрузка и где сохранилось
    function commit(choices) {
        const prev = state ? state.c : null;
        const c = {
            functional: !!choices.functional,
            analytics: !!choices.analytics,
            advertising: !!choices.advertising
        };
        state = { v: CONFIG.consentVersion, id: (state && state.id) || newId(), ts: new Date().toISOString(), c: c };
        persistMode = storeConsent(state);                   // даже если не удалось — выбор живёт в памяти страницы
        purgeByConsent(c);
        syncLanguage(c.functional);
        consentMode('update', c);
        activateGranted(c);
        sendLog(state);
        notify();

        // Уже загруженные скрипты аналитики/рекламы нельзя «выгрузить» — перезагружаем страницу
        const revoked = prev && ((prev.analytics && !c.analytics) || (prev.advertising && !c.advertising));
        return { reload: !!revoked, mode: persistMode };
    }

    // ========== ИНТЕРФЕЙС (Shadow DOM, дизайн сайта, без innerHTML) ==========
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

    // Переменные сайта (--bg-card, --accent, --border …) наследуются в Shadow DOM,
    // поэтому светлая/тёмная тема сайта подхватывается сама. Значения после запятой — запасные.
    const CSS = `
        :host { all: initial; }
        *, *::before, *::after { box-sizing: border-box; }
        .root {
            --c-bg: var(--bg-card, #182444); --c-bg2: var(--bg-secondary, #131c33); --c-bgh: var(--bg-card-hover, #1d2b4f);
            --c-tx: var(--text-primary, #f2f4fa); --c-tx2: var(--text-secondary, #a6b0cc); --c-tx3: var(--text-tertiary, #77819e);
            --c-ac: var(--accent, #FFD700); --c-ach: var(--accent-hover, #ffe14d);
            --c-acl: var(--accent-light, rgba(255,215,0,.15)); --c-acg: var(--accent-glow, rgba(255,215,0,.2));
            --c-bl: var(--blue, #4d94ff); --c-gr: var(--green, #34a853); --c-grl: var(--green-light, rgba(52,168,83,.15));
            --c-bd: var(--border, #253460);
            --c-sh: var(--shadow-lg, 0 16px 40px rgba(0,0,0,.6));
            --c-r: var(--radius, 12px); --c-rl: var(--radius-lg, 16px); --c-rx: var(--radius-xl, 20px);
            font-family: 'Montserrat', system-ui, -apple-system, 'Segoe UI', Arial, sans-serif;
            color: var(--c-tx); font-size: 14px; line-height: 1.6;
        }
        button { font: inherit; cursor: pointer; }
        button:focus-visible, a:focus-visible, input:focus-visible { outline: 3px solid var(--c-bl); outline-offset: 2px; }
        .grad { background: linear-gradient(135deg, var(--c-tx), var(--c-ac)); -webkit-background-clip: text;
            -webkit-text-fill-color: transparent; background-clip: text; }

        /* Баннер — карточка в стиле сайта */
        .banner { position: fixed; left: 12px; right: 12px; bottom: calc(16px + env(safe-area-inset-bottom, 0px));
            max-width: 960px; margin: 0 auto; z-index: 2147483000; overflow: hidden;
            background: color-mix(in srgb, var(--c-bg) 96%, transparent); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
            border: 1px solid var(--c-bd); border-radius: var(--c-rx); box-shadow: var(--c-sh), 0 12px 50px var(--c-acg);
            padding: 22px 24px; animation: up .4s cubic-bezier(.34, 1.3, .64, 1); }
        .banner::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px;
            background: linear-gradient(90deg, var(--c-ac), var(--c-bl)); }
        .banner.out { transition: transform .25s ease, opacity .25s ease; transform: translateY(30px); opacity: 0; }
        .bwrap { display: flex; flex-wrap: wrap; align-items: center; gap: 18px 22px; }
        .bico { width: 52px; height: 52px; border-radius: 14px; display: flex; align-items: center; justify-content: center;
            font-size: 1.6rem; flex: none; background: var(--c-acl); border: 1px solid color-mix(in srgb, var(--c-ac) 30%, transparent); }
        .txt { flex: 1 1 280px; min-width: 0; }
        .ttl { margin: 0 0 4px; font-size: 1.1rem; font-weight: 800; letter-spacing: -.3px; }
        .desc { margin: 0; font-size: .88rem; font-weight: 500; color: var(--c-tx2); line-height: 1.6; }
        .desc a { color: var(--c-ac); font-weight: 700; text-decoration: none; }
        .desc a:hover { text-decoration: underline; }
        .acts { display: flex; flex-wrap: wrap; gap: 10px; flex: 0 1 auto; }

        .btn { display: inline-flex; align-items: center; justify-content: center; min-height: 44px; padding: 10px 26px;
            border-radius: 50px; font-weight: 700; font-size: .92rem; border: 1px solid transparent; transition: all .25s ease; }
        .btn:hover { transform: translateY(-3px); }
        .btn.primary { background: linear-gradient(135deg, var(--c-ac), var(--c-ach)); color: #14151f; box-shadow: 0 8px 30px var(--c-acg); }
        .btn.primary:hover { box-shadow: 0 12px 40px var(--c-acg); }
        .btn.secondary { background: var(--c-bg); color: var(--c-tx); border-color: var(--c-bd); }
        .btn.secondary:hover { border-color: var(--c-ac); color: var(--c-ac); box-shadow: 0 8px 25px var(--c-acg); }
        .link { background: none; border: none; color: var(--c-tx2); font-weight: 600; font-size: .85rem; text-decoration: none;
            padding: 10px 6px; min-height: 44px; display: inline-flex; align-items: center; }
        .link:hover { color: var(--c-ac); }

        /* Окно настроек */
        .ov { position: fixed; inset: 0; z-index: 2147483001; display: flex; align-items: center; justify-content: center;
            padding: 16px; background: rgba(10,12,20,.7); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px); animation: fade .25s ease; }
        .modal { position: relative; width: 100%; max-width: 520px; max-height: 92vh; overflow: auto; background: var(--c-bg);
            border: 1px solid var(--c-bd); border-radius: var(--c-rx); box-shadow: var(--c-sh); padding: 30px 26px 22px;
            animation: pop .3s cubic-bezier(.34, 1.4, .64, 1); }
        .mh { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; margin-bottom: 6px; }
        .mt { margin: 0; font-size: 1.6rem; font-weight: 800; letter-spacing: -.6px; line-height: 1.2; }
        .x { background: transparent; border: 1px solid var(--c-bd); color: var(--c-tx2); width: 44px; height: 44px; border-radius: 50%;
            font-size: 1.4rem; line-height: 1; flex: none; transition: all .2s; }
        .x:hover { border-color: var(--c-ac); color: var(--c-ac); transform: rotate(90deg); }
        .intro { margin: 0 0 20px; color: var(--c-tx2); font-size: .9rem; font-weight: 500; }

        .row { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; padding: 14px 18px; background: var(--c-bg2);
            border: 1px solid var(--c-bd); border-radius: var(--c-r); transition: all .25s; }
        label.row { cursor: pointer; }
        .row:hover { border-color: var(--c-ac); }
        .rico { width: 44px; height: 44px; border-radius: 12px; display: flex; align-items: center; justify-content: center; flex: none;
            font-size: 1.2rem; background: var(--c-acl); }
        .info { flex: 1; min-width: 0; }
        .info strong { display: block; font-size: .95rem; font-weight: 700; }
        .info .sub { display: block; font-size: .82rem; color: var(--c-tx2); font-weight: 500; line-height: 1.5; }
        .always { flex: none; background: var(--c-grl); color: var(--c-gr); font-size: .72rem; font-weight: 800;
            letter-spacing: .4px; padding: 5px 12px; border-radius: 50px; white-space: nowrap; }

        .sw { -webkit-appearance: none; appearance: none; position: relative; flex: none; width: 48px; height: 28px; margin: 0;
            border-radius: 50px; background: var(--c-bg); border: 1px solid var(--c-bd); cursor: pointer; transition: background .25s, border-color .25s; }
        .sw::after { content: ''; position: absolute; top: 3px; left: 3px; width: 20px; height: 20px; border-radius: 50%;
            background: var(--c-tx3); transition: transform .25s, background .25s; }
        .sw:checked { background: var(--c-acl); border-color: var(--c-ac); }
        .sw:checked::after { transform: translateX(20px); background: var(--c-ac); }

        .mf { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin-top: 18px; }
        .mf.split { justify-content: space-between; margin-top: 10px; padding-top: 12px; border-top: 1px solid var(--c-bd); }

        /* Кнопка «Настройки cookie» и уведомление */
        .reopen { position: fixed; left: 14px; bottom: calc(14px + env(safe-area-inset-bottom, 0px)); z-index: 2147482999;
            width: 44px; height: 44px; border-radius: 50%; background: var(--c-bg); color: var(--c-ac); border: 1px solid var(--c-bd);
            font-size: 1.15rem; line-height: 1; box-shadow: var(--c-sh); transition: all .25s; }
        .reopen:hover { border-color: var(--c-ac); transform: translateY(-3px) scale(1.05); box-shadow: 0 0 18px var(--c-acg); }
        .reopen[hidden] { display: none; }
        .toast { position: fixed; left: 50%; bottom: 96px; transform: translateX(-50%); z-index: 2147483002; max-width: min(92%, 520px);
            background: var(--c-bg); color: var(--c-tx); border: 1px solid var(--c-ac); padding: 12px 24px; border-radius: 50px;
            font-weight: 700; font-size: .88rem; text-align: center; box-shadow: var(--c-sh), 0 8px 30px var(--c-acg);
            opacity: 0; pointer-events: none; transition: opacity .25s ease; }
        .toast.on { opacity: 1; }

        @keyframes up { from { transform: translateY(40px); opacity: 0; } to { transform: none; opacity: 1; } }
        @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes pop { from { transform: scale(.94) translateY(16px); opacity: 0; } to { transform: none; opacity: 1; } }
        @media (max-width: 640px) {
            .banner { padding: 18px 16px; left: 8px; right: 8px; }
            .acts { width: 100%; }
            .acts .btn { flex: 1 1 100%; }
            .modal { padding: 24px 16px 18px; }
            .mt { font-size: 1.35rem; }
        }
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
        toastTimer = setTimeout(function () { toastEl.classList.remove('on'); }, 5000);
    }

    function showReopen(show) {
        if (!reopenEl) return;
        reopenEl.hidden = !(show && CONFIG.showReopenButton && !bannerEl);
        reopenEl.setAttribute('aria-label', t('reopen'));
        reopenEl.title = t('reopen');
    }

    function policyHref() {
        const u = CONFIG.policyUrl[currentLang()] || CONFIG.policyUrl.ru;
        return /^https:\/\//.test(u) ? u : '#';
    }

    // ---------- Баннер ----------
    function showBanner() {
        ensureHost();
        if (bannerEl) return;
        const link = h('a', { href: policyHref(), target: '_blank', rel: 'noopener noreferrer', text: t('policy') });
        const customizeBtn = h('button', { class: 'btn secondary', type: 'button', text: t('customize') });
        customizeBtn.addEventListener('click', function () { openSettings(customizeBtn); });

        bannerEl = h('div', {
            class: 'banner', role: 'dialog', 'aria-modal': 'false',
            'aria-labelledby': 'mn-bt', 'aria-describedby': 'mn-bd'
        },
            h('div', { class: 'bwrap' },
                h('div', { class: 'bico', 'aria-hidden': 'true', text: '🍪' }),
                h('div', { class: 'txt' },
                    h('p', { class: 'ttl grad', id: 'mn-bt', text: t('title') }),
                    h('p', { class: 'desc', id: 'mn-bd' }, t('text') + ' ', link)
                ),
                // «Отклонить» и «Принять» — одинаковые по виду и размеру (требование EDPB/CNIL)
                h('div', { class: 'acts' },
                    h('button', { class: 'btn primary', type: 'button', text: t('rejectAll'), onclick: function () { choose(false); } }),
                    h('button', { class: 'btn primary', type: 'button', text: t('acceptAll'), onclick: function () { choose(true); } }),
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
        const res = commit({ functional: all, analytics: all, advertising: all });
        hideBanner();
        finish(all ? t('savedAll') : t('savedNone'), res);
    }

    function finish(msg, res) {
        ensureHost();
        showReopen(true);
        if (res.reload) {
            toast(t('reload'));
            setTimeout(function () { window.location.reload(); }, 1500);
        } else if (res.mode === 'memory' || res.mode === 'session') {
            toast(t('notSaved'));                         // честно говорим, что выбор не сохранится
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
        function ico(cat) { return h('span', { class: 'rico', 'aria-hidden': 'true', text: ICONS[cat] }); }

        const rows = [
            h('div', { class: 'row' }, ico('necessary'), info(t('necessary'), t('necessaryDesc')),
                h('span', { class: 'always', text: t('always') }))
        ];
        CATEGORIES.forEach(function (cat) {
            const input = h('input', { type: 'checkbox', class: 'sw', id: 'mn-' + cat });
            input.checked = !!cur[cat];                   // по умолчанию выключено
            inputs[cat] = input;
            rows.push(h('label', { class: 'row', for: 'mn-' + cat }, ico(cat), info(t(cat), t(cat + 'Desc')), input));
        });

        const closeBtn = h('button', { class: 'x', type: 'button', 'aria-label': t('close'), text: '×', onclick: function () { closeSettings(); } });

        const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'mn-mt' },
            h('div', { class: 'mh' }, h('h2', { class: 'mt grad', id: 'mn-mt', text: t('settingsTitle') }), closeBtn),
            h('p', { class: 'intro', text: t('intro') }),
            rows,
            h('div', { class: 'mf' },
                h('button', { class: 'btn primary', type: 'button', text: t('save'), onclick: function () {
                    const res = commit({
                        functional: inputs.functional.checked,
                        analytics: inputs.analytics.checked,
                        advertising: inputs.advertising.checked
                    });
                    closeSettings(true);
                    hideBanner();
                    finish(t('saved'), res);
                } }),
                h('button', { class: 'btn secondary', type: 'button', text: t('close'), onclick: function () { closeSettings(); } })
            ),
            h('div', { class: 'mf split' },
                h('a', { class: 'link', href: policyHref(), target: '_blank', rel: 'noopener noreferrer', text: t('policy') }),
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
        deleteClassified();                               // только известные необязательные cookie
        clearConsent();
        cleanupLegacy();
        const blank = { functional: false, analytics: false, advertising: false };
        const hadTracking = state && (state.c.analytics || state.c.advertising);
        state = null;
        consentMode('update', blank);
        notify();
        closeSettings(true);
        showBanner();
        toast(t('resetDone'));
        if (hadTracking) setTimeout(function () { window.location.reload(); }, 1500);
    }

    // ========== ПУБЛИЧНЫЙ API ==========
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

    function init() {
        cleanupLegacy();
        state = readConsent();
        const initial = state ? state.c : { functional: false, analytics: false, advertising: false };
        consentMode('default', initial);

        if (state) {
            purgeByConsent(state.c);
            syncLanguage(state.c.functional);
            activateGranted(state.c);
            ensureHost();
            showReopen(true);
            notify();
        } else {
            showBanner();
        }

        reportUnclassified();
        auditTrackers();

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
        activate: function () { if (state) activateGranted(state.c); },
        // Cookie
        getCookie: getCookie,
        setCookie: setCookie,
        deleteCookie: deleteCookie,
        registerCookies: registerCookies,
        syncLanguage: function () { syncLanguage(hasConsent('functional')); },
        // Интерфейс
        showBanner: function () { if (document.body) showBanner(); },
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
