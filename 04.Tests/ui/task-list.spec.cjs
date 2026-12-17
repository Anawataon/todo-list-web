const { execFileSync } = require('node:child_process');
const { resolve } = require('node:path');
const { test, expect } = require('@playwright/test');

function queryTestDatabase(sql) {
  return execFileSync('docker', [
    'compose', '-p', process.env.TODOLIST_TEST_PROJECT,
    '-f', resolve(__dirname, '../../05.Deployment/compose.yaml'),
    'exec', '-T', 'db', 'psql', '-U', 'todolist', '-d', 'todolist',
    '-v', 'ON_ERROR_STOP=1', '-At', '-c', sql,
  ], { encoding: 'utf8' }).trim();
}

function rows(page) {
  return page.getByRole('list', { name: 'งานทั้งหมด' }).getByRole('listitem');
}

function deletedRows(page) {
  return page.getByRole('list', { name: 'งานที่ลบแล้ว' }).getByRole('listitem');
}

function openTrash(page) {
  return page.getByText('งานที่ลบแล้ว', { exact: true }).click();
}

async function addTask(page, title) {
  await page.getByRole('textbox', { name: 'ชื่องาน' }).fill(title);
  await page.getByRole('button', { name: 'เพิ่มงาน' }).click();
}

async function fillEdit(row, title) {
  await row.getByRole('button', { name: 'แก้ไข' }).click();
  await row.getByRole('textbox', { name: 'ชื่อใหม่' }).fill(title);
}

test.beforeEach(() => {
  queryTestDatabase('TRUNCATE TABLE tasks RESTART IDENTITY');
});

test('opens an empty list directly', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'รายการงาน' })).toBeVisible();
  await expect(page.getByRole('status')).toHaveText('ยังไม่มีงาน');
});

test('adds a trimmed title at the top with an incomplete status', async ({ page }) => {
  queryTestDatabase("INSERT INTO tasks (title) VALUES ('อ่านหนังสือ')");
  await page.goto('/');
  await addTask(page, '  ซื้อกาแฟ  ');
  await expect(rows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ', 'อ่านหนังสือ']);
  await expect(rows(page).locator('.status')).toHaveText(['ยังไม่เสร็จ', 'ยังไม่เสร็จ']);
  await expect(page.getByRole('textbox', { name: 'ชื่องาน' })).toHaveValue('');
});

for (const length of [1, 200]) {
  test(`accepts a trimmed title of ${length} characters`, async ({ page }) => {
    const title = 'ก'.repeat(length);
    await page.goto('/');
    await addTask(page, `  ${title}  `);
    await expect(rows(page)).toHaveCount(1);
    await expect(rows(page).first().getByText(title, { exact: true })).toBeVisible();
  });
}

for (const { label, title } of [
  { label: 'empty', title: '' },
  { label: 'whitespace-only', title: '   ' },
  { label: '201-character', title: 'ก'.repeat(201) },
]) {
  test(`rejects a ${label} title without adding a row`, async ({ page }) => {
    await page.goto('/');
    await addTask(page, title);
    await expect(page.getByRole('alert')).toHaveText('กรอกชื่องาน 1–200 ตัวอักษร');
    await expect(page.getByRole('status')).toHaveText('ยังไม่มีงาน');
    await page.reload();
    await expect(page.getByRole('status')).toHaveText('ยังไม่มีงาน');
  });
}

test('creates separate tasks with the same title', async ({ page }) => {
  await page.goto('/');
  await addTask(page, 'ซื้อกาแฟ');
  await expect(rows(page)).toHaveCount(1);
  await addTask(page, 'ซื้อกาแฟ');
  await expect(rows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ', 'ซื้อกาแฟ']);
});

test('lists all statuses by creation time, newest first', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, completed, created_at) VALUES
      ('ซื้อกาแฟ', true, '2026-12-02T08:00:00Z'),
      ('อ่านหนังสือ', false, '2026-12-01T08:00:00Z')
  `);
  await page.goto('/');
  await expect(rows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ', 'อ่านหนังสือ']);
  await expect(rows(page).locator('.status')).toHaveText(['เสร็จแล้ว', 'ยังไม่เสร็จ']);
});

test('preserves task names, status, and order after reload', async ({ page }) => {
  queryTestDatabase("INSERT INTO tasks (title, completed) VALUES ('อ่านหนังสือ', true)");
  await page.goto('/');
  await addTask(page, 'ซื้อกาแฟ');
  const titles = ['ซื้อกาแฟ', 'อ่านหนังสือ'];
  const statuses = ['ยังไม่เสร็จ', 'เสร็จแล้ว'];
  await expect(rows(page).locator('.task-title')).toHaveText(titles);
  await expect(rows(page).locator('.status')).toHaveText(statuses);
  await page.reload();
  await expect(rows(page).locator('.task-title')).toHaveText(titles);
  await expect(rows(page).locator('.status')).toHaveText(statuses);
});

test('renames in the same row and preserves status and order after reload', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, completed, created_at) VALUES
      ('อ่านหนังสือ', true, '2026-12-01T08:00:00Z'),
      ('ซื้อกาแฟ', false, '2026-12-02T08:00:00Z')
  `);
  await page.goto('/');
  const edited = rows(page).nth(1);
  await fillEdit(edited, '  ซื้อกาแฟ  ');
  await edited.getByRole('button', { name: 'บันทึก' }).click();
  await expect(edited.getByRole('textbox')).toHaveCount(0);
  await expect(rows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ', 'ซื้อกาแฟ']);
  await expect(rows(page).locator('.status')).toHaveText(['ยังไม่เสร็จ', 'เสร็จแล้ว']);
  await page.reload();
  await expect(rows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ', 'ซื้อกาแฟ']);
  await expect(rows(page).locator('.status')).toHaveText(['ยังไม่เสร็จ', 'เสร็จแล้ว']);
});

test('cancels an inline edit without saving', async ({ page }) => {
  queryTestDatabase("INSERT INTO tasks (title) VALUES ('อ่านหนังสือ')");
  await page.goto('/');
  const row = rows(page).first();
  await fillEdit(row, 'ชื่อใหม่');
  await row.getByRole('button', { name: 'ยกเลิก' }).click();
  await expect(row.getByRole('textbox')).toHaveCount(0);
  await expect(row.locator('.task-title')).toHaveText('อ่านหนังสือ');
  expect(queryTestDatabase('SELECT title FROM tasks')).toBe('อ่านหนังสือ');
});

for (const length of [1, 200]) {
  test(`saves an edited title of ${length} characters`, async ({ page }) => {
    const title = 'ก'.repeat(length);
    queryTestDatabase("INSERT INTO tasks (title) VALUES ('อ่านหนังสือ')");
    await page.goto('/');
    const row = rows(page).first();
    await fillEdit(row, `  ${title}  `);
    await row.getByRole('button', { name: 'บันทึก' }).click();
    await expect(row.locator('.task-title')).toHaveText(title);
  });
}

for (const { label, title } of [
  { label: 'empty', title: '' },
  { label: 'whitespace-only', title: '   ' },
  { label: '201-character', title: 'ก'.repeat(201) },
]) {
  test(`rejects an invalid edit (${label}) and keeps the saved title`, async ({ page }) => {
    queryTestDatabase("INSERT INTO tasks (title) VALUES ('อ่านหนังสือ')");
    await page.goto('/');
    const row = rows(page).first();
    await fillEdit(row, title);
    await row.getByRole('button', { name: 'บันทึก' }).click();
    await expect(row.getByRole('alert')).toHaveText('กรอกชื่องาน 1–200 ตัวอักษร');
    await expect(row.getByRole('textbox')).toBeEditable();
    expect(queryTestDatabase('SELECT title FROM tasks')).toBe('อ่านหนังสือ');
  });
}

test('moves only the selected duplicate to trash and keeps it there after reload', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, completed, created_at) VALUES
      ('ซื้อกาแฟ', true, '2026-12-01T08:00:00Z'),
      ('ซื้อกาแฟ', false, '2026-12-02T08:00:00Z')
  `);
  await page.goto('/');
  await rows(page).nth(1).getByRole('button', { name: 'ลบ', exact: true }).click();
  await expect(rows(page).locator('.status')).toHaveText(['ยังไม่เสร็จ']);
  await openTrash(page);
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ']);
  expect(queryTestDatabase('SELECT id FROM tasks WHERE deleted_at IS NOT NULL')).toBe('1');
  await page.reload();
  await expect(rows(page).locator('.status')).toHaveText(['ยังไม่เสร็จ']);
  await expect(page.locator('details')).toHaveJSProperty('open', false);
  await openTrash(page);
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ']);
});

test('opens trash under the active list and orders it by newest deletion', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, created_at, deleted_at) VALUES
      ('A', '2026-12-01T08:00:00Z', '2026-12-04T08:00:00Z'),
      ('B', '2026-12-02T08:00:00Z', '2026-12-03T08:00:00Z'),
      ('งานที่ยังอยู่', '2026-12-02T08:00:00Z', NULL)
  `);
  await page.goto('/');
  const trash = page.locator('ul[aria-label="งานทั้งหมด"] + details');
  await expect(trash).toBeVisible();
  await expect(trash).toHaveJSProperty('open', false);
  await openTrash(page);
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['A', 'B']);
});

test('shows the active empty state after moving the last task to trash', async ({ page }) => {
  queryTestDatabase("INSERT INTO tasks (title) VALUES ('อ่านหนังสือ')");
  await page.goto('/');
  await rows(page).first().getByRole('button', { name: 'ลบ', exact: true }).click();
  await expect(page.getByRole('status')).toHaveText('ยังไม่มีงาน');
  await openTrash(page);
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['อ่านหนังสือ']);
});

test('hard-deletes only the selected trashed row without a confirmation dialog', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, deleted_at) VALUES
      ('ซื้อกาแฟ', '2026-12-03T08:00:00Z'),
      ('ซื้อกาแฟ', '2026-12-04T08:00:00Z')
  `);
  const dialogs = [];
  page.on('dialog', (dialog) => {
    dialogs.push(dialog.type());
    return dialog.dismiss();
  });
  await page.goto('/');
  await openTrash(page);
  await expect(deletedRows(page)).toHaveCount(2);
  await deletedRows(page).first().getByRole('button', { name: 'ลบถาวร' }).click();
  await expect(deletedRows(page)).toHaveCount(1);
  expect(dialogs).toEqual([]);
  expect(queryTestDatabase('SELECT id FROM tasks')).toBe('1');
  await page.reload();
  await openTrash(page);
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ']);
});

test('enforces task state for rename and both kinds of delete', async ({ page, request }) => {
  queryTestDatabase("INSERT INTO tasks (title) VALUES ('อ่านหนังสือ')");
  await page.goto('/');
  await expect(rows(page).getByRole('button', { name: 'ลบถาวร' })).toHaveCount(0);
  expect((await request.delete('/api/tasks/deleted/1')).status()).toBe(404);
  await expect(rows(page).locator('.task-title')).toHaveText(['อ่านหนังสือ']);
  expect((await request.delete('/api/tasks/1')).status()).toBe(200);
  const deletedAt = queryTestDatabase('SELECT deleted_at FROM tasks WHERE id = 1');
  expect(deletedAt).not.toBe('');
  expect((await request.delete('/api/tasks/1')).status()).toBe(404);
  expect((await request.patch('/api/tasks/1', { data: { title: 'ชื่อใหม่' } })).status()).toBe(404);
  expect(queryTestDatabase('SELECT deleted_at FROM tasks WHERE id = 1')).toBe(deletedAt);
});
