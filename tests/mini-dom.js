// A page small enough to run in a test: the real engine and the real screens on a tiny DOM with a
// clock you move by hand. It knows just enough HTML, selectors and events to TAP through the game
// (onclick attributes, links, the capture listeners of the walkthrough), so a test can play a flow
// instead of calling functions. Not a test suite itself (tests/run.js only runs test_*.js).
//
//   const page = require('./mini-dom').open();
//   page.run("GameState.startNewGame(...)"); page.tap('a.nav-item[href="#scouting"]'); page.wait(300);
const vm = require('vm'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..') + '/';

const VOID = new Set(['br', 'img', 'input', 'hr', 'meta', 'link', 'path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse', 'use', 'stop', 'col']);
const decode = s => s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&');

// ---- selectors: tag, #id, .class, [attr], [attr op "v"], descendant, child, comma ----
const cache = new Map();
function compile(sel) {
    if (cache.has(sel)) return cache.get(sel);
    const groups = []; let parts = [], i = 0, comb = ' ', cur = null;
    const part = () => cur || (cur = { comb, tag: null, tests: [] });
    const end = () => { if (cur) { parts.push(cur); cur = null; comb = ' '; } };
    while (i < sel.length) {
        const c = sel[i];
        if (c === ',') { end(); groups.push(parts); parts = []; comb = ' '; i++; }
        else if (c === '>') { end(); comb = '>'; i++; }
        else if (/\s/.test(c)) { end(); i++; }
        else if (c === '*') { part(); i++; }
        else if (c === '[') {
            const m = /^\[\s*([\w-]+)\s*(?:([*^$]?=)\s*(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\s*\]/.exec(sel.slice(i));
            if (!m) throw new Error('mini-dom: selector ' + sel);
            const [, name, op] = m, v = m[3] != null ? m[3] : m[4] != null ? m[4] : m[5];
            part().tests.push(e => {
                const a = e.getAttribute(name); if (a == null) return false;
                return !op || (op === '=' ? a === v : op === '*=' ? a.includes(v) : op === '^=' ? a.startsWith(v) : a.endsWith(v));
            });
            i += m[0].length;
        } else {
            const m = /^([.#]?)([\w-]+)/.exec(sel.slice(i));
            if (!m) throw new Error('mini-dom: selector ' + sel);
            const n = m[2];
            if (m[1] === '.') part().tests.push(e => e.classList.contains(n));
            else if (m[1] === '#') part().tests.push(e => e.id === n);
            else part().tag = n.toLowerCase();
            i += m[0].length;
        }
    }
    end(); groups.push(parts); cache.set(sel, groups);
    return groups;
}
const fits = (e, p) => (!p.tag || p.tag === e.tagName.toLowerCase()) && p.tests.every(t => t(e));
function matches(e, parts, k) {
    if (!fits(e, parts[k])) return false;
    if (!k) return true;
    let up = e.parentElement;
    if (parts[k].comb === '>') return !!up && matches(up, parts, k - 1);
    for (; up; up = up.parentElement) if (matches(up, parts, k - 1)) return true;
    return false;
}

exports.open = function (opts) {
    opts = opts || {};
    const errors = [], store = {}, winL = {}, docL = { capture: [] };
    let now = 0, seq = 0, timers = [];

    class El {
        constructor(tag) { this.tagName = tag.toUpperCase(); this.attrs = {}; this.childNodes = []; this.parentElement = null; this.style = {}; this.scrollTop = 0; this.scrollHeight = 0; this.offsetHeight = 170; }
        get id() { return this.attrs.id || ''; } set id(v) { this.attrs.id = v; }
        get className() { return this.attrs.class || ''; } set className(v) { this.attrs.class = v; }
        get classList() {
            const e = this, all = () => (e.attrs.class || '').split(/\s+/).filter(Boolean), put = a => { e.attrs.class = a.join(' '); };
            return {
                contains: c => all().includes(c), add: (...c) => put([...new Set(all().concat(c))]), remove: (...c) => put(all().filter(x => !c.includes(x))),
                toggle(c, on) { const has = all().includes(c), want = on === undefined ? !has : !!on; if (want !== has) want ? this.add(c) : this.remove(c); return want; },
            };
        }
        getAttribute(n) { return n in this.attrs ? this.attrs[n] : null; }
        setAttribute(n, v) { this.attrs[n] = String(v); } removeAttribute(n) { delete this.attrs[n]; } hasAttribute(n) { return n in this.attrs; }
        get disabled() { return 'disabled' in this.attrs; } set disabled(v) { if (v) this.attrs.disabled = ''; else delete this.attrs.disabled; }
        // data-* attributes, read-only (the match screen's tabs read el.dataset.t)
        get dataset() { const o = {}; for (const k of Object.keys(this.attrs)) if (k.indexOf('data-') === 0) o[k.slice(5).replace(/-([a-z])/g, (m, c) => c.toUpperCase())] = this.attrs[k]; return o; }
        get children() { return this.childNodes.filter(c => c instanceof El); }
        get textContent() { return this.childNodes.map(c => c instanceof El ? c.textContent : c).join(''); }
        set textContent(v) { this.childNodes = [String(v)]; }
        get innerHTML() { return this.childNodes.map(c => c instanceof El ? c.outerHTML : c).join(''); }
        set innerHTML(h) { this.childNodes = []; parseInto(this, String(h)); }
        get outerHTML() { const t = this.tagName.toLowerCase(); return `<${t}${Object.entries(this.attrs).map(([k, v]) => ` ${k}="${v}"`).join('')}>${this.innerHTML}</${t}>`; }
        appendChild(c) { if (c.parentElement) c.remove(); c.parentElement = this; this.childNodes.push(c); return c; }
        insertAdjacentHTML(where, h) {
            if (where !== 'afterbegin' && where !== 'beforeend') throw new Error('mini-dom: insertAdjacentHTML ' + where);
            const old = this.childNodes; this.childNodes = []; parseInto(this, String(h));
            this.childNodes = where === 'afterbegin' ? this.childNodes.concat(old) : old.concat(this.childNodes);
        }
        remove() { const p = this.parentElement; if (p) p.childNodes = p.childNodes.filter(c => c !== this); this.parentElement = null; }
        contains(x) { for (; x; x = x.parentElement) if (x === this) return true; return false; }
        get isConnected() { return html.contains(this); }
        walk(f) { for (const c of this.childNodes) if (c instanceof El) { if (f(c) === false) return false; if (c.walk(f) === false) return false; } }
        querySelectorAll(s) { const g = compile(s), out = []; this.walk(e => { if (g.some(p => matches(e, p, p.length - 1))) out.push(e); }); return out; }
        querySelector(s) { const g = compile(s); let hit = null; this.walk(e => { if (g.some(p => matches(e, p, p.length - 1))) { hit = e; return false; } }); return hit; }
        closest(s) { const g = compile(s); for (let e = this; e; e = e.parentElement) if (g.some(p => matches(e, p, p.length - 1))) return e; return null; }
        getBoundingClientRect() { return { left: 10, top: 100, width: 100, height: 20, right: 110, bottom: 120 }; }
        scrollIntoView() { } scrollTo(o) { if (o && o.top != null) this.scrollTop = o.top; } focus() { } blur() { } addEventListener() { } removeEventListener() { }
        get value() {
            if (this._value !== undefined) return this._value;
            if (this.tagName !== 'SELECT') return this.attrs.value || '';
            const o = this.querySelector('option[selected]') || this.querySelector('option'); return o ? o.attrs.value || '' : '';
        }
        set value(v) { this._value = String(v); }
        fire(type) { const f = this['on' + type], a = this.attrs['on' + type], e = event(this); if (typeof f === 'function') f.call(this, e); else if (a) handler(this, a, e); }
        click() {
            if (this.disabled) return;
            const e = event(this);
            docL.capture.forEach(f => f(e));
            for (let n = this; n && !e.stopped; n = n.parentElement) {
                e.currentTarget = n;
                if (typeof n.onclick === 'function') n.onclick(e); else if (n.attrs.onclick) { if (handler(n, n.attrs.onclick, e) === false) e.defaultPrevented = true; }
            }
            const a = this.closest('a');
            if (a && !e.defaultPrevented && /^#./.test(a.attrs.href || '')) location.hash = a.attrs.href;
        }
    }
    const event = t => ({ target: t, currentTarget: t, defaultPrevented: false, stopped: false, stopPropagation() { this.stopped = true; }, preventDefault() { this.defaultPrevented = true; } });
    const handler = (el, code, e) => {
        try { sb.__el = el; sb.__ev = e; return vm.runInContext(`(function(event){${code}\n}).call(__el, __ev)`, sb, { filename: 'onclick' }); }
        catch (x) { errors.push(code.slice(0, 80) + ' -> ' + (x && x.stack || x).toString().split('\n').slice(0, 3).join(' ')); }
    };
    function parseInto(host, h) {
        const re = /<!--[\s\S]*?-->|<\/([\w-]+)\s*>|<([\w-]+)((?:\s+[\w:@.-]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s"'>]+))?)*)\s*(\/?)>/g;
        const stack = [host]; let last = 0, m;
        const text = s => { if (s) stack[stack.length - 1].childNodes.push(decode(s)); };
        while ((m = re.exec(h))) {
            text(h.slice(last, m.index)); last = re.lastIndex;
            if (m[1]) { const t = m[1].toUpperCase(); for (let i = stack.length - 1; i > 0; i--) if (stack[i].tagName === t) { stack.length = i; break; } continue; }
            if (!m[2]) continue;
            const e = new El(m[2]);
            for (const a of (m[3] || '').matchAll(/([\w:@.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) e.attrs[a[1]] = decode(a[2] != null ? a[2] : a[3] != null ? a[3] : a[4] || '');
            e.parentElement = stack[stack.length - 1]; e.parentElement.childNodes.push(e);
            if (!m[4] && !VOID.has(m[2].toLowerCase())) stack.push(e);
        }
        text(h.slice(last));
    }

    const html = new El('html'), head = new El('head'), body = new El('body'), app = new El('div');
    html.appendChild(head); html.appendChild(body); app.id = 'app'; body.appendChild(app);
    const document = {
        documentElement: html, head, body, createElement: t => new El(t), readyState: 'complete', hidden: false,
        getElementById: id => { let hit = null; html.walk(e => { if (e.attrs.id === id) { hit = e; return false; } }); return hit; },
        querySelector: s => html.querySelector(s), querySelectorAll: s => html.querySelectorAll(s),
        addEventListener: (t, f, cap) => { if (t === 'click' && cap) docL.capture.push(f); }, removeEventListener() { },
    };
    const later = (f, ms, every) => { timers.push({ id: ++seq, at: now + (ms || 0), f, every }); return seq; };
    const drop = id => { timers = timers.filter(t => t.id !== id); };
    const location = { _h: '', get hash() { return this._h; }, set hash(v) { v = String(v); v = v && v[0] !== '#' ? '#' + v : v; if (v === this._h) return; this._h = v; later(() => (winL.hashchange || []).forEach(f => f()), 0); } };
    const sb = {
        console: { log() { }, warn() { }, error: (...a) => errors.push(a.map(x => (x && x.stack) || String(x)).join(' ').slice(0, 400)) },
        Math, Date, JSON, document, location, innerWidth: 390, innerHeight: 780, scrollTo() { }, navigator: { language: 'en' },
        setTimeout: (f, ms) => later(f, ms), clearTimeout: drop, setInterval: (f, ms) => later(f, ms, ms || 1), clearInterval: drop,
        MutationObserver: class { observe() { } disconnect() { } }, getComputedStyle: e => e.style, requestAnimationFrame: f => later(f, 16),
        indexedDB: undefined, localStorage: { getItem: k => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: k => { delete store[k]; } },
        addEventListener: (t, f) => { (winL[t] = winL[t] || []).push(f); }, removeEventListener() { }, matchMedia: () => ({ matches: false, addEventListener() { } }),
    };
    sb.window = sb; vm.createContext(sb);

    // everything the bundle ships, in its order; main.js boots the app on its own and stays out
    const build = fs.readFileSync(root + 'scripts/build-mobile.js', 'utf8');
    const list = n => [...build.match(new RegExp(n + '\\s*=\\s*\\[([\\s\\S]*?)\\]'))[1].matchAll(/'([^']+\.js)'/g)].map(m => m[1]);
    const skip = new Set(['main.js', 'music-manifest.js'].concat(opts.skip || []));
    for (const [dir, files] of [['js/', list('ENGINE_FILES')], ['ui/js/', list('UI_JS_FILES')]])
        for (const f of files) if (!skip.has(f) && fs.existsSync(root + dir + f)) vm.runInContext(fs.readFileSync(root + dir + f, 'utf8'), sb, { filename: dir + f });

    const page = {
        sb, errors, store, document,
        run: c => vm.runInContext('(function(){' + c + '})()', sb),
        // move the clock: timers fire in order, intervals again and again
        wait(ms) {
            const end = now + ms;
            for (let guard = 0; guard < 20000; guard++) {
                const t = timers.filter(x => x.at <= end).sort((a, b) => a.at - b.at || a.id - b.id)[0];
                if (!t) break;
                now = Math.max(now, t.at);
                if (t.every) t.at = now + t.every; else drop(t.id);
                try { t.f(); } catch (e) { errors.push('timer: ' + ((e && e.stack) || e).toString().split('\n').slice(0, 3).join(' ')); }
            }
            now = end;
        },
        $: s => document.querySelector(s),
        $$: s => document.querySelectorAll(s),
        // tap an element (the first one that fits); false if it is not there or switched off
        tap(s) { const e = typeof s === 'string' ? document.querySelector(s) : s; if (!e || e.disabled) return false; e.click(); return true; },
        // pick a value in a <select> or slider
        pick(e, v, type) { if (typeof e === 'string') e = document.querySelector(e); if (!e) return false; e.value = v; e.fire(type || 'change'); return true; },
    };
    return page;
};
