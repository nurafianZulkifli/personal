const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/mob-navtabs.js'), 'utf8');

function setup(viewport) {
    const classes = new Set();
    const styles = new Map();
    const listeners = new Map();
    const nav = {
        classList: {
            add: (name) => classes.add(name),
            remove: (name) => classes.delete(name),
            contains: (name) => classes.has(name)
        },
        style: {
            setProperty: (name, value) => styles.set(name, value),
            removeProperty: (name) => styles.delete(name)
        },
        getBoundingClientRect: () => ({
            bottom: 740 - Number.parseFloat(styles.get('--mobile-nav-viewport-offset') || '0')
        })
    };
    const root = { clientHeight: 740, scrollHeight: 2000 };
    const document = {
        body: {},
        documentElement: root,
        scrollingElement: root,
        querySelector: (selector) => selector === '.mobile-bottom-nav' ? nav : null,
        querySelectorAll: () => [],
        getElementById: () => null,
        addEventListener: () => {}
    };
    const window = {
        innerWidth: 440,
        scrollY: 0,
        location: { pathname: '/' },
        visualViewport: viewport,
        addEventListener: (name, listener) => {
            if (!listeners.has(name)) listeners.set(name, []);
            listeners.get(name).push(listener);
        },
        requestAnimationFrame: (callback) => callback()
    };
    if (viewport) {
        viewport.addEventListener = (name, listener) => {
            viewport[name] = listener;
        };
    }
    vm.runInNewContext(source, {
        window, document, navigator: {}, MutationObserver: class { observe() {} }
    });
    return {
        classes, styles, viewport, window,
        scroll: (position) => {
            window.scrollY = position;
            listeners.get('scroll').forEach((listener) => listener());
        },
        resize: () => listeners.get('resize').forEach((listener) => listener())
    };
}

test('anchors the nav to the visible WebView viewport and follows toolbar changes', () => {
    const state = setup({ height: 690, offsetTop: 0, scale: 1 });
    assert.equal(state.styles.get('--mobile-nav-viewport-offset'), '50px');

    state.viewport.height = 710;
    state.viewport.resize();
    assert.equal(state.styles.get('--mobile-nav-viewport-offset'), '30px');

    state.viewport.height = 660;
    state.viewport.offsetTop = 20;
    state.viewport.scroll();
    assert.equal(state.styles.get('--mobile-nav-viewport-offset'), '60px');

    state.viewport.height = 740;
    state.viewport.offsetTop = 0;
    state.viewport.resize();
    assert.equal(state.styles.get('--mobile-nav-viewport-offset'), '0px');
});

test('does not offset the nav when zoomed and restores alignment when zoom ends', () => {
    const state = setup({ height: 690, offsetTop: 0, scale: 1 });
    assert.equal(state.styles.get('--mobile-nav-viewport-offset'), '50px');

    state.viewport.scale = 2;
    state.viewport.resize();
    assert.equal(state.styles.has('--mobile-nav-viewport-offset'), false);

    state.viewport.height = 700;
    state.viewport.scale = 1;
    state.viewport.resize();
    assert.equal(state.styles.get('--mobile-nav-viewport-offset'), '40px');
});

test('scroll direction still controls labels without a dedicated scroller', () => {
    const state = setup({ height: 690, offsetTop: 0, scale: 1 });
    state.viewport.resize();
    assert.equal(state.classes.has('labels-hidden'), false);

    state.scroll(25);
    assert.equal(state.classes.has('labels-hidden'), true);
    state.scroll(0);
    assert.equal(state.classes.has('labels-hidden'), false);

    state.window.innerWidth = 1200;
    state.resize();
    assert.equal(state.styles.has('--mobile-nav-viewport-offset'), false);
});

test('falls back to native fixed positioning when visualViewport is unavailable', () => {
    const state = setup(null);
    assert.equal(state.styles.has('--mobile-nav-viewport-offset'), false);
    state.scroll(25);
    assert.equal(state.classes.has('labels-hidden'), true);
});

test('keeps the safe area outside the pill and clears content in both themes', () => {
    const css = fs.readFileSync(path.join(__dirname, '../css/style-mobNav.css'), 'utf8');
    assert.match(css, /\.mobile-bottom-nav\s*\{[^}]*padding-bottom: var\(--mobile-nav-safe-area, env\(safe-area-inset-bottom, 0px\)\)/);
    assert.match(css, /\.mobile-bottom-nav ul\s*\{\s*padding-bottom: 4px;/);
    assert.match(css, /body:has\(> \.mobile-bottom-nav\),\s*body\.dark-mode:has\(> \.mobile-bottom-nav\)\s*\{\s*padding-bottom: calc\(100px \+ var\(--mobile-nav-safe-area, env\(safe-area-inset-bottom, 0px\)\)\)/);
});
