
import { Injectable } from '@nestjs/common';

import { PrismaService } from '../prisma.service.js';

/**
 * Conversation 和 Message 的持久化查询。
 *
 * 所有用户历史消息查询都必须带上：
 * - conversationId
 * - tenantId
 * - userId
 *
 * 不提供只根据 conversationId 读取用户消息的方法。
 */
@Injectable()
export class ConversationRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 获取当前用户拥有的历史消息。
   *
   * 使用 sequence 作为稳定分页游标。
   *
   * beforeSequence：
   * - 不传：从最新消息开始读取。
   * - 传入：只读取 sequence 小于该值的历史消息。
   *
   * 按 sequence 倒序返回，方便从最新消息向前翻页。
   * 前端展示前可以反转为正序。
   */
  findMessagesForUser(input: {
    conversationId: string;
    tenantId: string;
    userId: string;
    limit: number;
    beforeSequence?: number;
  }) {
    const {
      conversationId,
      tenantId,
      userId,
      limit,
      beforeSequence,
    } = input;

    return this.prisma.message.findMany({
      where: {
        conversationId,

        ...(beforeSequence !== undefined
          ? {
              sequence: {
                lt: beforeSequence,
              },
            }
          : {}),

        /**
         * 通过关联 Conversation 再次限制数据归属。
         *
         * 即使调用方遗漏了 Guard，
         * 也不能仅凭 conversationId 读取其他用户的消息。
         */
        conversation: {
          is: {
            id: conversationId,
            tenantId,
            userId,
            deletedAt: null,
          },
        },
      },

      orderBy: {
        sequence: 'desc',
      },

      take: limit,

      select: {
        id: true,
        conversationId: true,
        sequence: true,
        role: true,
        content: true,
        structuredContent: true,
        status: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }
}
