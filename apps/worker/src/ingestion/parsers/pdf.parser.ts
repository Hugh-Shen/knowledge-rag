import type {
  DocumentParseInput,
  DocumentParser,
  ParsedBlockInput,
} from '@knowledge-rag/rag-core';

import {
  MarkdownDocumentParser,
} from './markdown.parser.js';

export class PdfDocumentParser implements DocumentParser {
  readonly name = 'docling-pdf';
  readonly version = '1.0.0';

  constructor(
    private readonly baseUrl?: string,
  ) {}

  supports(input: {
    originalFilename: string;
    mimeType: string;
  }): boolean {
    return (
      input.mimeType === 'application/pdf' ||
      input.originalFilename.toLowerCase().endsWith('.pdf')
    );
  }

  async parse(
    input: DocumentParseInput,
  ): Promise<ParsedBlockInput[]> {
    if (!this.baseUrl) {
      throw new Error(
        'PDF Parser 未配置 DOCLING_BASE_URL',
      );
    }

    const formData = new FormData();

    formData.append(
      'files',
      new File(
        [Buffer.from(input.buffer)],
        input.originalFilename,
        { type: 'application/pdf' },
      ),
    );

    const response = await fetch(
      `${this.baseUrl.replace(/\/$/, '')}/v1/convert/file`,
      {
        method: 'POST',
        body: formData,
        signal: AbortSignal.timeout(120_000),
      },
    );

    if (!response.ok) {
      throw new Error(
        `Docling Parser Service failed: HTTP ${response.status}`,
      );
    }

    const result = await response.json() as {
      document?: {
        md_content?: string;
      };
    };

    const markdown = result.document?.md_content;

    if (!markdown?.trim()) {
      throw new Error(
        'Docling 没有返回有效的 Markdown 文档内容',
      );
    }

    const markdownParser = new MarkdownDocumentParser();

    return markdownParser.parse({
      ...input,
      mimeType: 'text/markdown',
      buffer: Buffer.from(markdown, 'utf8'),
    });
  }
}