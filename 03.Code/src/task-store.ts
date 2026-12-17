import { Injectable, OnApplicationShutdown, OnModuleInit } from '@nestjs/common';
import { Pool } from 'pg';

interface Task {
  id: string;
  title: string;
  completed: boolean;
}

@Injectable()
export class TaskStore implements OnModuleInit, OnApplicationShutdown {
  private readonly pool: Pool;

  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is required');
    }
    this.pool = new Pool({ connectionString, connectionTimeoutMillis: 5_000 });
  }

  async onModuleInit() {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS tasks (
        id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
        title text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 200),
        completed boolean NOT NULL DEFAULT false,
        created_at timestamptz NOT NULL DEFAULT clock_timestamp()
      );
      ALTER TABLE tasks ADD COLUMN IF NOT EXISTS deleted_at timestamptz;
    `);
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }

  async list(): Promise<Task[]> {
    const { rows } = await this.pool.query<Task>(`
      SELECT id, title, completed
      FROM tasks
      WHERE deleted_at IS NULL
      ORDER BY created_at DESC, id DESC
    `);
    return rows;
  }

  async listDeleted(): Promise<Task[]> {
    const { rows } = await this.pool.query<Task>(`
      SELECT id, title, completed
      FROM tasks
      WHERE deleted_at IS NOT NULL
      ORDER BY deleted_at DESC, id DESC
    `);
    return rows;
  }

  async create(title: string): Promise<Task> {
    const { rows } = await this.pool.query<Task>(
      'INSERT INTO tasks (title) VALUES ($1) RETURNING id, title, completed',
      [title],
    );
    return rows[0];
  }

  async rename(id: string, title: string): Promise<Task | undefined> {
    const { rows } = await this.pool.query<Task>(`
      UPDATE tasks SET title = $2
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING id, title, completed
    `, [id, title]);
    return rows[0];
  }

  async softDelete(id: string): Promise<Task | undefined> {
    const { rows } = await this.pool.query<Task>(`
      UPDATE tasks SET deleted_at = clock_timestamp()
      WHERE id = $1 AND deleted_at IS NULL
      RETURNING id, title, completed
    `, [id]);
    return rows[0];
  }

  async hardDelete(id: string): Promise<{ id: string } | undefined> {
    const { rows } = await this.pool.query<{ id: string }>(`
      DELETE FROM tasks WHERE id = $1 AND deleted_at IS NOT NULL RETURNING id
    `, [id]);
    return rows[0];
  }
}
