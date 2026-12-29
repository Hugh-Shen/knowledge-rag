import { load } from 'cheerio';

import type {
  DocumentParseInput,
  DocumentParser,
  ParsedBlockInput,
} from '@knowledge-rag/rag-core';

export function parseHtmlBlocks(
  html: string,
): ParsedBlockInput[] {
  const $ = load(html);

  $('script, style, noscript, nav, footer, header, aside').remove();

  const blocks: ParsedBlockInput[] = [];
  const sectionStack: string[] = [];

  $('body')
    .find('h1, h2, h3, h4, h5, h6, p, li, pre, blockquote')
    .each((_, element) => {
      const node = $(element);
      const tag = element.tagName.toLowerCase();

      const text = node.text()
        .replace(/\s+/g, ' ')
        .trim();

      if (!text) {
        return;
      }

      const heading = /^h([1-6])$/.exec(tag);

      if (heading) {
        const level = Number(heading[1]);

        sectionStack.length = level - 1;
        sectionStack[level - 1] = text;

        blocks.push({
          type: 'heading',
          text,
          sectionPath: [...sectionStack],
          structureConfidence: 0.95,
        });

        return;
      }

      if (tag === 'pre') {
        blocks.push({
          type: 'code',
          text: node.text().trim(),
          ...(sectionStack.length
            ? { sectionPath: [...sectionStack] }
            : {}),
        });

        return;
      }

      if (tag === 'li') {
        // 避免列表项中嵌套列表产生重复文本。
        if (node.parents('li').length > 0) {
          return;
        }

        blocks.push({
          type: 'list',
          text,
          ...(sectionStack.length
            ? { sectionPath: [...sectionStack] }
            : {}),
        });

        return;
      }

      if (tag === 'blockquote') {
        blocks.push({
          type: 'quote',
          text,
          ...(sectionStack.length
            ? { sectionPath: [...sectionStack] }
            : {}),
        });

        return;
      }

      blocks.push({
        type: 'paragraph',
        text,
        ...(sectionStack.length
          ? { sectionPath: [...sectionStack] }
          : {}),
      });
    });

  return blocks;
}

export class HtmlDocumentParser implements DocumentParser {
  readonly name = 'html';
  readonly version = '1.0.0';

  supports(input: {
    originalFilename: string;
    mimeType: string;
  }): boolean {
    return (
      input.mimeType === 'text/html' ||
      input.originalFilename.toLowerCase().endsWith('.html') ||
      input.originalFilename.toLowerCase().endsWith('.htm')
    );
  }

  async parse(
    input: DocumentParseInput,
  ): Promise<ParsedBlockInput[]> {
    return parseHtmlBlocks(
      new TextDecoder().decode(input.buffer),
    );
  }
}