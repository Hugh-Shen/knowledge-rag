import { Module } from '@nestjs/common';

import { AuthorizationModule } from '../common/authorization/authorization.module.js';
import { IndexingQueueModule } from '../queue/indexing-queue.module.js';
import { StorageModule } from '../storage/storage.module.js';

import { DocumentsController } from './documents.controller.js';
import { DocumentsService } from './documents.service.js';

@Module({
  imports: [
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