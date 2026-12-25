const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const rootPath = path.join(__dirname, '..');
const shared = fs.readFileSync(path.join(rootPath, 'js', 'theme-init.js'), 'utf8');
const home = fs.readFileSync(path.join(rootPath, 'index.html'), 'utf8');
const early = home.match(/<script>\s*(\(function \(\) \{\s*var p = new URLSearchParams[\s\S]*?\}\)\(\);)\s*<\/script>/)[1];

function events() {
    const handlers = new Map();
    return {
        addEventListener(name, handler) {
            if (!handlers.has(name)) handlers.set(name, []);
            handlers.get(name).push(handler);
        },
        emit(name, value) {
            for (const handler of handlers.get(name) || []) handler(value);
        }
    };
}

function element() {
    const classes = new Set();
    return {
        style: {},
        classList: {
            add(name) { classes.add(name); },
            remove(name) { classes.delete(name); },
            contains(name) { return classes.has(name); },
            toggle(name, force) {
                if (force) classes.add(name);
                else classes.delete(name);
            }
        }
    };
}

function setup({ preference, system = false, search = '', hasBody = false } = {}) {
    const storage = new Map();
    if (preference) storage.set('theme-preference', preference);
    const localStorage = {
        getItem(key) { return storage.get(key) || null; },
        setItem(key, value) { storage.set(key, value); }
    };
    const media = Object.assign(events(), { matches: system });
    const window = Object.assign(events(), { matchMedia() { return media; } });
    const root = element();
    const body = element();
    const metas = ['light', 'dark'].map(mode => {
        const attrs = { media: `(prefers-color-scheme: ${mode})`, content: mode === 'light' ? '#ececea' : '#121521' };
        return {
            set content(value) { attrs.content = value; },
            get content() { return attrs.content; },
            setAttribute(key, value) { attrs[key] = value; },
            removeAttribute(key) { delete attrs[key]; },
            attrs
        };
    });
    const document = {
        documentElement: root,
        body: hasBody ? body : null,
        querySelectorAll() { return metas; }
    };
    let observer;
    class MutationObserver {
        constructor(callback) { this.callback = callback; observer = this; }
        observe() {}
        disconnect() {}
        fire() { this.callback(); }
    }
    const context = {
        window, document, localStorage, location: { search }, URLSearchParams, MutationObserver,
        matchMedia: window.matchMedia
    };
    const run = code => vm.runInNewContext(code, context);
    return {
        root, body, document, metas, window, media, localStorage,
        init() { run(early); },
        shared() { run(shared); },
        insertBody() { document.body = body; observer.fire(); },
        bodyChanged() { observer.fire(); }
    };
}

function expectTheme(env, dark) {
    const color = dark ? '#121521' : '#ececea';
    assert.equal(env.root.classList.contains('dark-mode'), dark);
    assert.equal(env.root.classList.contains('light-mode'), !dark);
    assert.equal(env.root.style.colorScheme, dark ? 'dark' : 'light');
    assert.equal(env.root.style.backgroundColor, color);
    for (const meta of env.metas) {
        assert.equal(meta.content, color);
        assert.equal(meta.attrs.media, undefined);
    }
}

test('early bootstrap applies system and saved themes before body or external resources', () => {
    for (const [preference, system, dark] of [
        [null, false, false], [null, true, true], ['dark', false, true], ['light', true, false],
        ['system', true, true], ['invalid', true, true]
    ]) {
        const env = setup({ preference, system });
        env.init();
        expectTheme(env, dark);
        assert.equal(env.document.body, null);
    }
});

test('cross-page theme parameters override saved preference in the head', () => {
    const env = setup({ preference: 'light', search: '?theme=dark' });
    env.init();
    expectTheme(env, true);
    assert.equal(env.localStorage.getItem('theme-preference'), 'dark');
    env.shared();
    assert.equal(env.window._themePreference, 'dark');
});

test('shared theme initializes the body as soon as it exists and keeps it in sync', () => {
    const env = setup({ preference: 'dark' });
    env.shared();
    env.insertBody();
    expectTheme(env, true);
    assert.equal(env.body.classList.contains('dark-mode'), true);
    env.window._themePreference = 'light';
    env.body.classList.remove('dark-mode');
    env.bodyChanged();
    expectTheme(env, false);
    assert.equal(env.body.classList.contains('dark-mode'), false);
});

test('system changes and cross-tab storage changes update root, meta and body', () => {
    const env = setup({ hasBody: true });
    env.shared();
    env.media.matches = true;
    env.media.emit('change', { matches: true });
    expectTheme(env, true);
    assert.equal(env.body.classList.contains('dark-mode'), true);
    env.localStorage.setItem('theme-preference', 'light');
    env.window.emit('storage', { key: 'theme-preference' });
    expectTheme(env, false);
    assert.equal(env.body.classList.contains('dark-mode'), false);
    env.media.matches = false;
    env.media.emit('change', { matches: false });
    expectTheme(env, false);
});

test('all navigation pages initialize theme before styles and use matching Safari colors', () => {
    const files = fs.readdirSync(rootPath, { recursive: true })
        .filter(file => file.endsWith('.html') && !file.startsWith('.git'));
    let count = 0;
    for (const file of files) {
        const html = fs.readFileSync(path.join(rootPath, file), 'utf8');
        if (!html.includes('mob-navtabs.js')) continue;
        count++;
        const expectedPath = path.dirname(file) === '.' ? 'js/theme-init.js' : '../js/theme-init.js';
        assert.ok(html.includes(`src="${expectedPath}"`), file);
        assert.ok(html.indexOf('var p = new URLSearchParams') < html.indexOf('rel="stylesheet"'), file);
        assert.ok(html.indexOf('var p = new URLSearchParams') < html.indexOf('js/theme-init.js'), file);
        assert.ok(html.includes('viewport-fit=cover'), file);
        assert.equal((html.match(/<meta name="theme-color"/g) || []).length, 2, file);
        assert.ok(html.includes('content="#ececea" media="(prefers-color-scheme: light)"'), file);
        assert.ok(html.includes('content="#121521" media="(prefers-color-scheme: dark)"'), file);
    }
    assert.equal(count, 22);
});
