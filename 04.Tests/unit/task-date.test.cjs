const assert = require('node:assert/strict');
const { test } = require('node:test');
const { normalizeTaskDueDate } = require('../../03.Code/backend/dist/task-date.js');

test('accepts an optional date and calendar dates without a time or future restriction', () => {
  assert.equal(normalizeTaskDueDate(null), null);
  for (const value of ['0001-01-01', '2024-02-29', '2000-02-29', '9999-12-31']) {
    assert.equal(normalizeTaskDueDate(value), value);
  }
});

test('rejects invalid calendar dates and non-date values', () => {
  for (const value of [undefined, 2026, {}, '', '0000-01-01', '2026-2-02', '2026-02-29', '2026-04-31',
    '2026-01-01T00:00:00Z', '2026-13-01', '2026-06-00', '2026-01-01\n']) {
    assert.throws(() => normalizeTaskDueDate(value), TypeError);
  }
});
