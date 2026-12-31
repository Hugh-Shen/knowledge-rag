import { Injectable } from '@nestjs/common';

import {
  TenantMemberRepository,
} from '@knowledge-rag/database';

import type {
  TenantMemberListResponse,
} from '@knowledge-rag/contracts';

import type {
  TenantContext,
} from '../common/authorization/authorization.types.js';

@Injectable()
export class TenantMembersService {
  constructor(
    private readonly tenantMemberRepository:
      TenantMemberRepository,
  ) {}

  /**
   * 查询当前租户的有效成员。
   *
   * tenant 来自 TenantMembershipGuard 验证过的服务端上下文，
   * 不信任前端传入的 tenantId。
   */
  async listMembers(input: {
    tenant: TenantContext;
  }): Promise<TenantMemberListResponse> {
    const members =
      await this.tenantMemberRepository.listActiveMembers(
        input.tenant.tenantId,
      );

    return {
      items: members.map((member) => ({
        userId: member.user.id,
        displayName: member.user.displayName,
        email: member.user.email,
        tenantRole: member.role,
        status: member.status,
      })),
    };
  }
}
