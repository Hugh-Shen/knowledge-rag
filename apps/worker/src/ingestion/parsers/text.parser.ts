import type {
  DocumentParseInput,
  DocumentParser,
  ParsedBlockInput,
} from '@knowledge-rag/rag-core';

const TEXT_HEADING_PATTERNS = [
  /^第[一二三四五六七八九十百千万\d]+[章节篇部]\s*.+$/,
  /^[一二三四五六七八九十]+[、.．]\s*.+$/,
  /^\d+(?:\.\d+){0,3}\s+.+$/,
];

function isPossibleHeading(line: string): boolean {
  return (
    line.length <= 100 &&
    TEXT_HEADING_PATTERNS.some((pattern) =>
      pattern.test(line.trim()),
    )
  );
}

export class TextDocumentParser implements DocumentParser {
  readonly name = 'plain-text';
  readonly version = '1.0.0';

  supports(input: {
    originalFilename: string;
    mimeType: string;
  }): boolean {
    return (
      input.mimeType === 'text/plain' ||
      input.originalFilename.toLowerCase().endsWith('.txt')
    );
  }

  async parse(
    input: DocumentParseInput,
  ): Promise<ParsedBlockInput[]> {
    const text = new TextDecoder().decode(input.buffer)
      .replace(/\r\n?/g, '\n');

    const lines = text.split('\n');

    const blocks: ParsedBlockInput[] = [];
    const sectionStack: string[] = [];

    let paragraph: string[] = [];

    const flushParagraph = () => {
      const content = paragraph.join('\n').trim();

      if (content) {
        blocks.push({
          type: 'paragraph',
          text: content,
          ...(sectionStack.length
            ? {
                sectionPath: [...sectionStack],
                structureConfidence: 0.7,
              }
            : {}),
        });
      }

      paragraph = [];
    };

    for (const line of lines) {
      const normalized = line.trim();

      if (!normalized) {
        flushParagraph();
        continue;
      }

      if (isPossibleHeading(normalized)) {
        flushParagraph();

        sectionStack.length = 0;
        sectionStack.push(normalized);

        blocks.push({
          type: 'heading',
          text: normalized,
          sectionPath: [...sectionStack],
          structureConfidence: 0.7,
        });

        continue;
      }

      paragraph.push(line);
    }

    flushParagraph();

    return blocks;
  }
}