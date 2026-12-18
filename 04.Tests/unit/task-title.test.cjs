const assert = require('node:assert/strict');
const { test } = require('node:test');

const { normalizeTaskTitle } = require('../../03.Code/backend/dist/task-title.js');

test('trims leading and trailing whitespace without changing the title itself', () => {
  assert.equal(normalizeTaskTitle('  ซื้อกาแฟ  '), 'ซื้อกาแฟ');
  assert.equal(normalizeTaskTitle('\tซื้อ  กาแฟ\n'), 'ซื้อ  กาแฟ');
});

test('accepts a title of one or two hundred characters after trimming', () => {
  for (const length of [1, 200]) {
    const title = 'ก'.repeat(length);
    assert.equal(normalizeTaskTitle(`  ${title}  `), title);
  }
  const emojiTitle = '📌'.repeat(200);
  assert.equal(normalizeTaskTitle(emojiTitle), emojiTitle);
});

test('rejects empty, whitespace-only and overlong titles', () => {
  for (const title of ['', '   \t', 'ก'.repeat(201), '📌'.repeat(201)]) {
    assert.throws(() => normalizeTaskTitle(title), TypeError);
  }
});

test('rejects values that cannot be stored as a task title', () => {
  for (const title of [undefined, null, 12, {}, 'a\0b']) {
    assert.throws(() => normalizeTaskTitle(title), TypeError);
  }
});
