const assert = require('node:assert/strict');
const { test, mock } = require('node:test');
const { TaskController } = require('../../03.Code/dist/tasks.js');

const task = { id: '42', title: 'ซื้อกาแฟ', completed: true };
const statusIs = (status) => (error) => error.getStatus() === status;

function setup() {
  const store = {
    list: mock.fn(async () => [task]),
    listDeleted: mock.fn(async () => [task]),
    create: mock.fn(async () => task),
    rename: mock.fn(async () => task),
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
  assert.deepEqual(store.create.mock.calls[0].arguments, ['ซื้อกาแฟ']);
  await assert.rejects(async () => controller.create(undefined), statusIs(400));
});

test('renames the selected active task with a normalized title', async () => {
  const { controller, store } = setup();
  const id = '9223372036854775807';
  assert.deepEqual(await controller.rename(id, { title: '  ซื้อกาแฟ  ' }), task);
  assert.deepEqual(store.rename.mock.calls[0].arguments, [id, 'ซื้อกาแฟ']);
});

test('rejects an invalid replacement title before reaching the store', async () => {
  const { controller, store } = setup();
  for (const body of [undefined, { title: '  ' }, { title: 'ก'.repeat(201) }]) {
    await assert.rejects(async () => controller.rename('42', body), statusIs(400));
  }
  assert.equal(store.rename.mock.callCount(), 0);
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
    rename: async () => undefined,
    softDelete: async () => undefined,
    hardDelete: async () => undefined,
  });
  await assert.rejects(async () => controller.rename('42', { title: 'ชื่อใหม่' }), statusIs(404));
  await assert.rejects(async () => controller.softDelete('42'), statusIs(404));
  await assert.rejects(async () => controller.hardDelete('42'), statusIs(404));
});

test('rejects invalid and out-of-range task IDs without calling the store', async () => {
  const { controller, store } = setup();
  for (const id of ['0', '01', '-1', 'xyz', '1\n', '9223372036854775808', '1'.repeat(20)]) {
    await assert.rejects(async () => controller.rename(id, { title: 'ชื่อใหม่' }), statusIs(400));
    await assert.rejects(async () => controller.softDelete(id), statusIs(400));
    await assert.rejects(async () => controller.hardDelete(id), statusIs(400));
  }
  assert.equal(store.rename.mock.callCount(), 0);
  assert.equal(store.softDelete.mock.callCount(), 0);
  assert.equal(store.hardDelete.mock.callCount(), 0);
});
