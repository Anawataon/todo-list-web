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
  return page.getByRole('table', { name: 'งานทั้งหมด' }).locator('tbody tr');
}

function deletedRows(page) {
  return page.getByRole('list', { name: 'งานที่ลบแล้ว' }).getByRole('listitem');
}

function openTrash(page) {
  return page.getByText('งานที่ลบแล้ว', { exact: true }).click();
}

function dueFilter(page) {
  return page.getByRole('combobox', { name: 'กรองตามวันครบกำหนด' });
}

function sortIcon(page, column) {
  return page.getByRole('button', { name: `เรียง${column}`, exact: true });
}

function sortHeader(page, column) {
  return page.getByRole('columnheader').filter({ has: sortIcon(page, column) });
}

function expectStatuses(page, expected) {
  const selects = rows(page).getByRole('combobox');
  return expect.poll(() => selects.evaluateAll((elements) =>
    elements.map((select) => select.selectedOptions[0].textContent))).toEqual(expected);
}

async function addTask(page, title) {
  await page.getByRole('textbox', { name: 'ชื่องาน' }).fill(title);
  await page.getByRole('button', { name: 'เพิ่มงาน' }).click();
}

async function fillEdit(row, title) {
  await row.getByRole('button', { name: 'แก้ไข' }).click();
  await row.getByRole('textbox', { name: 'ชื่องานใหม่' }).fill(title);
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
  await expectStatuses(page, ['ยังไม่เสร็จ', 'ยังไม่เสร็จ']);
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
  await expectStatuses(page, ['เสร็จแล้ว', 'ยังไม่เสร็จ']);
});

test('preserves task names, status, and order after reload', async ({ page }) => {
  queryTestDatabase("INSERT INTO tasks (title, completed) VALUES ('อ่านหนังสือ', true)");
  await page.goto('/');
  await addTask(page, 'ซื้อกาแฟ');
  const titles = ['ซื้อกาแฟ', 'อ่านหนังสือ'];
  const statuses = ['ยังไม่เสร็จ', 'เสร็จแล้ว'];
  await expect(rows(page).locator('.task-title')).toHaveText(titles);
  await expectStatuses(page, statuses);
  await page.reload();
  await expect(rows(page).locator('.task-title')).toHaveText(titles);
  await expectStatuses(page, statuses);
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
  await expectStatuses(page, ['ยังไม่เสร็จ', 'เสร็จแล้ว']);
  await page.reload();
  await expect(rows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ', 'ซื้อกาแฟ']);
  await expectStatuses(page, ['ยังไม่เสร็จ', 'เสร็จแล้ว']);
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
    await expect(row.getByRole('textbox', { name: 'ชื่องานใหม่' })).toBeEditable();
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
  await expectStatuses(page, ['ยังไม่เสร็จ']);
  await openTrash(page);
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['ซื้อกาแฟ']);
  expect(queryTestDatabase('SELECT id FROM tasks WHERE deleted_at IS NOT NULL')).toBe('1');
  await page.reload();
  await expectStatuses(page, ['ยังไม่เสร็จ']);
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
  const trash = page.locator('section[aria-label="รายการหลัก"] + details');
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

test('changes only the selected duplicate with a status dropdown', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, due_date, created_at) VALUES
      ('ซื้อกาแฟ', '2026-12-01', '2026-12-01T08:00:00Z'),
      ('ซื้อกาแฟ', '2026-12-02', '2026-12-02T08:00:00Z')
  `);
  await page.goto('/');
  const status = rows(page).nth(1).getByRole('combobox', { name: 'สถานะ ซื้อกาแฟ' });
  await expect(status.locator('option')).toHaveText(['ยังไม่เสร็จ', 'เสร็จแล้ว']);
  await status.selectOption({ label: 'เสร็จแล้ว' });
  await expectStatuses(page, ['ยังไม่เสร็จ', 'เสร็จแล้ว']);
  await expect(rows(page).locator('.due-date')).toHaveText(['2026-12-02', '2026-12-01']);
  await page.reload();
  await expect(status).toHaveValue('done');
  await status.selectOption({ label: 'ยังไม่เสร็จ' });
  await expectStatuses(page, ['ยังไม่เสร็จ', 'ยังไม่เสร็จ']);
  expect(queryTestDatabase('SELECT count(*) FROM tasks WHERE completed')).toBe('0');
});

test('sorts Thai and English names both ways and breaks ties by creation time', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, due_date, created_at) VALUES
      ('กวาดบ้าน', '2026-12-01', '2026-12-01T08:00:00Z'),
      ('ขอเอกสาร', '2026-12-02', '2026-12-02T08:00:00Z'),
      ('Zebra', '2026-12-03', '2026-12-03T08:00:00Z'),
      ('Apple', '2026-12-04', '2026-12-04T08:00:00Z'),
      ('Apple', '2026-12-05', '2026-12-05T08:00:00Z')
  `);
  await page.goto('/');
  const sort = sortIcon(page, 'ชื่องาน');
  const header = sortHeader(page, 'ชื่องาน');
  await expect(page.getByRole('columnheader')).toHaveCount(4);
  await expect(page.locator('.sort-button')).toHaveCount(2);
  const neutralIcon = await sort.locator('img').getAttribute('src');
  await sort.click();
  await expect(header).toHaveAttribute('aria-sort', 'ascending');
  const upIcon = await sort.locator('img').getAttribute('src');
  expect(upIcon).not.toBe(neutralIcon);
  await expect(rows(page).locator('.task-title')).toHaveText(['กวาดบ้าน', 'ขอเอกสาร', 'Apple', 'Apple', 'Zebra']);
  await expect(rows(page).locator('.due-date')).toHaveText(['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-04', '2026-12-03']);
  await sort.click();
  await expect(header).toHaveAttribute('aria-sort', 'descending');
  const downIcon = await sort.locator('img').getAttribute('src');
  expect(downIcon).not.toBe(upIcon);
  expect(downIcon).not.toBe(neutralIcon);
  await expect(rows(page).locator('.task-title')).toHaveText(['Zebra', 'Apple', 'Apple', 'ขอเอกสาร', 'กวาดบ้าน']);
  await expect(rows(page).locator('.due-date')).toHaveText(['2026-12-03', '2026-12-05', '2026-12-04', '2026-12-02', '2026-12-01']);
  await sort.click();
  await expect(header).not.toHaveAttribute('aria-sort');
  await expect(sort.locator('img')).toHaveAttribute('src', neutralIcon);
});

test('sorts by due date with undated tasks last and clears the previous sort', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, due_date, created_at) VALUES
      ('งานกำหนดไกล', '2026-12-26', '2026-12-01T08:00:00Z'),
      ('งานเสมอเดิม', '2026-12-19', '2026-12-02T08:00:00Z'),
      ('งานเสมอใหม่', '2026-12-19', '2026-12-03T08:00:00Z'),
      ('งานไม่มีวัน', NULL, '2026-12-04T08:00:00Z'),
      ('งานกำหนดใกล้', '2026-12-18', '2026-12-05T08:00:00Z')
  `);
  await page.goto('/');
  const name = sortIcon(page, 'ชื่องาน');
  const date = sortIcon(page, 'วันครบกำหนด');
  const dateHeader = sortHeader(page, 'วันครบกำหนด');
  await name.click();
  await date.click();
  await expect(sortHeader(page, 'ชื่องาน')).not.toHaveAttribute('aria-sort');
  await expect(dateHeader).toHaveAttribute('aria-sort', 'ascending');
  await expect(rows(page).locator('.task-title')).toHaveText(['งานกำหนดใกล้', 'งานเสมอใหม่', 'งานเสมอเดิม', 'งานกำหนดไกล', 'งานไม่มีวัน']);
  await expect(rows(page).last().locator('.due-date')).toHaveText('—');
  await date.click();
  await expect(dateHeader).toHaveAttribute('aria-sort', 'descending');
  await expect(rows(page).locator('.task-title')).toHaveText(['งานกำหนดไกล', 'งานเสมอใหม่', 'งานเสมอเดิม', 'งานกำหนดใกล้', 'งานไม่มีวัน']);
  await date.click();
  await expect(page.locator('th[aria-sort]')).toHaveCount(0);
  await expect(rows(page).locator('.task-title')).toHaveText(['งานกำหนดใกล้', 'งานไม่มีวัน', 'งานเสมอใหม่', 'งานเสมอเดิม', 'งานกำหนดไกล']);
});

test('creates a past due date, edits it, and clears it explicitly', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('วันครบกำหนด', { exact: true }).fill('2024-02-29');
  await addTask(page, 'ยื่นเอกสาร');
  const row = rows(page).first();
  await expect(row.locator('.due-date')).toHaveText('2024-02-29');
  await page.reload();
  await expect(row.locator('.due-date')).toHaveText('2024-02-29');
  await row.getByRole('button', { name: 'แก้ไข' }).click();
  await row.getByLabel('วันครบกำหนด', { exact: true }).fill('2025-01-02');
  await row.getByRole('button', { name: 'บันทึก' }).click();
  await expect(row.locator('.due-date')).toHaveText('2025-01-02');
  await row.getByRole('button', { name: 'แก้ไข' }).click();
  await row.getByRole('button', { name: 'ล้างวันที่' }).click();
  await row.getByRole('button', { name: 'บันทึก' }).click();
  await expect(row.locator('.due-date')).toHaveText('—');
  await page.reload();
  await expect(row.locator('.due-date')).toHaveText('—');
});

test('filters completed rows and keeps sorting while switching views, then resets on reload', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, completed, created_at, deleted_at) VALUES
      ('Zebra', true, '2026-12-01T08:00:00Z', NULL),
      ('Apple', true, '2026-12-02T08:00:00Z', NULL),
      ('Banana', false, '2026-12-03T08:00:00Z', NULL),
      ('Deleted', true, '2026-12-04T08:00:00Z', '2026-12-05T08:00:00Z')
  `);
  await page.goto('/');
  const sort = sortIcon(page, 'ชื่องาน');
  const views = page.getByRole('group', { name: 'มุมมองรายการงาน' });
  const all = views.getByRole('button', { name: 'ทั้งหมด' });
  await sort.click();
  await sort.click();
  await views.getByRole('button', { name: 'เสร็จแล้ว' }).click();
  await expect(rows(page).locator('.task-title')).toHaveText(['Zebra', 'Apple']);
  await expect(sortHeader(page, 'ชื่องาน')).toHaveAttribute('aria-sort', 'descending');
  await rows(page).first().getByRole('combobox').selectOption({ label: 'ยังไม่เสร็จ' });
  await expect(rows(page).locator('.task-title')).toHaveText(['Apple']);
  await all.click();
  await expect(rows(page).locator('.task-title')).toHaveText(['Zebra', 'Banana', 'Apple']);
  await page.reload();
  await expect(all).toHaveAttribute('aria-pressed', 'true');
  await expect(sortHeader(page, 'ชื่องาน')).not.toHaveAttribute('aria-sort');
  await expect(rows(page).locator('.task-title')).toHaveText(['Banana', 'Apple', 'Zebra']);
});

test('keeps trash ordered by deletion while changing view and sort', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, completed, due_date, deleted_at) VALUES
      ('Apple', false, '2026-12-30', '2026-12-03T08:00:00Z'),
      ('Zebra', true, '2026-12-01', '2026-12-04T08:00:00Z'),
      ('งานหลัก', true, NULL, NULL)
  `);
  await page.goto('/');
  await sortIcon(page, 'ชื่องาน').click();
  await page.getByRole('group', { name: 'มุมมองรายการงาน' }).getByRole('button', { name: 'เสร็จแล้ว' }).click();
  await expect(page.locator('details')).toHaveJSProperty('open', false);
  await openTrash(page);
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['Zebra', 'Apple']);
  await deletedRows(page).first().getByRole('button', { name: 'ลบถาวร' }).click();
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['Apple']);
  await page.reload();
  await openTrash(page);
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['Apple']);
});

test('preserves omitted dates on rename and rejects completion of a deleted task', async ({ request }) => {
  queryTestDatabase(`INSERT INTO tasks (title, due_date) VALUES ('อ่านหนังสือ', '2024-02-29')`);
  const rename = await request.patch('/api/tasks/1', { data: { title: 'ชื่อใหม่' } });
  expect(rename.status()).toBe(200);
  expect(await rename.json()).toMatchObject({ title: 'ชื่อใหม่', dueDate: '2024-02-29' });
  for (let repeat = 0; repeat < 2; repeat += 1) {
    const completed = await request.patch('/api/tasks/1/completion', { data: { completed: true } });
    expect(await completed.json()).toMatchObject({ completed: true });
  }
  expect((await request.delete('/api/tasks/1')).status()).toBe(200);
  expect((await request.patch('/api/tasks/1/completion', { data: { completed: false } })).status()).toBe(404);
  expect(queryTestDatabase('SELECT completed FROM tasks WHERE id = 1')).toBe('t');
});

test('filters dates by presence, including both past and future dates', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, due_date) VALUES
      ('งานที่ผ่านมา', '2010-02-28'),
      ('งานในอนาคต', '2099-12-31'),
      ('งานไม่มีวัน', NULL)
  `);
  await page.goto('/');
  const filter = dueFilter(page);
  await expect(filter.locator('option')).toHaveText(['ทุกงาน', 'มีวันครบกำหนด', 'ไม่มีวันครบกำหนด']);
  await expect(filter).toHaveValue('all');
  await expect(rows(page).locator('.task-title')).toHaveText(['งานไม่มีวัน', 'งานในอนาคต', 'งานที่ผ่านมา']);
  await filter.selectOption({ label: 'มีวันครบกำหนด' });
  await expect(rows(page).locator('.task-title')).toHaveText(['งานในอนาคต', 'งานที่ผ่านมา']);
  await filter.selectOption({ label: 'ไม่มีวันครบกำหนด' });
  await expect(rows(page).locator('.task-title')).toHaveText(['งานไม่มีวัน']);
  await filter.selectOption({ label: 'ทุกงาน' });
  await expect(rows(page)).toHaveCount(3);
});

test('combines date and completion filters with sorting and resets on reload', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, completed, due_date) VALUES
      ('A', true, '2010-02-28'),
      ('Z', true, '2099-12-31'),
      ('B', false, '2026-12-31'),
      ('C', true, NULL),
      ('X', false, NULL)
  `);
  await page.goto('/');
  const filter = dueFilter(page);
  const view = page.getByRole('group', { name: 'มุมมองรายการงาน' });
  await filter.selectOption('dated');
  await view.getByRole('button', { name: 'เสร็จแล้ว' }).click();
  await sortIcon(page, 'ชื่องาน').click();
  await expect(rows(page).locator('.task-title')).toHaveText(['A', 'Z']);
  await expect(filter).toHaveValue('dated');
  await filter.selectOption('undated');
  await expect(rows(page).locator('.task-title')).toHaveText(['C']);
  await view.getByRole('button', { name: 'ทั้งหมด' }).click();
  await expect(rows(page).locator('.task-title')).toHaveText(['C', 'X']);
  await expect(sortHeader(page, 'ชื่องาน')).toHaveAttribute('aria-sort', 'ascending');
  await page.reload();
  await expect(filter).toHaveValue('all');
  await expect(view.getByRole('button', { name: 'ทั้งหมด' })).toHaveAttribute('aria-pressed', 'true');
  await expect(sortHeader(page, 'ชื่องาน')).not.toHaveAttribute('aria-sort');
  await expect(rows(page).locator('.task-title')).toHaveText(['X', 'C', 'B', 'Z', 'A']);
});

test('shows an empty filtered result while leaving trash independent', async ({ page }) => {
  queryTestDatabase(`
    INSERT INTO tasks (title, completed, due_date, deleted_at) VALUES
      ('งานหลัก', false, '2026-12-31', NULL),
      ('งานลบที่มีวัน', true, '2026-12-30', '2026-12-02T08:00:00Z'),
      ('งานลบที่ไม่มีวัน', false, NULL, '2026-12-04T08:00:00Z')
  `);
  await page.goto('/');
  await dueFilter(page).selectOption('undated');
  await expect(rows(page)).toHaveCount(0);
  await expect(page.getByRole('status')).toHaveText('ไม่พบงานที่ตรงกับตัวกรอง');
  await expect(page.locator('details')).toHaveJSProperty('open', false);
  await openTrash(page);
  await expect(deletedRows(page).locator('.task-title')).toHaveText(['งานลบที่ไม่มีวัน', 'งานลบที่มีวัน']);
});

test('reports a successful addition even when the new task is outside the filter', async ({ page }) => {
  await page.goto('/');
  const filter = dueFilter(page);
  await filter.selectOption('dated');
  await addTask(page, 'งานใหม่ไม่มีวันที่');
  await expect(page.locator('.alert-success')).toHaveText('เพิ่มงานสำเร็จ');
  await expect(filter).toHaveValue('dated');
  await expect(rows(page)).toHaveCount(0);
  await filter.selectOption('undated');
  await expect(rows(page).locator('.task-title')).toHaveText(['งานใหม่ไม่มีวันที่']);
});

test('moves an edited task out of the current filter and reports that the edit was saved', async ({ page }) => {
  queryTestDatabase("INSERT INTO tasks (title, due_date) VALUES ('ยื่นเอกสาร', '2026-12-31')");
  await page.goto('/');
  const filter = dueFilter(page);
  await filter.selectOption('dated');
  const row = rows(page).first();
  await row.getByRole('button', { name: 'แก้ไข' }).click();
  await row.getByRole('button', { name: 'ล้างวันที่' }).click();
  await row.getByRole('button', { name: 'บันทึก' }).click();
  await expect(page.locator('.alert-success')).toHaveText('บันทึกการแก้ไขสำเร็จ');
  await expect(rows(page)).toHaveCount(0);
  await expect(filter).toHaveValue('dated');
  await filter.selectOption('undated');
  await expect(rows(page).locator('.task-title')).toHaveText(['ยื่นเอกสาร']);
  await expect(rows(page).locator('.due-date')).toHaveText(['—']);
});

test('uses Bootstrap controls and confines narrow-screen horizontal scrolling to the table', async ({ page }) => {
  queryTestDatabase("INSERT INTO tasks (title, due_date) VALUES ('ยื่นเอกสาร', '2026-12-31')");
  await page.setViewportSize({ width: 375, height: 820 });
  await page.goto('/');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(245, 242, 234)');
  await expect(page.getByRole('textbox', { name: 'ชื่องาน' })).toHaveClass(/\bform-control\b/);
  await expect(page.getByRole('button', { name: 'เพิ่มงาน' })).toHaveCSS('background-color', 'rgb(52, 86, 61)');
  await expect(dueFilter(page)).toHaveClass(/\bform-select\b/);
  await expect(rows(page).getByRole('combobox')).toHaveClass(/\bform-select\b/);
  await expect(sortIcon(page, 'ชื่องาน').locator('img')).toBeVisible();
  const table = page.getByRole('region', { name: 'ตารางรายการงาน' });
  await expect(table).toHaveClass(/\btable-responsive\b/);
  await expect(table).toHaveCSS('overflow-x', 'auto');
  expect(await table.evaluate((element) => {
    element.scrollLeft = element.scrollWidth;
    return element.scrollLeft;
  })).toBeGreaterThan(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(375);
  await expect(page.locator('details summary')).toHaveClass(/\baccordion-button\b/);
  await openTrash(page);
  await expect(page.getByText('ยังไม่มีงานที่ลบ')).toBeVisible();
});

test('dismisses edit feedback automatically and keeps the saved task', async ({ page }) => {
  queryTestDatabase("INSERT INTO tasks (title) VALUES ('ชื่อเดิม')");
  await page.goto('/');
  const row = rows(page).first();
  await fillEdit(row, 'ชื่อที่บันทึกแล้ว');
  await row.getByRole('button', { name: 'บันทึก' }).click();
  const feedback = page.getByText('บันทึกการแก้ไขสำเร็จ', { exact: true });
  await expect(feedback).toBeVisible();
  await expect(row.locator('.task-title')).toHaveText('ชื่อที่บันทึกแล้ว');
  await expect(feedback).toBeHidden({ timeout: 4500 });
  await expect(row.locator('.task-title')).toHaveText('ชื่อที่บันทึกแล้ว');
});

for (const width of [1100, 375]) {
  test(`lays out the edit form accessibly at ${width}px`, async ({ page }) => {
    queryTestDatabase("INSERT INTO tasks (title, due_date) VALUES ('เตรียมเอกสาร', '2026-12-21')");
    await page.setViewportSize({ width, height: 800 });
    await page.goto('/');
    const row = rows(page).first();
    await row.getByRole('button', { name: 'แก้ไข' }).click();
    const form = row.getByRole('form', { name: 'แก้ไขงาน' });
    const title = form.getByLabel('ชื่องานใหม่');
    const date = form.getByLabel('วันครบกำหนด');
    const save = form.getByRole('button', { name: 'บันทึก' });
    await expect(title).toHaveValue('เตรียมเอกสาร');
    await expect(date).toHaveValue('2026-12-21');
    const [titleBox, dateBox, saveBox] = await Promise.all([title.boundingBox(), date.boundingBox(), save.boundingBox()]);
    const formBox = await form.boundingBox();
    const tableBox = await page.getByRole('region', { name: 'ตารางรายการงาน' }).boundingBox();
    expect(formBox.x).toBeGreaterThanOrEqual(tableBox.x);
    expect(formBox.x + formBox.width).toBeLessThanOrEqual(tableBox.x + tableBox.width);
    if (width > 768) {
      expect(Math.abs(titleBox.y - dateBox.y)).toBeLessThanOrEqual(1);
      expect(dateBox.x).toBeGreaterThanOrEqual(titleBox.x + titleBox.width);
    } else {
      expect(Math.abs(titleBox.x - dateBox.x)).toBeLessThanOrEqual(1);
      expect(dateBox.y).toBeGreaterThanOrEqual(titleBox.y + titleBox.height);
    }
    expect(saveBox.y).toBeGreaterThan(dateBox.y + dateBox.height);
    expect(saveBox.x + saveBox.width).toBeLessThanOrEqual(width);
    await form.getByRole('button', { name: 'ยกเลิก' }).click();
    await expect(row.locator('.task-title')).toHaveText('เตรียมเอกสาร');
  });
}
