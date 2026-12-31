import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';

import {
  AuthorizationModule,
} from '../common/authorization/authorization.module.js';

import {
  KnowledgeBaseMembersController,
} from './knowledge-base-members.controller.js';

import {
  KnowledgeBaseMembersService,
} from './knowledge-base-members.service.js';

@Module({
  imports: [
    // JwtAccessGuard 依赖 JwtService 和 AuthService，
    // 这两个依赖由 AuthModule 导出。
    AuthModule,

    // 其余授权守卫由 AuthorizationModule 导出。
    AuthorizationModule,
  ],

  controllers: [
    KnowledgeBaseMembersController,
  ],

  providers: [
    KnowledgeBaseMembersService,
  ],
})
export class KnowledgeBasesModule {}
