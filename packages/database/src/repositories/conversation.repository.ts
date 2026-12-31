import { Injectable } from '@nestjs/common';

import { Prisma } from '../generated/prisma/client.js';

import { PrismaService } from '../prisma.service.js';

@Injectable()
export class ConversationRepository {
  constructor(
    private readonly prisma: PrismaService,
  ) {}

  /**
   * 创建会话。
   *
   * tenantId 和 userId 必须来自服务端已经验证的上下文。
   */
  createConversation(input: {
    tenantId: string;
    userId: string;
    title?: string;
  }) {
    return this.prisma.conversation.create({
      data: {
        tenantId: input.tenantId,
        userId: input.userId,
        ...(input.title ? { title: input.title } : {}),
      },
    });
  }

  /**
   * 查询用户自己的会话列表。
   *
   * 使用 lastMessageAt + id 排序。
   * id 作为稳定的第二排序字段，避免活动时间相同时顺序不确定。
   */
  findConversationsForUser(input: {
    tenantId: string;
    userId: string;
    limit: number;
    cursorId?: string;
  }) {
    return this.prisma.conversation.findMany({
      where: {
        tenantId: input.tenantId,
        userId: input.userId,
        deletedAt: null,
      },

      orderBy: [
        { lastMessageAt: 'desc' },
        { id: 'desc' },
      ],

      take: input.limit + 1,

      ...(input.cursorId
        ? {
            cursor: {
              id: input.cursorId,
            },
            skip: 1,
          }
        : {}),

      select: {
        id: true,
        tenantId: true,
        userId: true,
        title: true,
        lastMessageAt: true,
        lastMessageSequence: true,
        archivedAt: true,
        createdAt: true,
        updatedAt: true,
      },
    });
  }

  /**
   * 获取当前用户拥有的单个会话。
   */
  findConversationForUser(input: {
    conversationId: string;
    tenantId: string;
    userId: string;
  }) {
    return this.prisma.conversation.findFirst({
      where: {
        id: input.conversationId,
        tenantId: input.tenantId,
        userId: input.userId,
        deletedAt: null,
      },
    });
  }

  /**
   * 修改标题。
   */
  updateTitle(input: {
    conversationId: string;
    tenantId: string;
    userId: string;
    title: string;
  }) {
    return this.prisma.conversation.update({
      where: {
        id: input.conversationId,
        tenantId: input.tenantId,
        userId: input.userId,
        deletedAt: null,
      },

      data: {
        title: input.title,
      },
    });
  }

  /**
   * 软删除会话。
   *
   * 不物理删除 Message 和 GenerationRun。
   */
  softDelete(input: {
    conversationId: string;
    tenantId: string;
    userId: string;
  }) {
    return this.prisma.conversation.update({
      where: {
        id: input.conversationId,
        tenantId: input.tenantId,
        userId: input.userId,
        deletedAt: null,
      },

      data: {
        deletedAt: new Date(),
      },
    });
  }

  /**
   * 查询用户消息历史。
   *
   * sequence 是稳定的业务顺序。
   * beforeSequence 用于向更早的历史翻页。
   */
  findMessagesForUser(input: {
    conversationId: string;
    tenantId: string;
    userId: string;
    limit: number;
    beforeSequence?: number;
  }) {
    return this.prisma.message.findMany({
      where: {
        conversationId: input.conversationId,

        ...(input.beforeSequence !== undefined
          ? {
              sequence: {
                lt: input.beforeSequence,
              },
            }
          : {}),

        conversation: {
          is: {
            id: input.conversationId,
            tenantId: input.tenantId,
            userId: input.userId,
            deletedAt: null,
          },
        },
      },

      orderBy: {
        sequence: 'desc',
      },

      take: input.limit,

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

  /**
   * 根据幂等键查找已经接收过的用户消息。
   *
   * 如果请求重试，不应该再创建一轮消息和生成记录。
   */
  findIdempotentSubmission(input: {
    conversationId: string;
    idempotencyKey: string;
  }) {
    return this.prisma.message.findFirst({
      where: {
        conversationId: input.conversationId,
        role: 'USER',
        idempotencyKey: input.idempotencyKey,
      },

      include: {
        generationRunsAsUser: {
          include: {
            assistantMessage: true,
          },
        },
      },
    });
  }

  /**
   * 原子创建一轮问答的三条业务记录：
   *
   * 1. User Message
   * 2. Pending Assistant Message
   * 3. GenerationRun
   *
   * 同时分配两个连续的 Message sequence。
   *
   * 所有操作必须处于同一个事务中。
   */
  createGenerationBundle(input: {
    conversationId: string;
    tenantId: string;
    userId: string;
    content: string;
    idempotencyKey: string;
    model: string;
    promptVersion: string;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();

      /**
       * 通过数据库原子递增分配两个消息序号。
       *
       * 不能先在应用层读取 lastMessageSequence，
       * 再自行 +1，否则并发请求可能拿到相同序号。
       */
      const conversation = await tx.conversation.update({
        where: {
          id: input.conversationId,
          tenantId: input.tenantId,
          userId: input.userId,
          deletedAt: null,
        },

        data: {
          lastMessageSequence: {
            increment: 2,
          },

          lastMessageAt: now,
        },

        select: {
          lastMessageSequence: true,
        },
      });

      const assistantSequence =
        conversation.lastMessageSequence;

      const userSequence = assistantSequence - 1;

      const userMessage = await tx.message.create({
        data: {
          conversationId: input.conversationId,
          sequence: userSequence,
          role: 'USER',
          content: input.content,
          status: 'COMPLETED',
          idempotencyKey: input.idempotencyKey,
        },
      });

      const assistantMessage = await tx.message.create({
        data: {
          conversationId: input.conversationId,
          sequence: assistantSequence,
          role: 'ASSISTANT',
          content: '',
          status: 'PENDING',
        },
      });

      const generationRun = await tx.generationRun.create({
        data: {
          conversationId: input.conversationId,
          userMessageId: userMessage.id,
          assistantMessageId: assistantMessage.id,
          model: input.model,
          promptVersion: input.promptVersion,
          status: 'RUNNING',
          startedAt: now,
        },
      });

      return {
        userMessage,
        assistantMessage,
        generationRun,
      };
    });
  }

  /**
   * 生成成功后，在一个事务中更新：
   *
   * - Assistant Message
   * - GenerationRun
   *
   * answer 和 citations 都是经过 GenerationService 校验、
   * 映射后的服务端结果。
   */
  completeGeneration(input: {
    assistantMessageId: string;
    generationRunId: string;
    content: string;
    structuredContent: Record<string, unknown>;
    evidenceSnapshot: Record<string, unknown>;
    latencyMs: number;
    tokenUsage?: Record<string, unknown>;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const now = new Date();

      const assistantMessage = await tx.message.update({
        where: {
          id: input.assistantMessageId,
        },

        data: {
          content: input.content,
          structuredContent:
            input.structuredContent as Prisma.InputJsonValue,
          status: 'COMPLETED',
        },
      });

      const generationRun = await tx.generationRun.update({
        where: {
          id: input.generationRunId,
        },

        data: {
          status: 'COMPLETED',
          evidenceSnapshot: input.evidenceSnapshot as Prisma.InputJsonValue,
          latencyMs: input.latencyMs,
          completedAt: now,
          ...(input.tokenUsage
            ? {
                tokenUsage:
                  input.tokenUsage as Prisma.InputJsonValue,
              }
            : {}),
        },
      });

      return {
        assistantMessage,
        generationRun,
      };
    });
  }

  /**
   * 生成失败。
   *
   * 不将失败包装成一条成功的 Assistant Message。
   */
  failGeneration(input: {
    assistantMessageId: string;
    generationRunId: string;
    error: Prisma.InputJsonValue;
    latencyMs: number;
  }) {
    return this.prisma.$transaction(async (tx) => {
      const assistantMessage = await tx.message.update({
        where: {
          id: input.assistantMessageId,
        },

        data: {
          status: 'FAILED',
        },
      });

      const generationRun = await tx.generationRun.update({
        where: {
          id: input.generationRunId,
        },

        data: {
          status: 'FAILED',
          error: input.error,
          latencyMs: input.latencyMs,
          completedAt: new Date(),
        },
      });

      return {
        assistantMessage,
        generationRun,
      };
    });
  }

  /**
   * 模型开始向客户端输出内容时，
   * 将 Assistant Message 标记为 STREAMING。
   *
   * GenerationRun 在创建问答记录时已经进入 RUNNING。
   */
  markAssistantStreaming(input: {
    assistantMessageId: string;
  }) {
    return this.prisma.message.update({
      where: {
        id: input.assistantMessageId,
      },
    
      data: {
        status: 'STREAMING',
      },
    });
  }
}