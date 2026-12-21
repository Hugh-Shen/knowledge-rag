import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';
import { Logger } from 'nestjs-pino';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // 将 NestJS 内置日志输出交给 Pino。
  app.useLogger(app.get(Logger));

  // 全局异常过滤器。
  app.useGlobalFilters(
    app.get(AllExceptionsFilter),
  );

  // 让 NestJS 在进程退出时执行生命周期钩子。
  app.enableShutdownHooks();

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
