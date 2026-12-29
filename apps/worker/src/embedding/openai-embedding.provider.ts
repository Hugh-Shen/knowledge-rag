import OpenAI from 'openai';
import { encode } from 'gpt-tokenizer';

import type {
  EmbeddingProvider,
} from '@knowledge-rag/rag-core';

interface EmbeddingInput {
  index: number;
  text: string;
  tokenCount: number;
}

interface EmbeddingBatch {
  items: EmbeddingInput[];
  totalTokens: number;
}

const MAX_INPUT_TOKENS = 8192;

// OpenAI API 单次请求最多允许 2048 条输入。
// 这里主动采用更小的批次，避免单次请求过大。
const MAX_BATCH_SIZE = 64;

// OpenAI API 单次请求总输入 Token 上限为 300,000。
// 项目主动控制在 100,000 以内，留出余量。
const MAX_BATCH_TOKENS = 100_000;

// 单个 Worker 进程最多同时发起两个 Embedding 请求。
const MAX_CONCURRENT_REQUESTS = 2;

// 初始请求之外，最多再重试三次。
const MAX_RETRIES = 3;

const RETRY_BASE_DELAY_MS = 500;
const RETRY_MAX_DELAY_MS = 8_000;

export class OpenAIEmbeddingProvider
  implements EmbeddingProvider
{
  readonly dimensions = 1536;

  private readonly client: OpenAI;

  constructor(
    apiKey: string,
    readonly model: string,
  ) {
    this.client = new OpenAI({
      apiKey,

      // 关闭 SDK 内置重试，由当前 Provider 统一管理。
      maxRetries: 0,

      timeout: 60_000,
    });
  }

  async embedDocuments(
    texts: readonly string[],
  ): Promise<readonly (readonly number[])[]> {
    if (texts.length === 0) {
      return [];
    }

    const batches = this.createBatches(texts);

    const results: number[][] = new Array(texts.length);

    let nextBatchIndex = 0;

    const workerCount = Math.min(
      MAX_CONCURRENT_REQUESTS,
      batches.length,
    );

    await Promise.all(
      Array.from(
        { length: workerCount },
        async () => {
          while (nextBatchIndex < batches.length) {
            const batch = batches[nextBatchIndex++];

            const vectors = await this.requestWithRetry(
              batch.items.map((item) => item.text),
            );

            for (let index = 0; index < batch.items.length; index++) {
              const originalIndex = batch.items[index].index;

              results[originalIndex] = vectors[index];
            }
          }
        },
      ),
    );

    if (results.some((vector) => !vector)) {
      throw new Error(
        'Embedding response is incomplete',
      );
    }

    return results;
  }

  async embedQuery(
    text: string,
  ): Promise<readonly number[]> {
    const results = await this.embedDocuments([text]);

    return results[0];
  }

  /**
   * 将输入拆成符合 Token 数量和条数限制的批次。
   */
  private createBatches(
    texts: readonly string[],
  ): EmbeddingBatch[] {
    const batches: EmbeddingBatch[] = [];

    let currentItems: EmbeddingInput[] = [];
    let currentTokens = 0;

    for (let index = 0; index < texts.length; index++) {
      const text = texts[index];

      if (!text.trim()) {
        throw new Error(
          `Embedding input at index ${index} is empty`,
        );
      }

      const tokenCount = encode(text).length;

      if (tokenCount > MAX_INPUT_TOKENS) {
        throw new Error(
          `Embedding input at index ${index} exceeds ` +
          `${MAX_INPUT_TOKENS} tokens`,
        );
      }

      const shouldFlush =
        currentItems.length >= MAX_BATCH_SIZE ||
        currentTokens + tokenCount > MAX_BATCH_TOKENS;

      if (shouldFlush && currentItems.length > 0) {
        batches.push({
          items: currentItems,
          totalTokens: currentTokens,
        });

        currentItems = [];
        currentTokens = 0;
      }

      currentItems.push({
        index,
        text,
        tokenCount,
      });

      currentTokens += tokenCount;
    }

    if (currentItems.length > 0) {
      batches.push({
        items: currentItems,
        totalTokens: currentTokens,
      });
    }

    return batches;
  }

  /**
   * 请求 OpenAI，并对可恢复错误进行指数退避重试。
   */
  private async requestWithRetry(
    texts: readonly string[],
  ): Promise<number[][]> {
    for (
      let attempt = 0;
      attempt <= MAX_RETRIES;
      attempt++
    ) {
      try {
        const response = await this.client.embeddings.create({
          model: this.model,
          input: [...texts],
          dimensions: this.dimensions,
          encoding_format: 'float',
        });

        const vectors: number[][] = new Array(texts.length);

        for (const item of response.data) {
          if (
            item.index < 0 ||
            item.index >= texts.length ||
            vectors[item.index]
          ) {
            throw new Error(
              'Invalid or duplicated embedding response index',
            );
          }

          this.validateVector(item.embedding);

          vectors[item.index] = item.embedding;
        }

        if (vectors.some((vector) => !vector)) {
          throw new Error(
            'Embedding response does not contain all inputs',
          );
        }

        return vectors;
      } catch (error) {
        if (
          attempt >= MAX_RETRIES ||
          !this.isRetryable(error)
        ) {
          throw error;
        }

        const exponentialDelay = Math.min(
          RETRY_BASE_DELAY_MS * 2 ** attempt,
          RETRY_MAX_DELAY_MS,
        );

        const jitter = Math.floor(
          Math.random() * 250,
        );

        await this.sleep(
          exponentialDelay + jitter,
        );
      }
    }

    throw new Error('Embedding request failed');
  }

  private validateVector(
    vector: readonly number[],
  ): void {
    if (vector.length !== this.dimensions) {
      throw new Error(
        `Invalid embedding dimensions: expected ` +
        `${this.dimensions}, received ${vector.length}`,
      );
    }

    if (!vector.every(Number.isFinite)) {
      throw new Error(
        'Embedding contains non-finite values',
      );
    }
  }

  /**
   * 网络错误、限流、冲突和服务端错误可以重试。
   * 认证错误、参数错误等客户端错误不重试。
   */
  private isRetryable(error: unknown): boolean {
    if (
      typeof error !== 'object' ||
      error === null
    ) {
      return false;
    }

    const status = (
      error as { status?: number }
    ).status;

    if (status === undefined) {
      return true;
    }

    return (
      status === 408 ||
      status === 409 ||
      status === 429 ||
      status >= 500
    );
  }

  private sleep(
    milliseconds: number,
  ): Promise<void> {
    return new Promise((resolve) => {
      setTimeout(resolve, milliseconds);
    });
  }
}