import { Module } from '@nestjs/common';

import { AuthModule } from '../auth/auth.module.js';

import {
  AuthorizationModule,
} from '../common/authorization/authorization.module.js';

import { TenantsController } from './tenants.controller.js';
import { TenantsService } from './tenants.service.js';
import { TenantMembersController } from './tenant-members.controller.js';
import { TenantMembersService } from './tenant-members.service.js';

@Module({
  imports: [
    // JwtAccessGuard 依赖 JwtService 和 AuthService，
    // 这两个依赖由 AuthModule 导出。
    AuthModule,

    // TenantMembershipGuard 由 AuthorizationModule 导出。
    AuthorizationModule,
  ],

  controllers: [
    TenantsController,
    TenantMembersController,
  ],

  providers: [
    TenantsService,
    TenantMembersService,
  ],
})
export class TenantsModule {}
