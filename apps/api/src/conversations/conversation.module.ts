import {
  Module,
} from '@nestjs/common';

import {
  AuthorizationModule,
} from '../common/authorization/authorization.module.js';

import {
  GenerationModule,
} from '../generation/generation.module.js';

import {
  ConversationController,
} from './conversation.controller.js';

import {
  ConversationService,
} from './conversation.service.js';

@Module({
  imports: [
    AuthorizationModule,
    GenerationModule,
  ],

  controllers: [
    ConversationController,
  ],

  providers: [
    ConversationService,
  ],

  exports: [
    ConversationService,
  ],
})
export class ConversationModule {}