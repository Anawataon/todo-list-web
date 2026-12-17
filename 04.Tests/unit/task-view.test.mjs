import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nextSort, visibleTasks } from '../../03.Code/ui/task-view.mjs';

const tasks = [
  { id: '6', title: 'ขอเอกสาร', dueDate: null, completed: true },
  { id: '5', title: 'ส่งงาน', dueDate: '2026-12-20', completed: false },
  { id: '4', title: 'ส่งงาน', dueDate: '2026-12-20', completed: true },
  { id: '3', title: 'Zebra', dueDate: '2026-12-24', completed: true },
  { id: '2', title: 'Apple', dueDate: '2026-12-10', completed: false },
  { id: '1', title: 'กวาดบ้าน', dueDate: null, completed: false },
];

function ids(items) {
  return items.map((item) => item.id);
}

test('starts newest-first and filters completed tasks without changing their order', () => {
  assert.deepEqual(ids(visibleTasks(tasks, false, null)), ['6', '5', '4', '3', '2', '1']);
  assert.deepEqual(ids(visibleTasks(tasks, true, null)), ['6', '4', '3']);
});

test('cycles a column through ascending, descending, and newest-first', () => {
  const name = nextSort(null, 'title');
  assert.deepEqual(name, { column: 'title', direction: 'ascending' });
  const descending = nextSort(name, 'title');
  assert.deepEqual(descending, { column: 'title', direction: 'descending' });
  assert.equal(nextSort(descending, 'title'), null);
  const due = nextSort(descending, 'dueDate');
  assert.deepEqual(due, { column: 'dueDate', direction: 'ascending' });
  assert.deepEqual(nextSort(due, 'title'), { column: 'title', direction: 'ascending' });
});

test('sorts Thai and English names in both directions with stable ties', () => {
  const ascending = nextSort(null, 'title');
  assert.deepEqual(ids(visibleTasks(tasks, false, ascending)),
    ['1', '6', '5', '4', '2', '3']);
  const descending = nextSort(ascending, 'title');
  assert.deepEqual(ids(visibleTasks(tasks, false, descending)), ['3', '2', '5', '4', '6', '1']);
  assert.deepEqual(ids(visibleTasks(tasks, true, descending)), ['3', '4', '6']);
  assert.deepEqual(ids(tasks), ['6', '5', '4', '3', '2', '1']);
});

test('keeps undated tasks last and uses newest-created order for equal dates', () => {
  const ascending = nextSort(null, 'dueDate');
  assert.deepEqual(ids(visibleTasks(tasks, false, ascending)),
    ['2', '5', '4', '3', '6', '1']);
  assert.deepEqual(ids(visibleTasks(tasks, false, nextSort(ascending, 'dueDate'))),
    ['3', '5', '4', '2', '6', '1']);
  assert.deepEqual(ids(visibleTasks([tasks[1], tasks[0], tasks[5]], false, ascending)),
    ['5', '6', '1']);
});
