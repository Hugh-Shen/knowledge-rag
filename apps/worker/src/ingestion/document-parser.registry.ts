import {
  Inject,
  Injectable,
  UnsupportedMediaTypeException,
} from '@nestjs/common';

import type {
  DocumentParseInput,
  DocumentParser,
  ParsedBlockInput,
} from '@knowledge-rag/rag-core';

import {
  DOCUMENT_PARSERS,
} from './ingestion.tokens.js';

@Injectable()
export class DocumentParserRegistry {
  constructor(
    @Inject(DOCUMENT_PARSERS)
    private readonly parsers: DocumentParser[],
  ) {}

  async parse(
    input: DocumentParseInput,
  ): Promise<{
    blocks: ParsedBlockInput[];
    parserName: string;
    parserVersion: string;
  }> {
    const parser = this.parsers.find((item) =>
      item.supports({
        originalFilename: input.originalFilename,
        mimeType: input.mimeType,
      }),
    );

    if (!parser) {
      throw new UnsupportedMediaTypeException(
        `Unsupported document format: ${input.originalFilename}`,
      );
    }

    const blocks = await parser.parse(input);

    if (!blocks.length) {
      throw new Error(
        'Parser 没有提取到任何有效文本 Block',
      );
    }

    return {
      blocks,
      parserName: parser.name,
      parserVersion: parser.version,
    };
  }
}