const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const script = fs.readFileSync(path.join(__dirname, '..', 'js', 'mob-navtabs.js'), 'utf8');

function events() {
    const listeners = new Map();
    return {
        addEventListener(name, listener) {
            if (!listeners.has(name)) listeners.set(name, []);
            listeners.get(name).push(listener);
        },
        emit(name) {
            for (const listener of listeners.get(name) || []) listener();
        }
    };
}

function setup({ mobile = true, scroller = false, viewport = false, position = 0 } = {}) {
    const window = Object.assign(events(), {
        innerWidth: mobile ? 390 : 1200,
        location: { pathname: '/' },
        scrollY: position,
        requestAnimationFrame(callback) { frames.push(callback); }
    });
    const frames = [];
    const classes = new Set();
    const nav = { classList: {
        add(name) { classes.add(name); },
        remove(name) { classes.delete(name); },
        contains(name) { return classes.has(name); }
    } };
    const scroll = scroller && Object.assign(events(), {
        scrollTop: position, clientHeight: 700, scrollHeight: 2000
    });
    const visualViewport = viewport && Object.assign(events(), {
        pageTop: position, height: 700, scale: 1
    });
    const root = { scrollHeight: 2000, clientHeight: 700 };
    const document = Object.assign(events(), {
        body: {},
        documentElement: root,
        scrollingElement: root,
        querySelector(selector) { return selector === '.mobile-bottom-nav' ? nav : null; },
        querySelectorAll() { return []; },
        getElementById(id) { return id === 'personal-scroll' ? scroll : null; }
    });
    window.visualViewport = visualViewport || undefined;
    vm.runInNewContext(script, {
        window, document, navigator: {}, MutationObserver: class { observe() {} }
    });

    function flush() {
        while (frames.length) frames.shift()();
    }
    function scrollTo(value, source = scroll || window) {
        if (source === scroll) scroll.scrollTop = value;
        else if (source === visualViewport) visualViewport.pageTop = value;
        else window.scrollY = value;
        source.emit('scroll');
        flush();
    }
    return {
        window, scroll, visualViewport, frames, scrollTo, flush,
        hidden: () => nav.classList.contains('labels-hidden')
    };
}

test('mobile nav waits for 20px of movement in each direction and resets at the top', () => {
    const env = setup();
    env.scrollTo(10);
    env.scrollTo(15);
    env.scrollTo(11);
    assert.equal(env.hidden(), false);
    env.scrollTo(30);
    assert.equal(env.hidden(), false);
    env.scrollTo(31);
    assert.equal(env.hidden(), true);
    env.scrollTo(21);
    assert.equal(env.hidden(), true);
    env.scrollTo(20);
    assert.equal(env.hidden(), false);
    env.scrollTo(100);
    assert.equal(env.hidden(), true);
    env.scrollTo(81);
    assert.equal(env.hidden(), true);
    env.scrollTo(80);
    assert.equal(env.hidden(), false);
    env.scrollTo(20);
    assert.equal(env.hidden(), false);
});

test('reversals below the threshold do not reset the direction anchor', () => {
    const env = setup();
    env.scrollTo(40);
    env.scrollTo(35);
    env.scrollTo(45);
    assert.equal(env.hidden(), true);
    env.scrollTo(60);
    env.scrollTo(55);
    env.scrollTo(40);
    assert.equal(env.hidden(), false);
});

test('nested mobile scrolling and viewport resizing are observed and frame updates coalesce', () => {
    const env = setup({ scroller: true, viewport: true });
    env.scrollTo(300, env.window);
    assert.equal(env.hidden(), false);
    env.scroll.scrollTop = 21;
    env.scroll.emit('scroll');
    env.visualViewport.emit('resize');
    env.window.emit('scroll');
    assert.equal(env.frames.length, 1);
    env.flush();
    assert.equal(env.hidden(), true);
    env.scrollTo(1);
    assert.equal(env.hidden(), false);
    env.scrollTo(1300);
    assert.equal(env.hidden(), true);
    env.scrollTo(1500);
    assert.equal(env.hidden(), true);
    env.scrollTo(1280);
    assert.equal(env.hidden(), false);
});

test('visual viewport scroll is used without zoom and native scroll is used when zoomed', () => {
    const env = setup({ viewport: true });
    env.scrollTo(21, env.visualViewport);
    assert.equal(env.hidden(), true);
    env.visualViewport.scale = 2;
    env.scrollTo(0);
    assert.equal(env.hidden(), false);
    env.scrollTo(21);
    assert.equal(env.hidden(), true);
});

test('desktop scrolling is ignored and resizing resets the anchor and compact state', () => {
    const env = setup({ mobile: false });
    env.scrollTo(100);
    assert.equal(env.hidden(), false);
    env.window.innerWidth = 994;
    env.window.emit('resize');
    env.scrollTo(119);
    assert.equal(env.hidden(), false);
    env.scrollTo(120);
    assert.equal(env.hidden(), true);
    env.window.innerWidth = 995;
    env.window.emit('resize');
    assert.equal(env.hidden(), false);
    env.scrollTo(200);
    assert.equal(env.hidden(), false);
    env.window.innerWidth = 994;
    env.window.emit('resize');
    env.scrollTo(219);
    assert.equal(env.hidden(), false);
    env.scrollTo(220);
    assert.equal(env.hidden(), true);
});
