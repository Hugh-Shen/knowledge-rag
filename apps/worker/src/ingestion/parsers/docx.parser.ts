import mammoth from 'mammoth';

import type {
  DocumentParseInput,
  DocumentParser,
  ParsedBlockInput,
} from '@knowledge-rag/rag-core';

import {
  parseHtmlBlocks,
} from './html.parser.js';

export class DocxDocumentParser implements DocumentParser {
  readonly name = 'mammoth-docx';
  readonly version = '1.0.0';

  supports(input: {
    originalFilename: string;
    mimeType: string;
  }): boolean {
    return (
      input.mimeType ===
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
      input.originalFilename.toLowerCase().endsWith('.docx')
    );
  }

  async parse(
    input: DocumentParseInput,
  ): Promise<ParsedBlockInput[]> {
    const result = await mammoth.convertToHtml({
      buffer: Buffer.from(input.buffer),
    });

    if (!result.value.trim()) {
      throw new Error('DOCX 文件没有可提取的正文内容');
    }

    return parseHtmlBlocks(result.value);
  }
}