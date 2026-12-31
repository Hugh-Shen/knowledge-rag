import {
  Module,
} from '@nestjs/common';

import {
  AuthModule,
} from '../auth/auth.module.js';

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
    // JwtAccessGuard 依赖 JwtService 和 AuthService，
    // 这两个依赖由 AuthModule 导出。
    AuthModule,

    // 其余授权守卫由 AuthorizationModule 导出。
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