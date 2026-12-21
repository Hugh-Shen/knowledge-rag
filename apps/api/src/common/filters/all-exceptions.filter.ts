import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';

import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';
import { ApiErrorSchema } from '@knowledge-rag/contracts';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(private readonly logger: PinoLogger) {
    this.logger.setContext(AllExceptionsFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();

    const isHttpException = exception instanceof HttpException;

    const statusCode = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse = isHttpException
      ? exception.getResponse()
      : undefined;

    // Terminus 的健康检查有自己的响应结构。
    // 不能把数据库、Redis 的健康详情转换成普通 ApiError。
    const isHealthCheck =
      request.path.startsWith('/health/') &&
      isHttpException &&
      typeof exceptionResponse === 'object' &&
      exceptionResponse !== null;

    if (isHealthCheck) {
      response.status(statusCode).json(exceptionResponse);
      return;
    }

    const requestId = request.id?.toString();

    const message = this.getMessage(
      isHttpException ? exception : undefined,
    );

    const statusName = HttpStatus[statusCode];

    const error = ApiErrorSchema.parse({
      statusCode,
      code:
        statusCode >= 500
          ? 'INTERNAL_SERVER_ERROR'
          : typeof statusName === 'string'
            ? statusName
            : 'HTTP_ERROR',
      message,
      ...(requestId ? { requestId } : {}),
    });

    const logContext = {
      requestId,
      method: request.method,
      path: request.url,
      statusCode,
      err: exception,
    };

    if (statusCode >= 500) {
      this.logger.error(logContext, 'HTTP request failed');
    } else {
      this.logger.warn(logContext, 'HTTP request rejected');
    }

    if (response.headersSent) {
      return;
    }

    response.status(statusCode).json(error);
  }

  private getMessage(exception?: HttpException): string {
    if (!exception) {
      // 5xx 不向客户端泄漏内部异常信息。
      return 'Internal server error';
    }

    const payload = exception.getResponse();

    if (typeof payload === 'string') {
      return payload;
    }

    if (typeof payload === 'object' && payload !== null) {
      const detail = (payload as { message?: unknown }).message;

      if (typeof detail === 'string' && detail.length > 0) {
        return detail;
      }

      if (Array.isArray(detail)) {
        const messages = detail.filter(
          (item): item is string => typeof item === 'string',
        );

        if (messages.length > 0) {
          return messages.join('; ');
        }
      }
    }

    return exception.message || 'Request failed';
  }
}