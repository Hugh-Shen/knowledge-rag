import type {
  EmbeddingProvider,
  GenerationProvider,
  RelevanceScorer,
} from '@knowledge-rag/rag-core';

import {
  OpenAIEmbeddingProvider,
} from './embedding/openai-embedding.provider.js';

import {
  OpenAIGenerationProvider,
} from './generation/openai-generation.provider.js';

import {
  OpenAIRelevanceScorer,
} from './retrieval/openai-relevance.scorer.js';

/**
 * 当前支持的模型供应商标识。
 *
 * 新增供应商时：
 * 1. 在此追加标识；
 * 2. 实现对应 Provider；
 * 3. 在下方各注册表中登记。
 *
 * 应用层通过 AI_PROVIDER 环境变量选择，无需改动业务代码。
 */
export const AI_PROVIDER_NAMES = ['openai'] as const;

export type AiProviderName =
  (typeof AI_PROVIDER_NAMES)[number];

/**
 * 所有供应商共用的连接凭据。
 */
export interface AiProviderCredentials {
  apiKey: string;

  /**
   * 可选的兼容端点地址，留空时使用官方地址。
   */
  baseURL?: string;
}

export interface EmbeddingProviderOptions
  extends AiProviderCredentials {
  model: string;

  /**
   * 期望的向量维度，必须与数据库列声明的维度一致。
   */
  dimensions: number;
}

export interface GenerationProviderOptions
  extends AiProviderCredentials {
  model: string;
}

export interface RelevanceScorerOptions
  extends AiProviderCredentials {
  model: string;
}

type EmbeddingProviderFactory = (
  options: EmbeddingProviderOptions,
) => EmbeddingProvider;

type GenerationProviderFactory = (
  options: GenerationProviderOptions,
) => GenerationProvider;

type RelevanceScorerFactory = (
  options: RelevanceScorerOptions,
) => RelevanceScorer;

const embeddingProviderRegistry: Record<
  AiProviderName,
  EmbeddingProviderFactory
> = {
  openai: (options) =>
    new OpenAIEmbeddingProvider(options),
};

const generationProviderRegistry: Record<
  AiProviderName,
  GenerationProviderFactory
> = {
  openai: (options) =>
    new OpenAIGenerationProvider(options),
};

const relevanceScorerRegistry: Record<
  AiProviderName,
  RelevanceScorerFactory
> = {
  openai: (options) =>
    new OpenAIRelevanceScorer(options),
};

export function createEmbeddingProvider(
  name: AiProviderName,
  options: EmbeddingProviderOptions,
): EmbeddingProvider {
  return embeddingProviderRegistry[name](options);
}

export function createGenerationProvider(
  name: AiProviderName,
  options: GenerationProviderOptions,
): GenerationProvider {
  return generationProviderRegistry[name](options);
}

export function createRelevanceScorer(
  name: AiProviderName,
  options: RelevanceScorerOptions,
): RelevanceScorer {
  return relevanceScorerRegistry[name](options);
}
