const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { resolve } = require('node:path');
const { test } = require('node:test');

const composeFile = resolve(__dirname, '../../05.Deployment/compose.yaml');
const testPrefix = `todolist-migration-test-${process.pid}-${Date.now()}`;

function compose(project, ...args) {
  return execFileSync('docker', ['compose', '-p', project, '-f', composeFile, ...args], {
    encoding: 'utf8',
    timeout: 180_000,
  }).trim();
}

function sql(project, query) {
  return compose(project, 'exec', '-T', 'db', 'psql', '-U', 'todolist', '-d', 'todolist',
    '-v', 'ON_ERROR_STOP=1', '-At', '-c', query);
}

function migrate(project) {
  return compose(project, 'run', '--rm', '--no-deps', 'flyway', 'migrate');
}

function migrationHistory(project) {
  return sql(project, `SELECT version || ':' || type || ':' || success
    FROM flyway_schema_history ORDER BY installed_rank`);
}

const initialSchema = `CREATE TABLE tasks (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
  completed boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
)`;

test('migrates a fresh database and records each version only once', () => {
  const project = `${testPrefix}-fresh`;
  try {
    compose(project, 'up', '-d', '--wait', 'db');
    migrate(project);
    const expected = '1:SQL:true\n2:SQL:true\n3:SQL:true';
    assert.equal(migrationHistory(project), expected);
    const columns = sql(project, `SELECT column_name || ':' || data_type
      FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'tasks'
      ORDER BY ordinal_position`);
    assert.equal(columns, [
      'id:bigint', 'title:text', 'completed:boolean', 'created_at:timestamp with time zone',
      'deleted_at:timestamp with time zone', 'due_date:date',
    ].join('\n'));
    migrate(project);
    assert.equal(migrationHistory(project), expected);
  } finally {
    compose(project, 'down', '--volumes');
  }
});

test('baselines the PBI#001 schema and adds the later columns without losing original rows', () => {
  const project = `${testPrefix}-early`;
  try {
    compose(project, 'up', '-d', '--wait', 'db');
    sql(project, `${initialSchema}; INSERT INTO tasks (title, completed) VALUES ('งานเดิม', true)`);
    migrate(project);
    assert.equal(sql(project, `SELECT id || ':' || title || ':' || completed
      FROM tasks WHERE deleted_at IS NULL AND due_date IS NULL`), '1:งานเดิม:true');
    assert.equal(migrationHistory(project), '0:BASELINE:true\n1:SQL:true\n2:SQL:true\n3:SQL:true');
  } finally {
    compose(project, 'down', '--volumes');
  }
});

test('baselines the latest pre-Flyway schema while preserving active and deleted tasks', () => {
  const project = `${testPrefix}-legacy`;
  try {
    compose(project, 'up', '-d', '--wait', 'db');
    sql(project, `${initialSchema};
      ALTER TABLE tasks ADD COLUMN deleted_at timestamptz;
      ALTER TABLE tasks ADD COLUMN due_date date;
      INSERT INTO tasks (title, completed, created_at, deleted_at, due_date) VALUES
        ('เก็บงานไว้', true, '2026-12-01T01:00:00Z', NULL, '2026-12-31'),
        ('งานที่ลบแล้ว', false, '2026-12-01T02:00:00Z', '2026-12-05T01:00:00Z', NULL)`);
    const snapshot = () => sql(project, 'SELECT row_to_json(tasks) FROM tasks ORDER BY id');
    const original = snapshot();
    migrate(project);
    assert.equal(snapshot(), original);
    const history = '0:BASELINE:true\n1:SQL:true\n2:SQL:true\n3:SQL:true';
    assert.equal(migrationHistory(project), history);
    migrate(project);
    assert.equal(snapshot(), original);
    assert.equal(migrationHistory(project), history);
    assert.equal(sql(project, "INSERT INTO tasks (title) VALUES ('งานใหม่') RETURNING id").split('\n')[0], '3');
  } finally {
    compose(project, 'down', '--volumes');
  }
});
