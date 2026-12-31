import type {
  GenerationExecutionResult,
} from '@knowledge-rag/rag-core';

/**
 * Conversation 层对外发送的 SSE 事件。
 *
 * 注意：
 * answer.delta 是未完成校验的临时展示文本；
 * answer.completed 才携带最终业务结果。
 */
export type ConversationStreamEvent =
  | {
      event: 'generation.started';

      data: {
        conversationId: string;
        userMessageId: string;
        assistantMessageId: string;
        generationRunId: string;
        model?: string;
        promptVersion?: string;
        replayed?: boolean;
        status?: string;
      };
    }
  | {
      event: 'answer.delta';

      data: {
        assistantMessageId: string;
        delta: string;
      };
    }
  | {
      event: 'answer.completed';

      data: {
        conversationId: string;
        userMessage: unknown;
        assistantMessage: unknown;
        generationRun: unknown;
        result: GenerationExecutionResult | unknown;
        replayed: boolean;
      };
    }
  | {
      event: 'generation.error';

      data: {
        conversationId: string;
        userMessageId: string;
        assistantMessageId: string;
        generationRunId: string;
        code: string;
        message: string;
        replayed?: boolean;
      };
    };