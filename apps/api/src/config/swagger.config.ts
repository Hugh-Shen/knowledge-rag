import { INestApplication } from '@nestjs/common';
import {
  DocumentBuilder,
  SwaggerModule,
} from '@nestjs/swagger';

/**
 * 初始化 API Swagger 文档。
 *
 * 仅在非生产环境注册 Swagger 路由。
 */
export function setupSwagger(
  app: INestApplication,
  environment: string,
): void {
  if (environment === 'production') {
    return;
  }

  const swaggerConfig = new DocumentBuilder()
    .setTitle('Knowledge RAG API')
    .setDescription(
      'Enterprise Knowledge Base RAG Backend API',
    )
    .setVersion('1.0.0')
    .build();

  const document = SwaggerModule.createDocument(
    app,
    swaggerConfig,
  );

  SwaggerModule.setup('docs', app, document);
}