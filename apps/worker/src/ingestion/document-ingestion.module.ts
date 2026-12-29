import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

import {
  WorkerConfigModule,
} from '../config/config.module.js';

import {
  WorkerStorageModule,
} from '../storage/storage.module.js';

import {
  DocumentParserRegistry,
} from './document-parser.registry.js';

import {
  DOCUMENT_PARSERS,
} from './ingestion.tokens.js';

import {
  MarkdownDocumentParser,
} from './parsers/markdown.parser.js';

import {
  TextDocumentParser,
} from './parsers/text.parser.js';

import {
  HtmlDocumentParser,
} from './parsers/html.parser.js';

import {
  DocxDocumentParser,
} from './parsers/docx.parser.js';

import {
  PdfDocumentParser,
} from './parsers/pdf.parser.js';

import {
  DocumentIngestionService,
} from './document-ingestion.service.js';

import {
  EmbeddingModule,
} from '../embedding/embedding.module.js';

@Module({
  imports: [
    WorkerConfigModule,
    WorkerStorageModule,
    EmbeddingModule,
  ],

  providers: [
    MarkdownDocumentParser,
    TextDocumentParser,
    HtmlDocumentParser,
    DocxDocumentParser,

    {
      provide: PdfDocumentParser,

      inject: [ConfigService],

      useFactory: (configService: ConfigService) => {
        return new PdfDocumentParser(
          configService.get<string>('DOCLING_BASE_URL'),
        );
      },
    },

    {
      provide: DOCUMENT_PARSERS,

      inject: [
        MarkdownDocumentParser,
        TextDocumentParser,
        HtmlDocumentParser,
        DocxDocumentParser,
        PdfDocumentParser,
      ],

      useFactory: (
        markdown: MarkdownDocumentParser,
        text: TextDocumentParser,
        html: HtmlDocumentParser,
        docx: DocxDocumentParser,
        pdf: PdfDocumentParser,
      ) => [
        markdown,
        text,
        html,
        docx,
        pdf,
      ],
    },

    DocumentParserRegistry,
    DocumentIngestionService,
  ],

  exports: [
    DocumentIngestionService,
  ],
})
export class DocumentIngestionModule {}