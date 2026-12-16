const { execFileSync } = require('node:child_process');
const { resolve } = require('node:path');
const { test, expect } = require('@playwright/test');

function queryTestDatabase(sql) {
  execFileSync('docker', [
    'compose', '-p', process.env.TODOLIST_TEST_PROJECT,
    '-f', resolve(__dirname, '../../05.Deployment/compose.yaml'),
    'exec', '-T', 'db', 'psql', '-U', 'todolist', '-d', 'todolist',
    '-v', 'ON_ERROR_STOP=1', '-c', sql,
  ]);
}

function rows(page) {
  return page.getByRole('list', { name: 'งานทั้งหมด' }).getByRole('listitem');
}

async function addTask(page, title) {
  await page.getByRole('textbox', { name: 'ชื่องาน' }).fill(title);
  await page.getByRole('button', { name: 'เพิ่มงาน' }).click();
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
  await expect(rows(page)).toHaveText(['ซื้อกาแฟยังไม่เสร็จ', 'อ่านหนังสือยังไม่เสร็จ']);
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
  await expect(rows(page)).toHaveText(['ซื้อกาแฟยังไม่เสร็จ', 'ซื้อกาแฟยังไม่เสร็จ']);
});

test('lists all statuses by creation time, newest first', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, completed, created_at) VALUES
      ('ซื้อกาแฟ', true, '2026-12-02T08:00:00Z'),
      ('อ่านหนังสือ', false, '2026-12-01T08:00:00Z')
  `);
  await page.goto('/');
  await expect(rows(page)).toHaveText(['ซื้อกาแฟเสร็จแล้ว', 'อ่านหนังสือยังไม่เสร็จ']);
});

test('preserves task names, status, and order after reload', async ({ page }) => {
  queryTestDatabase("INSERT INTO tasks (title, completed) VALUES ('อ่านหนังสือ', true)");
  await page.goto('/');
  await addTask(page, 'ซื้อกาแฟ');
  const expected = ['ซื้อกาแฟยังไม่เสร็จ', 'อ่านหนังสือเสร็จแล้ว'];
  await expect(rows(page)).toHaveText(expected);
  await page.reload();
  await expect(rows(page)).toHaveText(expected);
});
