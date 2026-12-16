import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Header,
  Injectable,
  OnApplicationShutdown,
  OnModuleInit,
  Post,
} from '@nestjs/common';
import { Pool } from 'pg';
import { normalizeTaskTitle } from './task-title';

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
      )
    `);
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }

  async list(): Promise<Task[]> {
    const { rows } = await this.pool.query<Task>(`
      SELECT id, title, completed
      FROM tasks
      ORDER BY created_at DESC, id DESC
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
}

@Controller('api/tasks')
export class TaskController {
  constructor(private readonly store: TaskStore) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list() {
    return this.store.list();
  }

  @Post()
  create(@Body() body: { title?: unknown } | undefined) {
    let title: string;
    try {
      title = normalizeTaskTitle(body?.title);
    } catch (error) {
      if (error instanceof TypeError) {
        throw new BadRequestException(error.message);
      }
      throw error;
    }
    return this.store.create(title);
  }
}
