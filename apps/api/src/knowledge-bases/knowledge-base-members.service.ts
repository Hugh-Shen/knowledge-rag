import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';

import {
  AuthorizationRepository,
  KnowledgeBaseRepository,
} from '@knowledge-rag/database';

import type {
  KnowledgeBaseMemberRecord,
} from '@knowledge-rag/database';

import type {
  KnowledgeBaseMemberListResponse,
  KnowledgeBaseMemberResponse,
  KnowledgeBaseMemberSummary,
  KnowledgeBaseRole,
  RemoveKnowledgeBaseMemberResponse,
} from '@knowledge-rag/contracts';

import type {
  KnowledgeBaseContext,
} from '../common/authorization/authorization.types.js';

@Injectable()
export class KnowledgeBaseMembersService {
  constructor(
    private readonly knowledgeBaseRepository:
      KnowledgeBaseRepository,

    private readonly authorizationRepository:
      AuthorizationRepository,
  ) {}

  /**
   * 查询知识库成员列表。
   *
   * 成员管理权限（Owner / Admin 或 KB ADMIN）
   * 已由 KnowledgeBaseRolesGuard 校验。
   */
  async listMembers(input: {
    knowledgeBase: KnowledgeBaseContext;
  }): Promise<KnowledgeBaseMemberListResponse> {
    const members =
      await this.knowledgeBaseRepository.listMembers({
        knowledgeBaseId:
          input.knowledgeBase.knowledgeBaseId,
        tenantId: input.knowledgeBase.tenantId,
      });

    return {
      items: members.map((member) =>
        this.toMemberSummary(member),
      ),
    };
  }

  /**
   * 添加知识库成员。
   *
   * 目标用户必须属于该知识库所在租户，
   * KB ADMIN 只能分配 EDITOR / VIEWER。
   */
  async addMember(input: {
    knowledgeBase: KnowledgeBaseContext;
    userId: string;
    role: KnowledgeBaseRole;
  }): Promise<KnowledgeBaseMemberResponse> {
    const { knowledgeBase, userId, role } = input;

    this.assertRoleAssignable(knowledgeBase, role);

    await this.assertActiveTenantMember(
      knowledgeBase.tenantId,
      userId,
    );

    const existing =
      await this.knowledgeBaseRepository.findMember({
        knowledgeBaseId: knowledgeBase.knowledgeBaseId,
        tenantId: knowledgeBase.tenantId,
        userId,
      });

    if (existing) {
      throw new ConflictException(
        '该用户已经是该知识库的成员',
      );
    }

    try {
      const member =
        await this.knowledgeBaseRepository.addMember({
          knowledgeBaseId: knowledgeBase.knowledgeBaseId,
          tenantId: knowledgeBase.tenantId,
          userId,
          role,
        });

      return {
        member: this.toMemberSummary(member),
      };
    } catch (error) {
      // 并发添加同一成员时，唯一约束冲突转成明确的业务错误。
      if (this.isUniqueConstraintError(error)) {
        throw new ConflictException(
          '该用户已经是该知识库的成员',
        );
      }

      throw error;
    }
  }

  /**
   * 修改知识库成员角色。
   *
   * KB ADMIN 不能修改其他 ADMIN 成员，
   * 也不能把成员提升为 ADMIN。
   */
  async updateMemberRole(input: {
    knowledgeBase: KnowledgeBaseContext;
    userId: string;
    role: KnowledgeBaseRole;
  }): Promise<KnowledgeBaseMemberResponse> {
    const { knowledgeBase, userId, role } = input;

    const existing =
      await this.knowledgeBaseRepository.findMember({
        knowledgeBaseId: knowledgeBase.knowledgeBaseId,
        tenantId: knowledgeBase.tenantId,
        userId,
      });

    if (!existing) {
      throw new NotFoundException('知识库成员不存在');
    }

    this.assertCanManageMember(
      knowledgeBase,
      existing.role,
    );

    this.assertRoleAssignable(knowledgeBase, role);

    await this.assertActiveTenantMember(
      knowledgeBase.tenantId,
      userId,
    );

    const member =
      await this.knowledgeBaseRepository.updateMemberRole({
        knowledgeBaseId: knowledgeBase.knowledgeBaseId,
        userId,
        role,
      });

    return {
      member: this.toMemberSummary(member),
    };
  }

  /**
   * 移除知识库成员。
   *
   * 只删除 KnowledgeBaseMembership，
   * 不删除 User，也不删除 TenantMembership。
   */
  async removeMember(input: {
    knowledgeBase: KnowledgeBaseContext;
    userId: string;
  }): Promise<RemoveKnowledgeBaseMemberResponse> {
    const { knowledgeBase, userId } = input;

    const existing =
      await this.knowledgeBaseRepository.findMember({
        knowledgeBaseId: knowledgeBase.knowledgeBaseId,
        tenantId: knowledgeBase.tenantId,
        userId,
      });

    if (!existing) {
      throw new NotFoundException('知识库成员不存在');
    }

    this.assertCanManageMember(
      knowledgeBase,
      existing.role,
    );

    await this.knowledgeBaseRepository.removeMember({
      knowledgeBaseId: knowledgeBase.knowledgeBaseId,
      userId,
    });

    return {
      removed: true,
      userId,
    };
  }

  /**
   * 只有租户 OWNER / ADMIN 可以授予或修改 ADMIN 角色。
   */
  private assertRoleAssignable(
    knowledgeBase: KnowledgeBaseContext,
    role: KnowledgeBaseRole,
  ): void {
    if (role === 'ADMIN' && !knowledgeBase.isTenantAdmin) {
      throw new ForbiddenException(
        '只有租户管理员可以授予或撤销知识库 ADMIN 权限',
      );
    }
  }

  /**
   * 非租户管理员的知识库 ADMIN 只能管理普通成员。
   */
  private assertCanManageMember(
    knowledgeBase: KnowledgeBaseContext,
    targetRole: KnowledgeBaseRole,
  ): void {
    if (knowledgeBase.isTenantAdmin) {
      return;
    }

    if (targetRole === 'ADMIN') {
      throw new ForbiddenException(
        '只有租户管理员可以管理知识库 ADMIN 成员',
      );
    }
  }

  /**
   * 校验目标用户是当前租户的有效成员。
   *
   * 防止通过其他租户的 User ID 实现跨租户授权。
   */
  private async assertActiveTenantMember(
    tenantId: string,
    userId: string,
  ): Promise<void> {
    const membership =
      await this.authorizationRepository.findTenantMembership(
        tenantId,
        userId,
      );

    if (
      !membership ||
      membership.status !== 'ACTIVE' ||
      membership.tenant.status !== 'ACTIVE'
    ) {
      throw new BadRequestException(
        '目标用户不是当前租户的有效成员',
      );
    }
  }

  private toMemberSummary(
    member: KnowledgeBaseMemberRecord,
  ): KnowledgeBaseMemberSummary {
    return {
      userId: member.userId,
      displayName:
        member.tenantMembership.user.displayName,
      email: member.tenantMembership.user.email,
      role: member.role,
      status: member.status,
    };
  }

  private isUniqueConstraintError(
    error: unknown,
  ): boolean {
    return (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'P2002'
    );
  }
}
