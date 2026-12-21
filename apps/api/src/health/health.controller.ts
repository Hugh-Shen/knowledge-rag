import { Controller, Get } from '@nestjs/common';
import {
  HealthCheck,
  HealthCheckService,
} from '@nestjs/terminus';

import { DatabaseHealthIndicator } from './database.health.js';
import { QueueHealthIndicator } from './queue.health.js';

@Controller('health')
export class HealthController {
  constructor(
    private readonly healthCheckService: HealthCheckService,
    private readonly databaseHealthIndicator: DatabaseHealthIndicator,
    private readonly queueHealthIndicator: QueueHealthIndicator,
  ) {}

  /**
   * Liveness:
   * 只证明 API 进程仍能够响应请求。
   */
  @Get('live')
  @HealthCheck()
  live() {
    return this.healthCheckService.check([]);
  }

  /**
   * Readiness:
   * 检查 API 处理业务请求所必需的基础设施。
   */
  @Get('ready')
  @HealthCheck()
  ready() {
    return this.healthCheckService.check([
      () => this.databaseHealthIndicator.isHealthy('postgres'),
      () => this.queueHealthIndicator.isHealthy('redis'),
    ]);
  }
}