import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';
import { AuthorizationModule } from '../common/authorization/authorization.module.js';
import { IndexingQueueModule } from '../queue/indexing-queue.module.js';
import { StorageModule } from '../storage/storage.module.js';

import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';

@Module({
  imports: [
    // JwtAccessGuard 依赖 JwtService 和 AuthService，
    // 这两个依赖由 AuthModule 导出。
    AuthModule,

    // 其余授权守卫由 AuthorizationModule 导出。
    AuthorizationModule,
    IndexingQueueModule,
    StorageModule,
  ],

  controllers: [
    DocumentsController,
  ],

  providers: [
    DocumentsService,
  ],
})
export class DocumentsModule {}