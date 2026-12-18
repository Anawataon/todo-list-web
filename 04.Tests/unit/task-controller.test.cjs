const assert = require('node:assert/strict');
const { test, mock } = require('node:test');
const { TaskController } = require('../../03.Code/backend/dist/tasks.js');

const task = { id: '42', title: 'ซื้อกาแฟ', completed: true };
const statusIs = (status) => (error) => error.getStatus() === status;

function setup() {
  const store = {
    list: mock.fn(async () => [task]),
    listDeleted: mock.fn(async () => [task]),
    create: mock.fn(async () => task),
    updateDetails: mock.fn(async () => task),
    setCompletion: mock.fn(async () => task),
    softDelete: mock.fn(async () => task),
    hardDelete: mock.fn(async () => task),
  };
  return { controller: new TaskController(store), store };
}

test('keeps the active list and creation contract while exposing the deleted list', async () => {
  const { controller, store } = setup();
  assert.deepEqual(await controller.list(), [task]);
  assert.deepEqual(await controller.listDeleted(), [task]);
  assert.deepEqual(await controller.create({ title: '  ซื้อกาแฟ  ' }), task);
  assert.equal(store.list.mock.callCount(), 1);
  assert.equal(store.listDeleted.mock.callCount(), 1);
  assert.deepEqual(store.create.mock.calls[0].arguments, ['ซื้อกาแฟ', null]);
  await assert.rejects(async () => controller.create(undefined), statusIs(400));
});

test('renames the selected active task with a normalized title', async () => {
  const { controller, store } = setup();
  const id = '9223372036854775807';
  assert.deepEqual(await controller.updateDetails(id, { title: '  ซื้อกาแฟ  ' }), task);
  assert.deepEqual(store.updateDetails.mock.calls[0].arguments, [id, 'ซื้อกาแฟ', undefined]);
});

test('rejects an invalid replacement title before reaching the store', async () => {
  const { controller, store } = setup();
  for (const body of [undefined, { title: '  ' }, { title: 'ก'.repeat(201) }]) {
    await assert.rejects(async () => controller.updateDetails('42', body), statusIs(400));
  }
  assert.equal(store.updateDetails.mock.callCount(), 0);
});

test('uses different operations for moving a task to trash and permanently deleting it', async () => {
  const { controller, store } = setup();
  assert.deepEqual(await controller.softDelete('42'), task);
  assert.equal(await controller.hardDelete('42'), undefined);
  assert.deepEqual(store.softDelete.mock.calls[0].arguments, ['42']);
  assert.deepEqual(store.hardDelete.mock.calls[0].arguments, ['42']);
});

test('rejects missing or ineligible tasks for each mutation', async () => {
  const controller = new TaskController({
    updateDetails: async () => undefined,
    setCompletion: async () => undefined,
    softDelete: async () => undefined,
    hardDelete: async () => undefined,
  });
  await assert.rejects(async () => controller.updateDetails('42', { title: 'ชื่อใหม่' }), statusIs(404));
  await assert.rejects(async () => controller.setCompletion('42', { completed: false }), statusIs(404));
  await assert.rejects(async () => controller.softDelete('42'), statusIs(404));
  await assert.rejects(async () => controller.hardDelete('42'), statusIs(404));
});

test('rejects invalid and out-of-range task IDs without calling the store', async () => {
  const { controller, store } = setup();
  for (const id of ['0', '01', '-1', 'xyz', '1\n', '9223372036854775808', '1'.repeat(20)]) {
    await assert.rejects(async () => controller.updateDetails(id, { title: 'ชื่อใหม่' }), statusIs(400));
    await assert.rejects(async () => controller.setCompletion(id, { completed: true }), statusIs(400));
    await assert.rejects(async () => controller.softDelete(id), statusIs(400));
    await assert.rejects(async () => controller.hardDelete(id), statusIs(400));
  }
  assert.equal(store.updateDetails.mock.callCount(), 0);
  assert.equal(store.setCompletion.mock.callCount(), 0);
  assert.equal(store.softDelete.mock.callCount(), 0);
  assert.equal(store.hardDelete.mock.callCount(), 0);
});

test('sets, clears, and validates an optional due date', async () => {
  const { controller, store } = setup();
  await controller.create({ title: 'ซื้อกาแฟ', dueDate: '2024-02-29' });
  await controller.updateDetails('42', { title: 'ซื้อกาแฟ', dueDate: null });
  assert.deepEqual(store.create.mock.calls[0].arguments, ['ซื้อกาแฟ', '2024-02-29']);
  assert.deepEqual(store.updateDetails.mock.calls[0].arguments, ['42', 'ซื้อกาแฟ', null]);
  await assert.rejects(async () => controller.create({ title: 'ซื้อกาแฟ', dueDate: '2026-02-30' }), statusIs(400));
  await assert.rejects(async () => controller.updateDetails('42', { title: 'ซื้อกาแฟ', dueDate: 20261217 }), statusIs(400));
  assert.equal(store.create.mock.callCount(), 1);
  assert.equal(store.updateDetails.mock.callCount(), 1);
});

test('sets either explicit completion state and rejects ambiguous input', async () => {
  const { controller, store } = setup();
  assert.deepEqual(await controller.setCompletion('42', { completed: true }), task);
  assert.deepEqual(await controller.setCompletion('42', { completed: false }), task);
  assert.deepEqual(store.setCompletion.mock.calls.map((call) => call.arguments), [['42', true], ['42', false]]);
  for (const body of [undefined, {}, { completed: 'false' }, { completed: null }]) {
    await assert.rejects(async () => controller.setCompletion('42', body), statusIs(400));
  }
  assert.equal(store.setCompletion.mock.callCount(), 2);
});
