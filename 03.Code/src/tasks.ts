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
import { TaskStore } from './task-store';
import { normalizeTaskTitle } from './task-title';

function readTitle(body: { title?: unknown } | undefined): string {
  try {
    return normalizeTaskTitle(body?.title);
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
  create(@Body() body: { title?: unknown } | undefined) {
    return this.store.create(readTitle(body));
  }

  @Patch(':id')
  async rename(@Param('id') id: string, @Body() body: { title?: unknown } | undefined) {
    return requireTask(await this.store.rename(readId(id), readTitle(body)));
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
