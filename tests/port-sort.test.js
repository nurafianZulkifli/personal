const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const script = fs.readFileSync(path.join(root, 'js', 'portFunct.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'works-by-nrfz.html'), 'utf8');

function events() {
    const handlers = new Map();
    return {
        addEventListener(name, handler) { handlers.set(name, handler); },
        emit(name) {
            if (handlers.has(name)) handlers.get(name).call(this, { preventDefault() {} });
        }
    };
}

function setup() {
    const document = events();
    const dropdown = Object.assign(events(), { value: 'newest' });
    const search = events();
    const cards = [
        { title: 'Beta', date: '2023-01-01' },
        { title: 'Zulu', date: '2026-12-25' },
        { title: 'Alpha', date: '2023-01-01' },
        { title: 'Delta', date: '2020-01-01' }
    ].map(({ title, date }) => ({
        dataset: { date },
        style: {},
        querySelector() { return { textContent: title }; }
    }));
    let displayed = [...cards];
    const container = {
        classList: { add() {}, remove() {} },
        querySelectorAll() { return displayed; },
        set innerHTML(value) { if (value === '') displayed = []; },
        appendChild(card) { displayed.push(card); }
    };
    document.querySelector = () => container;
    document.querySelectorAll = () => [];
    document.getElementById = id => ({
        'sort-options': dropdown, 'search-input': search
    })[id];
    vm.runInNewContext(script, { document, setTimeout() {} });
    document.emit('DOMContentLoaded');
    return {
        dropdown,
        titles: () => displayed.map(card => card.querySelector().textContent)
    };
}

test('Works cards are newest first on load and retain source order for equal dates', () => {
    assert.deepEqual(setup().titles(), ['Zulu', 'Beta', 'Alpha', 'Delta']);
});

test('oldest and alphabetical remain selectable, and newest can be reapplied', () => {
    const env = setup();
    env.dropdown.value = 'oldest';
    env.dropdown.emit('change');
    assert.deepEqual(env.titles(), ['Delta', 'Beta', 'Alpha', 'Zulu']);
    env.dropdown.value = 'alphabetical';
    env.dropdown.emit('change');
    assert.deepEqual(env.titles(), ['Alpha', 'Beta', 'Delta', 'Zulu']);
    env.dropdown.value = 'newest';
    env.dropdown.emit('change');
    assert.deepEqual(env.titles(), ['Zulu', 'Beta', 'Alpha', 'Delta']);
});

test('Works HTML selects newest and already lists all cards in descending date order', () => {
    assert.match(html, /<option value="newest" selected>Newest<\/option>/);
    const dates = Array.from(html.matchAll(/<div class="card [^"]+" data-date="([^"]+)">/g), match => match[1]);
    assert.equal(dates.length, 22);
    assert.deepEqual(dates, [...dates].sort((a, b) => b.localeCompare(a)));
    assert.equal(dates[0], '2026-12-25');
});
