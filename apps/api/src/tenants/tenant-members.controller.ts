import {
  Controller,
  Get,
  UseGuards,
} from '@nestjs/common';

import {
  ApiBearerAuth,
  ApiTags,
} from '@nestjs/swagger';

import {
  CurrentTenant,
} from '../common/authorization/authorization.decorators.js';

import type {
  TenantContext,
} from '../common/authorization/authorization.types.js';

import {
  JwtAccessGuard,
} from '../common/guards/jwt-access.guard.js';

import {
  TenantMembershipGuard,
} from '../common/guards/tenant-membership.guard.js';

import {
  TenantMembersService,
} from './tenant-members.service.js';

@ApiTags('Tenants')
@ApiBearerAuth()
@Controller('tenants')
@UseGuards(JwtAccessGuard)
export class TenantMembersController {
  constructor(
    private readonly tenantMembersService:
      TenantMembersService,
  ) {}

  /**
   * 当前租户的有效成员列表。
   *
   * 只返回租户成员管理需要的最少信息。
   * tenantId 必须通过 TenantMembership 验证。
   */
  @Get(':tenantId/members')
  @UseGuards(TenantMembershipGuard)
  listMembers(
    @CurrentTenant()
    tenant: TenantContext,
  ) {
    return this.tenantMembersService.listMembers({
      tenant,
    });
  }
}
