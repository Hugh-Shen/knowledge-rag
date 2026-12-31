import { Injectable } from '@nestjs/common';

import {
  AuthorizationRepository,
  InvitationRepository,
  KnowledgeBaseRepository,
} from '@knowledge-rag/database';

import { randomBytes } from 'node:crypto';

import type {
  CreateInvitationResponse,
  CreateKnowledgeBaseResponse,
  KnowledgeBaseCapability,
  KnowledgeBaseListResponse,
} from '@knowledge-rag/contracts';

import type {
  TenantContext,
} from '../common/authorization/authorization.types.js';

/**
 * 邀请码使用的字符集。
 *
 * 去掉容易混淆的 0 / O / 1 / I / L。
 */
const INVITATION_CODE_ALPHABET =
  'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const INVITATION_CODE_LENGTH = 16;

const DAY_IN_MILLISECONDS = 24 * 60 * 60 * 1000;

@Injectable()
export class TenantsService {
  constructor(
    private readonly authorizationRepository:
      AuthorizationRepository,

    private readonly invitationRepository:
      InvitationRepository,

    private readonly knowledgeBaseRepository:
      KnowledgeBaseRepository,
  ) {}

  /**
   * 查询租户下当前用户可访问的知识库。
   *
   * capability = 'read' 用于对话检索范围，
   * capability = 'write' 用于上传文档等写入场景，
   * 只读（VIEWER）的知识库不会出现在 write 结果中。
   */
  async listKnowledgeBases(input: {
    tenant: TenantContext;
    userId: string;
    capability: KnowledgeBaseCapability;
  }): Promise<KnowledgeBaseListResponse> {
    const { tenant, userId, capability } = input;

    const isTenantAdmin =
      tenant.role === 'OWNER' ||
      tenant.role === 'ADMIN';

    const knowledgeBases =
      await this.authorizationRepository
        .findAccessibleKnowledgeBases(
          tenant.tenantId,
          userId,
          isTenantAdmin,
          capability,
        );

    const canWriteDocuments =
      isTenantAdmin ||
      knowledgeBases.some(
        (knowledgeBase) =>
          knowledgeBase.memberships[0]?.role === 'ADMIN' ||
          knowledgeBase.memberships[0]?.role === 'EDITOR',
      );

    return {
      items: knowledgeBases.map((knowledgeBase) => ({
        id: knowledgeBase.id,
        name: knowledgeBase.name,
        description: knowledgeBase.description,

        // 租户管理员可能没有单独的知识库成员关系。
        role: knowledgeBase.memberships[0]?.role ?? null,

        isTenantAdmin,
      })),

      scope: {
        tenantRole: tenant.role,

        canWriteDocuments,

        // 只有租户 OWNER / ADMIN 可以新建知识库。
        canManageKnowledgeBases: isTenantAdmin,
      },
    };
  }

  /**
   * 新建知识库。
   *
   * 调用者必须是该租户的 OWNER 或 ADMIN，
   * 角色校验由 TenantRolesGuard 完成。
   */
  async createKnowledgeBase(input: {
    tenant: TenantContext;
    name: string;
    description?: string;
  }): Promise<CreateKnowledgeBaseResponse> {
    const knowledgeBase =
      await this.knowledgeBaseRepository.create({
        tenantId: input.tenant.tenantId,
        name: input.name,

        slug: this.createKnowledgeBaseSlug(input.name),

        description: input.description ?? null,
      });

    return {
      knowledgeBase: {
        id: knowledgeBase.id,
        name: knowledgeBase.name,
        description: knowledgeBase.description,

        // 新建者一定是租户管理员，走管理员权限而非知识库成员关系。
        role: null,
        isTenantAdmin: true,
      },
    };
  }

  /**
   * 生成租户邀请码。
   *
   * 调用者必须是该租户的 OWNER 或 ADMIN，
   * 角色校验由 TenantRolesGuard 完成。
   */
  async createInvitation(input: {
    tenant: TenantContext;
    userId: string;
    expiresInDays: number;
  }): Promise<CreateInvitationResponse> {
    const expiresAt = new Date(
      Date.now() +
        input.expiresInDays * DAY_IN_MILLISECONDS,
    );

    const invitation = await this.invitationRepository.create({
      tenantId: input.tenant.tenantId,
      createdByUserId: input.userId,

      code: this.createInvitationCode(),
      expiresAt,
    });

    return {
      invitation: {
        id: invitation.id,
        tenantId: invitation.tenantId,
        code: invitation.code,

        expiresAt: invitation.expiresAt.toISOString(),
        createdAt: invitation.createdAt.toISOString(),
      },
    };
  }

  /**
   * 生成不可猜测的邀请码。
   *
   * 16 个字符、31 个可用字符，约 79 bit 随机性。
   */
  private createInvitationCode(): string {
    const bytes = randomBytes(INVITATION_CODE_LENGTH);

    return Array.from(bytes, (byte) =>
      INVITATION_CODE_ALPHABET.charAt(
        byte % INVITATION_CODE_ALPHABET.length,
      ),
    ).join('');
  }

  /**
   * 生成租户内唯一的知识库 slug。
   *
   * 知识库名称可能是中文，
   * 归一化后可能为空，此时回落到固定前缀。
   */
  private createKnowledgeBaseSlug(
    name: string,
  ): string {
    const normalized = name
      .normalize('NFKD')
      .replace(/\p{Diacritic}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64);

    const base = normalized || 'knowledge-base';

    const suffix = randomBytes(4).toString('hex');

    return `${base}-${suffix}`;
  }
}
