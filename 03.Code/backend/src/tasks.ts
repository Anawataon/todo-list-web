import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  NotFoundException,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { normalizeTaskDueDate } from './task-date';
import { TaskStore } from './task-store';
import { normalizeTaskTitle } from './task-title';

type TaskDetails = { title?: unknown; dueDate?: unknown };

function readDetails(body: TaskDetails | undefined) {
  try {
    const title = normalizeTaskTitle(body?.title);
    const dueDate = body?.dueDate === undefined ? undefined : normalizeTaskDueDate(body.dueDate);
    return { title, dueDate };
  } catch (error) {
    throw new BadRequestException((error as TypeError).message);
  }
}

function readId(id: string): string {
  if (!/^[1-9][0-9]{0,18}$/.test(id) || BigInt(id) > 9223372036854775807n) {
    throw new BadRequestException('รหัสงานไม่ถูกต้อง');
  }
  return id;
}

function requireTask<T>(task: T | undefined): T {
  if (task === undefined) {
    throw new NotFoundException('ไม่พบงานในรายการนี้');
  }
  return task;
}

@Controller('api/tasks')
export class TaskController {
  constructor(private readonly store: TaskStore) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list() {
    return this.store.list();
  }

  @Get('deleted')
  @Header('Cache-Control', 'no-store')
  listDeleted() {
    return this.store.listDeleted();
  }

  @Post()
  create(@Body() body: TaskDetails | undefined) {
    const { title, dueDate } = readDetails(body);
    return this.store.create(title, dueDate ?? null);
  }

  @Patch(':id')
  async updateDetails(@Param('id') id: string, @Body() body: TaskDetails | undefined) {
    const { title, dueDate } = readDetails(body);
    return requireTask(await this.store.updateDetails(readId(id), title, dueDate));
  }

  @Patch(':id/completion')
  async setCompletion(@Param('id') id: string, @Body() body: { completed?: unknown } | undefined) {
    if (typeof body?.completed !== 'boolean') {
      throw new BadRequestException('ระบุสถานะเสร็จแล้วเป็น true หรือ false');
    }
    return requireTask(await this.store.setCompletion(readId(id), body.completed));
  }

  @Delete(':id')
  async softDelete(@Param('id') id: string) {
    return requireTask(await this.store.softDelete(readId(id)));
  }

  @Delete('deleted/:id')
  @HttpCode(204)
  async hardDelete(@Param('id') id: string) {
    requireTask(await this.store.hardDelete(readId(id)));
  }
}
