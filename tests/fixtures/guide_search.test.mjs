import assert from 'node:assert/strict';
import test from 'node:test';
import {bindPublicGuideSearch} from '../../dist/assets/apps/website/src/guide_search.js';

class Element extends EventTarget {
  children = new Map();
  attributes = new Map();
  hidden = false;
  textContent = '';
  value = '';
  focus() { this.focused = true; }
  querySelector(name) { return this.children.get(name); }
  querySelectorAll(name) { return this.children.get(name) ?? []; }
  setAttribute(name, value) { this.attributes.set(name, value); }
  removeAttribute(name) { this.attributes.delete(name); }
}

function fixture() {
  const root = new Element();
  const add = (selector, parent = root, text = '') => {
    const field = new Element();
    field.textContent = text;
    parent.children.set(selector, field);
    return field;
  };
  const form = add('[data-guide-form]');
  form.hidden = true;
  const input = add('#guide-query');
  const reset = add('[data-guide-reset]');
  const status = add('#guide-search-status');
  const empty = add('[data-guide-empty]');
  const directory = add('#guide-directory');
  const summary = add('summary', directory);
  const cards = [
    ['Local SDKs', 'Use scoped credentials.', 'Developers'],
    ['Register an account', 'Open your workspace.', 'Docs'],
    ['Inspect evidence', 'Local observations.', 'Product']
  ].map(([title, description, label]) => {
    const card = new Element();
    add('h3', card, title);
    add('p', card, description);
    add('.eyebrow', card, label);
    return card;
  });
  add('.text-link', cards[0], 'Use the CLI');
  directory.children.set('[data-public-guide]', cards);
  const enter = value => {
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  return {root, form, input, reset, status, empty, directory, summary, cards, enter};
}

test('all words are matched across visible public metadata, with normalized case and whitespace', () => {
  const {root, form, enter, directory, cards, status} = fixture();
  bindPublicGuideSearch(root);
  assert.equal(form.hidden, false);
  enter('  ＳＤＫＳ   credentials developers ');
  assert.equal(directory.open, true);
  assert.deepEqual(cards.map(card => card.hidden), [false, true, true]);
  assert.equal(status.textContent, '1 of 3 guides match.');
  enter('cli');
  assert.deepEqual(cards.map(card => card.hidden), [false, true, true]);
  enter('local');
  assert.deepEqual(cards.map(card => card.hidden), [false, true, false]);
});

test('empty results and both keyboard and button reset restore all original links', () => {
  const {root, input, reset, enter, directory, cards, empty, summary, status} = fixture();
  bindPublicGuideSearch(root);
  enter('unavailable');
  assert.equal(empty.hidden, false);
  assert.equal(status.textContent, '0 of 3 guides match.');
  assert.ok(cards.every(card => card.hidden));
  input.dispatchEvent(Object.assign(new Event('keydown'), {key: 'Escape'}));
  assert.equal(input.focused, true);
  assert.equal(directory.open, false);
  assert.equal(empty.hidden, true);
  assert.equal(summary.textContent, 'Browse all public guides');
  assert.ok(cards.every(card => !card.hidden));
  enter('workspace');
  reset.dispatchEvent(new Event('click'));
  assert.equal(input.value, '');
  assert.ok(cards.every(card => !card.hidden));
});

test('submit keeps the page local and focuses the status instead of navigating', () => {
  const {root, form, status, directory, enter} = fixture();
  bindPublicGuideSearch(root);
  enter('account');
  const submit = new Event('submit', {cancelable: true});
  form.dispatchEvent(submit);
  assert.equal(submit.defaultPrevented, true);
  assert.equal(status.focused, true);
  assert.equal(directory.open, true);
});

test('overlong input is rejected without truncation and native search clearing restores all guides', () => {
  const {root, input, cards, enter} = fixture();
  bindPublicGuideSearch(root);
  enter('x'.repeat(121));
  assert.equal(input.attributes.get('aria-invalid'), 'true');
  assert.ok(cards.every(card => !card.hidden));
  enter('evidence');
  assert.equal(input.attributes.has('aria-invalid'), false);
  input.value = '';
  input.dispatchEvent(new Event('search'));
  assert.ok(cards.every(card => !card.hidden));
});

test('missing enhancement controls leave the native directory and links intact', () => {
  const {root, form, cards} = fixture();
  root.children.delete('[data-guide-reset]');
  bindPublicGuideSearch(root);
  assert.equal(form.hidden, true);
  assert.ok(cards.every(card => !card.hidden));
});
