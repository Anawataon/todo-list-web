import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { resolve } from 'node:path';
import { TaskStore } from './task-store';
import { TaskController } from './tasks';

@Module({ controllers: [TaskController], providers: [TaskStore] })
class AppModule {}

async function start() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bodyParser: false,
  });
  app.useBodyParser('json', { limit: '16kb' });
  app.useStaticAssets(resolve(__dirname, '../../frontend/dist'));
  app.enableShutdownHooks();
  await app.listen(Number(process.env.APP_PORT ?? 3000), process.env.APP_HOST ?? '127.0.0.1');
}

start().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
