import {
  Injectable,
  OnApplicationShutdown,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { HealthIndicatorService } from '@nestjs/terminus';

import { createDatabaseClient } from '@knowledge-rag/database';

type HealthPrismaClient = ReturnType<typeof createDatabaseClient>;

@Injectable()
export class DatabaseHealthIndicator
  implements OnApplicationShutdown
{
  private readonly prisma: HealthPrismaClient;

  constructor(
    private readonly configService: ConfigService,
    private readonly healthIndicatorService: HealthIndicatorService,
  ) {
    this.prisma = createDatabaseClient({
      connectionString:
        this.configService.getOrThrow<string>('DATABASE_URL'),
    });
  }

  isHealthy(key: string) {
    return this.healthIndicatorService
      .check(key)
      .attempt(async () => {
        // SELECT 1 是一个轻量查询，用来验证数据库连接和查询能力。
        await this.prisma.$queryRaw`SELECT 1`;

        return true;
      })
      .withSuccessData(() => ({
        connected: true,
      }))
      .withTimeout('2s');
  }

  async onApplicationShutdown(): Promise<void> {
    await this.prisma.$disconnect();
  }
}