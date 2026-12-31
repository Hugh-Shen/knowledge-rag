
import type {
  AssembledContext,
} from '../context/context-types.js';

export type GenerationStatus =
  | 'answered'
  | 'insufficient_evidence'
  | 'conflicting_evidence'
  | 'clarification_required';

export interface GenerationSegment {
  content: string;
  evidenceIds: string[];
}

export interface GeneratedAnswer {
  status: GenerationStatus;
  segments: GenerationSegment[];
  uncertainties: string[];
  clarificationQuestion: string | null;
}

/**
 * 模型调用所需的输入。
 *
 * 领域层只定义输入，不关心 Prompt 如何构造。
 */
export interface GenerationModelInput {
  query: string;
  evidenceContext: string;
}

/**
 * 使用 type 而非 interface：
 * type 别名会获得隐式索引签名，可直接赋给 Record<string, unknown>，
 * 便于在持久化层边界承接（interface 不会获得隐式索引签名）。
 */
export type GenerationTokenUsage = {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
};

/**
 * 模型供应商的流式事件。
 *
 * delta 是尚未经过领域校验的展示文本。
 * completed 才携带模型完整输出，供领域层校验。
 */
export type GenerationProviderStreamEvent =
  | {
      type: 'delta';
      delta: string;
    }
  | {
      type: 'completed';
      output: unknown;
      tokenUsage?: GenerationTokenUsage;
    };

/**
 * GenerationService 对上层暴露的流式事件。
 *
 * 与 Provider 不同，这里的 completed 已经通过：
 * - Generation Validation
 * - Citation Mapping
 */
export type GenerationStreamEvent =
  | {
      type: 'delta';
      delta: string;
    }
  | {
      type: 'completed';
      result: GenerationExecutionResult;
    };

/**
 * 模型供应商抽象。
 *
 * 返回 unknown 是有意设计：
 * 模型输出在进入业务系统之前必须经过 Validation。
 */
export interface GenerationProvider {
  readonly model: string;

  generate(
    input: GenerationModelInput,
  ): Promise<unknown>;

  stream(
    input: GenerationModelInput,
  ): AsyncGenerator<GenerationProviderStreamEvent>;
}

export interface GenerationCitation {
  evidenceId: string;

  documentId: string;
  documentName: string;

  documentVersionId: string;
  versionNumber: number;
  versionLabel: string | null;

  chunkIds: string[];
  pageNumbers: number[];

  sourceRanges: Array<{
    chunkId: string;
    startIndex: number;
    endIndex: number;
  }>;
}

export interface GenerationExecutionResult {
  answer: GeneratedAnswer;

  citations: GenerationCitation[];

  model: string;
  promptVersion: string;

  generatedAt: Date;

  tokenUsage?: GenerationTokenUsage;

  context: {
    evidenceCount: number;
    usedTokens: number;
    maxTokens: number;
    asOf: Date;
  };
}

export interface GenerationValidationInput {
  raw: unknown;
  context: AssembledContext;
}
