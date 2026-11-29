// update-docs.js — Метро New · уведомление об обновлении документов
// Версия: 2.1.1
// Один статический файл, сервер не нужен.
// https://kirill12633.github.io/Metro.New.Official/ru/js/update-docs.js
//
// ★ При обновлении документа меняйте его version и lastUpdate в DOCS ниже.
// ★ В поле changes пишите 2–5 коротких пунктов «что изменилось» — они покажутся прямо в окне.
//
// Что фиксируется в localStorage (ключи совместимы с v2.0):
//   metro_doc_<doc>_v         — версия документа, о которой посетитель получил уведомление
//   metro_doc_<doc>_accepted  — дата нажатия «Подтвердить ознакомление»
//   metro_doc_<doc>_opened    — '1', если посетитель открыл документ из окна, иначе '0'
// Это отметка об уведомлении, а не доказательство прочтения. Для юридически значимого
// принятия условий используйте регистрацию/профиль (запись версии и даты на сервере).

(function (window, document) {
    'use strict';

    if (window.MetroUpdateDocs) return; // защита от двойной загрузки

    // ========== КОНФИГУРАЦИЯ ==========
    const CONFIG = Object.freeze({
        version: '2.1.1',
        storagePrefix: 'metro_doc_',
        // Политика показа (решите явно):
        showToNewVisitors: true,          // true: окно видят и те, кто пришёл впервые; false — им версии просто запоминаются
        notifyAboutNewDocuments: true,    // true: вернувшемуся посетителю покажем и НОВЫЙ документ, не только изменения
        waitForCookieChoice: true,        // не показывать окно, пока cookie-баннер (cookies.js) ждёт выбора
        delayMs: 600                      // пауза после загрузки страницы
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
            lastUpdate: '06 июня 2026 года',
            changes: []   // например: ['Уточнён срок хранения журнала входов', 'Добавлен раздел о cookie']
        },
        terms: {
            version: '1.1.0',
            url: 'https://kirill12633.github.io/Metro.New.Official/ru/help/terms-of-service/',
            name: 'Пользовательское соглашение',
            icon: '📝',
            lastUpdate: '06 апреля 2026 года',
            changes: []
        },
        site: {
            version: '1.0.0',
            url: 'https://kirill12633.github.io/Metro.New.Official/ru/help/site-guidelines/',
            name: 'Правила использования сайта',
            icon: '🌐',
            lastUpdate: '06 апреля 2026 года',
            changes: []
        }
    };
    Object.keys(DOCS).forEach(function (k) { Object.freeze(DOCS[k].changes); Object.freeze(DOCS[k]); });
    Object.freeze(DOCS);

    // ========== ХРАНИЛИЩЕ (с честным учётом сбоев) ==========
    // Порядок: localStorage → sessionStorage → память страницы. Каждая запись проверяется чтением.
    const memory = {};
    const RANK = { local: 0, session: 1, memory: 2 };

    function getItem(key) {
        // Запись, сделанная на этой странице, всегда новее того, что лежит в хранилище
        if (Object.prototype.hasOwnProperty.call(memory, key)) return memory[key];
        try { const v = localStorage.getItem(key); if (v !== null) return v; } catch (e) { /* ignore */ }
        try { const v = sessionStorage.getItem(key); if (v !== null) return v; } catch (e) { /* ignore */ }
        return null;
    }

    // Возвращает, где удалось сохранить: 'local' | 'session' | 'memory'
    function setItem(key, value) {
        memory[key] = value;
        try {
            localStorage.setItem(key, value);
            if (localStorage.getItem(key) === value) return 'local';
        } catch (e) { /* ignore */ }
        try {
            sessionStorage.setItem(key, value);
            if (sessionStorage.getItem(key) === value) return 'session';
        } catch (e) { /* ignore */ }
        return 'memory';
    }

    function getSavedVersion(docKey) { return getItem(CONFIG.storagePrefix + docKey + '_v'); }

    // Возвращает худший результат сохранения среди всех записей
    function acceptUpdates(docs, acknowledged, opened) {
        let worst = 'local';
        function track(mode) { if (RANK[mode] > RANK[worst]) worst = mode; }
        docs.forEach(function (doc) {
            track(setItem(CONFIG.storagePrefix + doc.key + '_v', doc.version));
            if (acknowledged) {
                track(setItem(CONFIG.storagePrefix + doc.key + '_accepted', new Date().toISOString()));
                track(setItem(CONFIG.storagePrefix + doc.key + '_opened', opened && opened[doc.key] ? '1' : '0'));
            }
        });
        return worst;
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

    // ========== ВНЕШНИЙ ВИД (Shadow DOM, стили сайта, без innerHTML и внешних иконок) ==========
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
            --c-bl: var(--blue, #4d94ff); --c-gr: var(--green, #34a853);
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
        .changes { margin: 8px 0 0; padding-left: 18px; font-size: .8rem; font-weight: 500; color: var(--c-tx2); }
        .changes li { margin: 2px 0; }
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

        .toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2147483300;
            width: max-content; max-width: min(92%, 480px); padding: 14px 22px; text-align: center; font-weight: 600; font-size: .85rem;
            background: var(--c-bg); color: var(--c-tx); border: 1px solid var(--c-ac); border-radius: var(--c-r);
            box-shadow: var(--c-sh), 0 8px 30px var(--c-acg); animation: fade .25s ease; }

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

    function changesList(doc) {
        if (!Array.isArray(doc.changes) || !doc.changes.length) return null;
        return h('ul', { class: 'changes' }, doc.changes.slice(0, 6).map(function (c) {
            return h('li', { text: String(c).slice(0, 200) });
        }));
    }

    // Предупреждение, если выбор не удалось сохранить надолго
    function showToast(message) {
        if (!document.body) return;
        const th = document.createElement('div');
        th.id = 'metro-docs-toast';
        const sh = th.attachShadow({ mode: 'open' });
        sh.append(h('style', { text: CSS }), h('div', { class: 'root' }, h('div', { class: 'toast', role: 'alert', text: message })));
        document.body.appendChild(th);
        setTimeout(function () { th.remove(); }, 9000);
    }

    const SAVE_WARNING = 'Браузер блокирует хранение данных: отметка действует только до закрытия страницы или вкладки, ' +
        'поэтому уведомление может появиться снова.';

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
        const returning = allDocs().some(function (d) { return d.saved !== null; });
        const opened = {};                                    // какие документы посетитель реально открыл

        const cards = docs.map(function (doc) {
            const state = h('span', { class: 'state', 'aria-hidden': 'true' }, chevron());
            const chip = returning ? chipText(doc) : null;   // «Новый документ» впервые пришедшему не нужен
            const card = h('a', { class: 'doc', href: safeUrl(doc.url), target: '_blank', rel: 'noopener noreferrer' },
                h('span', { class: 'dico', 'aria-hidden': 'true', text: doc.icon }),
                h('div', { class: 'dbody' },
                    h('span', { class: 'dname', text: doc.name }),
                    h('span', { class: 'dmeta', text: 'Версия ' + doc.version + ' · от ' + doc.lastUpdate }),
                    chip ? h('span', { class: 'chip', text: chip }) : null,
                    changesList(doc)
                ),
                state
            );
            card.addEventListener('click', function () {
                opened[doc.key] = true;
                card.classList.add('read');
                state.textContent = '✓';
            });
            return card;
        });

        const title = h('h2', { class: 'ttl grad', id: 'md-t', tabindex: '-1', text: returning ? 'Мы обновили документы' : 'Документы сайта' });
        const accept = h('button', { class: 'btn primary', type: 'button', text: 'Подтвердить ознакомление' });
        const later = h('button', { class: 'later', type: 'button', text: 'Напомнить позже' });

        const modal = h('div', { class: 'modal', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'md-t', 'aria-describedby': 'md-s' },
            h('div', { class: 'head' },
                h('div', { class: 'hico', 'aria-hidden': 'true', text: '📢' }),
                title,
                h('p', { class: 'sub', id: 'md-s', text: returning ? 'Откройте документ, чтобы прочитать, что изменилось.' : 'Откройте документ, чтобы прочитать условия использования сайта.' })
            ),
            h('div', { class: 'list' }, cards),
            h('div', { class: 'foot' },
                accept,
                later,
                h('p', { class: 'note', text: 'Кнопка лишь подтверждает, что вы увидели уведомление. Если закрыть окно, мы напомним позже.' })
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
            const mode = acceptUpdates(docs, true, opened);
            log('Ознакомление подтверждено (' + mode + '), открыто документов:', Object.keys(opened).length);
            closeModal();
            if (mode !== 'local') showToast(SAVE_WARNING);     // не делаем вид, что всё сохранилось
        });
        later.addEventListener('click', closeModal);          // ничего не сохраняем — покажем снова
        releaseTrap = trapFocus(modal, closeModal);
        title.focus();
        log('Окно обновлений показано');
    }

    // ========== ЗАПУСК ==========
    // Ждём, пока посетитель ответит на cookie-баннер. После КАЖДОГО события проверяем, что решение
    // действительно есть, и перепроверяем перед показом (за время паузы выбор мог быть сброшен).
    function cookieDecisionPending() {
        const M = window.MetroNewCookies;
        return !!(CONFIG.waitForCookieChoice && M && typeof M.hasConsent === 'function' && !M.hasConsent());
    }

    function whenReady(cb) {
        if (cookieDecisionPending()) {
            window.addEventListener('metronew:consent', function handler() {
                if (cookieDecisionPending()) return;          // событие было, но решения нет — ждём дальше
                window.removeEventListener('metronew:consent', handler);
                whenReady(cb);
            });
            return;
        }
        setTimeout(function () {
            if (cookieDecisionPending()) whenReady(cb);
            else cb();
        }, CONFIG.delayMs);
    }

    function init() {
        // Для проверки: добавьте ?docs-show к адресу страницы — окно покажется при любом состоянии браузера
        if (window.location.search.indexOf('docs-show') !== -1) {
            whenReady(function () { openModal(allDocs()); });
            return;
        }
        const all = allDocs();
        const returning = all.some(function (d) { return d.saved !== null; });
        let updated = all.filter(function (d) { return d.saved !== d.version; });
        if (!updated.length) { log('Все документы актуальны'); return; }

        // Первый визит: «обновлять» нечего — просто запоминаем текущие версии
        if (!returning && !CONFIG.showToNewVisitors) {
            acceptUpdates(updated, false);
            log('Первый визит: версии записаны без показа окна');
            return;
        }

        // Вернувшийся посетитель и появился новый документ — решает notifyAboutNewDocuments
        if (returning && !CONFIG.notifyAboutNewDocuments) {
            const fresh = updated.filter(function (d) { return d.saved === null; });
            if (fresh.length) {
                acceptUpdates(fresh, false);
                updated = updated.filter(function (d) { return d.saved !== null; });
            }
            if (!updated.length) return;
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
        // false — обновлений нет; иначе где сохранено: 'local' | 'session' | 'memory'
        acceptAll: function () {
            const updated = getUpdatedDocs();
            if (!updated.length) return false;
            return acceptUpdates(updated, true, {});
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
