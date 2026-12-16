const { defineConfig } = require('@playwright/test');

const port = Number(process.env.TODOLIST_PORT);
if (!/^todolist-test-[a-z0-9]+$/.test(process.env.TODOLIST_TEST_PROJECT ?? '') ||
    !Number.isInteger(port) || port < 1024 || port > 65535 || port === 3000) {
  throw new Error('Set TODOLIST_TEST_PROJECT and TODOLIST_PORT for an isolated Compose stack');
}

module.exports = defineConfig({
  testDir: './ui',
  workers: 1,
  use: { baseURL: `http://127.0.0.1:${port}` },
});
