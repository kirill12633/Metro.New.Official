// update-docs.js — Метро New · уведомление об обновлении документов
// Версия: 2.0.0
// Один статический файл, сервер не нужен.
// https://kirill12633.github.io/Metro.New.Official/ru/js/update-docs.js
//
// ★ При обновлении документа меняйте его version (и lastUpdate) в DOCS ниже — окно покажется
//   всем, кто принимал прежнюю версию.

(function (window, document) {
    'use strict';

    if (window.MetroUpdateDocs) return; // защита от двойной загрузки

    // ========== КОНФИГУРАЦИЯ ==========
    const CONFIG = Object.freeze({
        version: '2.0.0',
        storagePrefix: 'metro_doc_',     // ключи совместимы с прежней версией: metro_doc_<doc>_v / _accepted
        showToNewVisitors: false,        // false: новому посетителю окно не показываем, только запоминаем версии
        waitForCookieChoice: true,       // не показывать окно, пока открыт cookie-баннер (cookies.js)
        delayMs: 600                     // небольшая пауза после загрузки страницы
    });

    const DEBUG = /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname) ||
        window.location.search.indexOf('docs-debug') !== -1;
    function log() {
        if (DEBUG && window.console) console.log.apply(console, ['[MetroUpdateDocs]'].concat([].slice.call(arguments)));
    }

    // ========== ДОКУМЕНТЫ ==========
    const DOCS = {
        privacy: {
            version: '1.5.0',
            url: 'https://kirill12633.github.io/Metro.New.Official/ru/help/privacy-policy/',
            name: 'Политика конфиденциальности',
            icon: '🔒',
            lastUpdate: '06 июня 2026 года'
        },
        terms: {
            version: '1.1.0',
            url: 'https://kirill12633.github.io/Metro.New.Official/ru/help/terms-of-service/',
            name: 'Пользовательское соглашение',
            icon: '📝',
            lastUpdate: '06 апреля 2026 года'
        },
        site: {
            version: '1.0.0',
            url: 'https://kirill12633.github.io/Metro.New.Official/ru/help/site-guidelines/',
            name: 'Правила использования сайта',
            icon: '🌐',
            lastUpdate: '06 апреля 2026 года'
        }
    };
    Object.keys(DOCS).forEach(function (k) { Object.freeze(DOCS[k]); });
    Object.freeze(DOCS);

    // ========== ХРАНИЛИЩЕ ==========
    const memory = {};   // запасной вариант, если localStorage недоступен: окно не повторяется в рамках страницы

    function getItem(key) {
        try {
            const v = localStorage.getItem(key);
            if (v !== null) return v;
        } catch (e) { /* localStorage недоступен */ }
        return Object.prototype.hasOwnProperty.call(memory, key) ? memory[key] : null;
    }

    function setItem(key, value) {
        memory[key] = value;
        try { localStorage.setItem(key, value); return true; } catch (e) { return false; }
    }

    function getSavedVersion(docKey) { return getItem(CONFIG.storagePrefix + docKey + '_v'); }

    function acceptUpdates(docs, withDate) {
        docs.forEach(function (doc) {
            setItem(CONFIG.storagePrefix + doc.key + '_v', doc.version);
            if (withDate) setItem(CONFIG.storagePrefix + doc.key + '_accepted', new Date().toISOString());
        });
    }

    function allDocs() {
        return Object.keys(DOCS).map(function (key) {
            return Object.assign({}, DOCS[key], { key: key, saved: getSavedVersion(key) });
        });
    }

    function getUpdatedDocs() {
        return allDocs().filter(function (d) { return d.saved !== d.version; });
    }

    function safeUrl(u) { return /^https:\/\//.test(u) ? u : '#'; }

    // ========== ВНЕШНИЙ ВИД (Shadow DOM, стили сайта, без innerHTML и внешних шрифтов-иконок) ==========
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

    function chevron() {
        const NS = 'http://www.w3.org/2000/svg';
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        svg.setAttribute('width', '18');
        svg.setAttribute('height', '18');
        svg.setAttribute('fill', 'none');
        svg.setAttribute('stroke', 'currentColor');
        svg.setAttribute('stroke-width', '2.5');
        svg.setAttribute('stroke-linecap', 'round');
        svg.setAttribute('stroke-linejoin', 'round');
        const p = document.createElementNS(NS, 'path');
        p.setAttribute('d', 'M9 6l6 6-6 6');
        svg.appendChild(p);
        return svg;
    }

    // Переменные сайта (--bg-card, --accent, --border …) наследуются в Shadow DOM,
    // поэтому светлая и тёмная тема подхватываются сами. Значения после запятой — запасные.
    const CSS = `
        :host { all: initial; }
        *, *::before, *::after { box-sizing: border-box; }
        .root {
            --c-bg: var(--bg-card, #182444); --c-bg2: var(--bg-secondary, #131c33);
            --c-tx: var(--text-primary, #f2f4fa); --c-tx2: var(--text-secondary, #a6b0cc); --c-tx3: var(--text-tertiary, #77819e);
            --c-ac: var(--accent, #FFD700); --c-ach: var(--accent-hover, #ffe14d);
            --c-acl: var(--accent-light, rgba(255,215,0,.15)); --c-acg: var(--accent-glow, rgba(255,215,0,.2));
            --c-bl: var(--blue, #4d94ff); --c-gr: var(--green, #34a853); --c-grl: var(--green-light, rgba(52,168,83,.15));
            --c-bd: var(--border, #253460); --c-sh: var(--shadow-lg, 0 16px 40px rgba(0,0,0,.6));
            --c-r: var(--radius, 12px); --c-rx: var(--radius-xl, 20px);
            font-family: 'Montserrat', system-ui, -apple-system, 'Segoe UI', Arial, sans-serif;
            color: var(--c-tx); font-size: 14px; line-height: 1.6;
        }
        button, a { font: inherit; }
        button:focus-visible, a:focus-visible, .ttl:focus-visible { outline: 3px solid var(--c-bl); outline-offset: 2px; }
        .grad { background: linear-gradient(135deg, var(--c-tx), var(--c-ac)); -webkit-background-clip: text;
            -webkit-text-fill-color: transparent; background-clip: text; }

        .ov { position: fixed; inset: 0; z-index: 2147483200; display: flex; align-items: center; justify-content: center;
            padding: 16px; background: rgba(10,12,20,.72); backdrop-filter: blur(8px); -webkit-backdrop-filter: blur(8px);
            animation: fade .25s ease; }
        .modal { position: relative; display: flex; flex-direction: column; width: 100%; max-width: 540px; max-height: 92vh;
            overflow: hidden; background: var(--c-bg); border: 1px solid var(--c-bd); border-radius: var(--c-rx);
            box-shadow: var(--c-sh), 0 20px 60px var(--c-acg); animation: pop .4s cubic-bezier(.34, 1.4, .64, 1); }
        .modal::before { content: ''; position: absolute; top: 0; left: 0; right: 0; height: 3px; z-index: 1;
            background: linear-gradient(90deg, var(--c-ac), var(--c-bl)); }

        .head { padding: 30px 28px 6px; flex: none; }
        .hico { width: 56px; height: 56px; border-radius: 16px; display: flex; align-items: center; justify-content: center;
            font-size: 1.7rem; margin-bottom: 16px; background: var(--c-acl);
            border: 1px solid color-mix(in srgb, var(--c-ac) 30%, transparent); }
        .ttl { margin: 0 0 6px; font-size: 1.7rem; font-weight: 800; letter-spacing: -.7px; line-height: 1.2; }
        .sub { margin: 0; color: var(--c-tx2); font-size: .92rem; font-weight: 500; }

        .list { flex: 1; overflow-y: auto; padding: 18px 28px 6px; -webkit-overflow-scrolling: touch; }
        .doc { display: flex; align-items: center; gap: 14px; margin-bottom: 12px; padding: 14px 16px; text-decoration: none;
            color: inherit; background: var(--c-bg2); border: 1px solid var(--c-bd); border-radius: var(--c-r);
            transition: all .25s ease; }
        .doc:hover { border-color: var(--c-ac); transform: translateX(4px); box-shadow: 0 10px 30px var(--c-acg); }
        .dico { width: 46px; height: 46px; border-radius: 12px; display: flex; align-items: center; justify-content: center;
            flex: none; font-size: 1.3rem; background: var(--c-acl); }
        .dbody { flex: 1; min-width: 0; }
        .dname { display: block; font-size: .96rem; font-weight: 700; }
        .dmeta { display: block; font-size: .78rem; color: var(--c-tx3); font-weight: 500; }
        .chip { display: inline-block; margin-top: 6px; padding: 3px 10px; border-radius: 50px; background: var(--c-acl);
            color: var(--c-ac); font-size: .68rem; font-weight: 800; letter-spacing: .3px; }
        .state { flex: none; display: flex; align-items: center; color: var(--c-ac); transition: transform .25s; }
        .doc:hover .state { transform: translateX(3px); }
        .doc.read .state { color: var(--c-gr); font-weight: 800; font-size: 1rem; }
        .doc.read { border-color: color-mix(in srgb, var(--c-gr) 45%, var(--c-bd)); }

        .foot { flex: none; padding: 16px 28px 24px; }
        .btn { display: flex; align-items: center; justify-content: center; width: 100%; min-height: 48px; padding: 12px 28px;
            border-radius: 50px; font-weight: 700; font-size: 1rem; border: 1px solid transparent; cursor: pointer;
            transition: all .25s ease; }
        .btn.primary { background: linear-gradient(135deg, var(--c-ac), var(--c-ach)); color: #14151f; box-shadow: 0 8px 30px var(--c-acg); }
        .btn.primary:hover { transform: translateY(-3px); box-shadow: 0 12px 40px var(--c-acg); }
        .later { display: block; width: 100%; min-height: 44px; margin-top: 6px; background: none; border: none; cursor: pointer;
            color: var(--c-tx2); font-weight: 600; font-size: .9rem; border-radius: 50px; transition: color .2s; }
        .later:hover { color: var(--c-ac); }
        .note { margin: 8px 0 0; text-align: center; color: var(--c-tx3); font-size: .76rem; font-weight: 500; }

        @keyframes fade { from { opacity: 0; } to { opacity: 1; } }
        @keyframes pop { from { transform: scale(.93) translateY(24px); opacity: 0; } to { transform: none; opacity: 1; } }
        @media (max-width: 560px) {
            .head { padding: 26px 20px 4px; } .list { padding: 14px 20px 4px; } .foot { padding: 14px 20px 20px; }
            .ttl { font-size: 1.45rem; }
        }
        @media (prefers-reduced-motion: reduce) { * { animation: none !important; transition: none !important; } }
    `;

    let host = null, shadow = null, overlay = null, releaseTrap = null, lastFocus = null, prevOverflow = '';

    function chipText(doc) {
        if (doc.saved === doc.version) return null;
        return doc.saved ? 'Обновлено · было ' + doc.saved : 'Новый документ';
    }

    function trapFocus(container, onLater) {
        const SEL = 'a[href], button';
        function onKey(e) {
            if (e.key === 'Escape') { e.preventDefault(); onLater(); return; }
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

    function closeModal() {
        if (!overlay) return;
        if (releaseTrap) { releaseTrap(); releaseTrap = null; }
        host.remove();
        host = shadow = overlay = null;
        document.documentElement.style.overflow = prevOverflow;
        if (lastFocus && lastFocus.focus && lastFocus.isConnected) lastFocus.focus();
        lastFocus = null;
    }

    function openModal(docs) {
        if (overlay || !docs.length) return;
        if (!document.body) {
            document.addEventListener('DOMContentLoaded', function () { openModal(docs); }, { once: true });
            return;
        }
        lastFocus = document.activeElement;

        const cards = docs.map(function (doc) {
            const state = h('span', { class: 'state', 'aria-hidden': 'true' }, chevron());
            const chip = chipText(doc);
            const card = h('a', { class: 'doc', href: safeUrl(doc.url), target: '_blank', rel: 'noopener noreferrer' },
                h('span', { class: 'dico', 'aria-hidden': 'true', text: doc.icon }),
                h('span', { class: 'dbody' },
                    h('span', { class: 'dname', text: doc.name }),
                    h('span', { class: 'dmeta', text: 'Версия ' + doc.version + ' · от ' + doc.lastUpdate }),
                    chip ? h('span', { class: 'chip', text: chip }) : null
                ),
                state
            );
            card.addEventListener('click', function () {      // отметка «открыто»
                card.classList.add('read');
                state.textContent = '✓';
            });
            return card;
        });

        const title = h('h2', { class: 'ttl grad', id: 'md-t', tabindex: '-1', text: 'Мы обновили документы' });
        const accept = h('button', { class: 'btn primary', type: 'button', text: 'Ознакомился и принимаю' });
        const later = h('button', { class: 'later', type: 'button', text: 'Напомнить позже' });

        const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'md-t', 'aria-describedby': 'md-s' },
            h('div', { class: 'head' },
                h('div', { class: 'hico', 'aria-hidden': 'true', text: '📢' }),
                title,
                h('p', { class: 'sub', id: 'md-s', text: 'Откройте документ, чтобы прочитать, что изменилось.' })
            ),
            h('div', { class: 'list' }, cards),
            h('div', { class: 'foot' },
                accept,
                later,
                h('p', { class: 'note', text: 'Если закрыть окно, мы напомним об обновлении при следующем визите.' })
            )
        );

        overlay = h('div', { class: 'ov' }, modal);
        host = document.createElement('div');
        host.id = 'metro-docs-root';
        shadow = host.attachShadow({ mode: 'open' });
        shadow.append(h('style', { text: CSS }), h('div', { class: 'root' }, overlay));
        document.body.appendChild(host);

        prevOverflow = document.documentElement.style.overflow;
        document.documentElement.style.overflow = 'hidden';

        accept.addEventListener('click', function () {
            acceptUpdates(docs, true);
            log('Документы приняты:', docs.map(function (d) { return d.name; }).join(', '));
            closeModal();
        });
        later.addEventListener('click', closeModal);          // не сохраняем — покажем снова
        releaseTrap = trapFocus(modal, closeModal);
        title.focus();
        log('Окно обновлений показано');
    }

    // ========== ЗАПУСК ==========
    // Не накладываемся на cookie-баннер: ждём, пока посетитель сделает выбор
    function whenReady(cb) {
        const M = window.MetroNewCookies;
        if (CONFIG.waitForCookieChoice && M && typeof M.hasConsent === 'function' && !M.hasConsent()) {
            window.addEventListener('metronew:consent', function handler() {
                window.removeEventListener('metronew:consent', handler);
                setTimeout(cb, CONFIG.delayMs);
            });
            return;
        }
        setTimeout(cb, CONFIG.delayMs);
    }

    function init() {
        const updated = getUpdatedDocs();
        if (!updated.length) { log('Все документы актуальны'); return; }

        // Новый посетитель: ничего не принимал, значит «обновлять» нечего — просто запоминаем версии
        const isNew = updated.length === Object.keys(DOCS).length && updated.every(function (d) { return d.saved === null; });
        if (isNew && !CONFIG.showToNewVisitors) {
            acceptUpdates(updated, false);
            log('Новый посетитель: версии записаны без показа окна');
            return;
        }
        whenReady(function () { openModal(getUpdatedDocs()); });
    }

    // ========== ПУБЛИЧНЫЙ API ==========
    window.MetroUpdateDocs = Object.freeze({
        version: CONFIG.version,
        // Показать окно со всеми документами (для проверки), без перезагрузки страницы
        forceShow: function () { openModal(allDocs()); },
        getVersions: function () {
            const out = {};
            allDocs().forEach(function (d) {
                out[d.key] = { current: d.version, saved: d.saved, name: d.name, lastUpdate: d.lastUpdate };
            });
            return out;
        },
        checkUpdates: getUpdatedDocs,
        acceptAll: function () {
            const updated = getUpdatedDocs();
            if (!updated.length) return false;
            acceptUpdates(updated, true);
            return true;
        },
        docs: DOCS,
        config: CONFIG
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        init();
    }
})(window, document);
