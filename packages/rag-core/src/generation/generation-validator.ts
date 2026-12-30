
import type {
  AssembledContext,
} from '../context/context-types.js';

import type {
  GeneratedAnswer,
  GenerationStatus,
} from './generation-types.js';

export class GenerationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GenerationValidationError';
  }
}

const VALID_STATUSES = new Set<GenerationStatus>([
  'answered',
  'insufficient_evidence',
  'conflicting_evidence',
  'clarification_required',
]);

function isRecord(
  value: unknown,
): value is Record<string, unknown> {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value)
  );
}

function readStringArray(
  value: unknown,
  field: string,
): string[] {
  if (!Array.isArray(value)) {
    throw new GenerationValidationError(
      `${field} must be an array`,
    );
  }

  const result: string[] = [];

  for (const item of value) {
    if (
      typeof item !== 'string' ||
      !item.trim()
    ) {
      throw new GenerationValidationError(
        `${field} contains an invalid string`,
      );
    }

    result.push(item.trim());
  }

  return result;
}

function parseAnswer(
  raw: unknown,
): GeneratedAnswer {
  if (!isRecord(raw)) {
    throw new GenerationValidationError(
      'Generation output must be an object',
    );
  }

  if (
    typeof raw.status !== 'string' ||
    !VALID_STATUSES.has(raw.status as GenerationStatus)
  ) {
    throw new GenerationValidationError(
      'Generation returned an unsupported status',
    );
  }

  if (!Array.isArray(raw.segments)) {
    throw new GenerationValidationError(
      'Generation segments must be an array',
    );
  }

  const segments = raw.segments.map(
    (segment, index) => {
      if (!isRecord(segment)) {
        throw new GenerationValidationError(
          `Invalid generation segment at index ${index}`,
        );
      }

      if (
        typeof segment.content !== 'string' ||
        !segment.content.trim()
      ) {
        throw new GenerationValidationError(
          `Segment ${index} has empty content`,
        );
      }

      const evidenceIds = readStringArray(
        segment.evidenceIds,
        `segments[${index}].evidenceIds`,
      );

      if (
        new Set(evidenceIds).size !== evidenceIds.length
      ) {
        throw new GenerationValidationError(
          `Segment ${index} contains duplicated Evidence IDs`,
        );
      }

      return {
        content: segment.content.trim(),
        evidenceIds,
      };
    },
  );

  const uncertainties = readStringArray(
    raw.uncertainties,
    'uncertainties',
  );

  let clarificationQuestion: string | null;

  if (raw.clarificationQuestion === null) {
    clarificationQuestion = null;
  } else if (
    typeof raw.clarificationQuestion === 'string' &&
    raw.clarificationQuestion.trim()
  ) {
    clarificationQuestion =
      raw.clarificationQuestion.trim();
  } else {
    throw new GenerationValidationError(
      'clarificationQuestion must be a string or null',
    );
  }

  return {
    status: raw.status as GenerationStatus,
    segments,
    uncertainties,
    clarificationQuestion,
  };
}

/**
 * 验证模型返回的 Evidence ID 是否属于本次 AssembledContext。
 */
function validateEvidenceReferences(
  answer: GeneratedAnswer,
  context: AssembledContext,
): void {
  const evidenceMap = new Map(
    context.evidence.map((item) => [
      item.evidenceId,
      item,
    ]),
  );

  const includedEvidenceIds = new Set(
    context.tokenBudget.includedEvidenceIds,
  );

  for (const segment of answer.segments) {
    for (const evidenceId of segment.evidenceIds) {
      if (!includedEvidenceIds.has(evidenceId)) {
        throw new GenerationValidationError(
          `Evidence ID was not included in this context: ${evidenceId}`,
        );
      }

      if (!evidenceMap.has(evidenceId)) {
        throw new GenerationValidationError(
          `Evidence does not exist in AssembledContext: ${evidenceId}`,
        );
      }

      const sources = context.sourceMappings[evidenceId];

      if (!sources || sources.length === 0) {
        throw new GenerationValidationError(
          `Evidence has no source mapping: ${evidenceId}`,
        );
      }
    }
  }
}

/**
 * 根据不同业务状态执行额外约束。
 */
function validateBusinessStatus(
  answer: GeneratedAnswer,
  context: AssembledContext,
): void {
  const allEvidenceIds = new Set(
    answer.segments.flatMap(
      (segment) => segment.evidenceIds,
    ),
  );

  if (answer.status === 'answered') {
    if (answer.segments.length === 0) {
      throw new GenerationValidationError(
        'Answered result must contain at least one segment',
      );
    }

    for (const segment of answer.segments) {
      if (segment.evidenceIds.length === 0) {
        throw new GenerationValidationError(
          'Every answered segment must cite at least one Evidence',
        );
      }
    }

    if (answer.clarificationQuestion !== null) {
      throw new GenerationValidationError(
        'Answered result cannot contain a clarification question',
      );
    }

    /**
     * 如果多版本证据组合因 Token Budget 被整体排除，
     * 模型不能在缺少完整比较材料的情况下给出确定结论。
     */
    const hasIncompleteVersionEvidence =
      context.potentialConflicts.some(
        (conflict) => conflict.omittedByTokenBudget,
      );

    if (hasIncompleteVersionEvidence) {
      throw new GenerationValidationError(
        'Cannot return a definitive answer when version evidence was omitted by token budget',
      );
    }
  }

  if (answer.status === 'insufficient_evidence') {
    if (answer.clarificationQuestion !== null) {
      throw new GenerationValidationError(
        'Insufficient evidence result cannot contain a clarification question',
      );
    }
  }

  if (answer.status === 'conflicting_evidence') {
    if (allEvidenceIds.size < 2) {
      throw new GenerationValidationError(
        'Conflicting evidence result must reference at least two Evidence IDs',
      );
    }

    if (answer.uncertainties.length === 0) {
      throw new GenerationValidationError(
        'Conflicting evidence result must describe its uncertainty',
      );
    }

    if (answer.clarificationQuestion !== null) {
      throw new GenerationValidationError(
        'Conflicting evidence result cannot contain a clarification question',
      );
    }
  }

  if (answer.status === 'clarification_required') {
    if (!answer.clarificationQuestion) {
      throw new GenerationValidationError(
        'Clarification result must contain a question',
      );
    }
  }
}

export function validateGenerationOutput(
  raw: unknown,
  context: AssembledContext,
): GeneratedAnswer {
  const answer = parseAnswer(raw);

  validateEvidenceReferences(
    answer,
    context,
  );

  validateBusinessStatus(
    answer,
    context,
  );

  return answer;
}
