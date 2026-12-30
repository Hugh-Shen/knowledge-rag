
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
