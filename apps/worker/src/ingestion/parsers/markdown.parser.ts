import type {
  DocumentParseInput,
  DocumentParser,
  ParsedBlockInput,
} from '@knowledge-rag/rag-core';

export class MarkdownDocumentParser implements DocumentParser {
  readonly name = 'markdown';
  readonly version = '1.0.0';

  supports(input: {
    originalFilename: string;
    mimeType: string;
  }): boolean {
    return (
      input.mimeType === 'text/markdown' ||
      input.originalFilename.toLowerCase().endsWith('.md') ||
      input.originalFilename.toLowerCase().endsWith('.markdown')
    );
  }

  async parse(
    input: DocumentParseInput,
  ): Promise<ParsedBlockInput[]> {
    const markdown = new TextDecoder().decode(input.buffer);

    const lines = markdown.replace(/\r\n?/g, '\n').split('\n');

    const blocks: ParsedBlockInput[] = [];
    const sectionStack: string[] = [];

    let paragraph: string[] = [];
    let inCodeBlock = false;
    let codeLines: string[] = [];

    const flushParagraph = () => {
      const text = paragraph.join('\n').trim();

      if (text) {
        blocks.push({
          type: 'paragraph',
          text,
          ...(sectionStack.length
            ? { sectionPath: [...sectionStack] }
            : {}),
        });
      }

      paragraph = [];
    };

    for (const line of lines) {
      if (/^\s*```/.test(line)) {
        flushParagraph();

        if (inCodeBlock) {
          blocks.push({
            type: 'code',
            text: codeLines.join('\n'),
            ...(sectionStack.length
              ? { sectionPath: [...sectionStack] }
              : {}),
          });

          codeLines = [];
          inCodeBlock = false;
        } else {
          inCodeBlock = true;
        }

        continue;
      }

      if (inCodeBlock) {
        codeLines.push(line);
        continue;
      }

      const heading = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);

      if (heading) {
        flushParagraph();

        const level = heading[1].length;
        const title = heading[2].trim();

        sectionStack.length = level - 1;
        sectionStack[level - 1] = title;

        blocks.push({
          type: 'heading',
          text: title,
          sectionPath: [...sectionStack],
          structureConfidence: 1,
        });

        continue;
      }

      if (!line.trim()) {
        flushParagraph();
        continue;
      }

      paragraph.push(line);
    }

    if (inCodeBlock && codeLines.length) {
      blocks.push({
        type: 'code',
        text: codeLines.join('\n'),
        ...(sectionStack.length
          ? { sectionPath: [...sectionStack] }
          : {}),
      });
    }

    flushParagraph();

    return blocks;
  }
}