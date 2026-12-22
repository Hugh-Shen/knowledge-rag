import { Injectable } from '@nestjs/common';
import { HealthIndicatorService } from '@nestjs/terminus';
import { PrismaService } from '@knowledge-rag/database';

@Injectable()
export class DatabaseHealthIndicator {
  constructor(
    private readonly prisma: PrismaService,
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {}

  isHealthy(key: string) {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        // 使用 API 已有的 Prisma Client 执行轻量查询。
        await this.prisma.$queryRaw`SELECT 1`;

        return true;
      })
      .withSuccessData(() => ({
        connected: true,
      }))
      .withTimeout('2s');
  }
}