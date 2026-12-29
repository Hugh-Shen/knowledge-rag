export interface RelevanceCandidate {
  candidateId: string;
  content: string;
}

export interface RelevanceScore {
  candidateId: string;

  /**
   * 0～10 的业务语义相关性评分。
   */
  score: number;

  /**
   * 简短的评分依据，用于调试和后续评估。
   */
  rationale: string;
}

/**
 * 语义相关性评分器。
 *
 * 不负责判断来源权威性、版本有效性或用户权限。
 */
export interface RelevanceScorer {
  readonly model: string;

  score(input: {
    query: string;
    candidates: readonly RelevanceCandidate[];
  }): Promise<readonly RelevanceScore[]>;
}