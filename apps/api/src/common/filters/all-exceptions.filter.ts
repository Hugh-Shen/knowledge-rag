import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { PinoLogger } from 'nestjs-pino';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  constructor(
    private readonly logger: PinoLogger,
  ) {
    this.logger.setContext(AllExceptionsFilter.name);
  }

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();

    const request = ctx.getRequest<Request>();
    const response = ctx.getResponse<Response>();

    const isHttpException = exception instanceof HttpException;

    const statusCode = isHttpException
      ? exception.getStatus()
      : HttpStatus.INTERNAL_SERVER_ERROR;

    const exceptionResponse = isHttpException
      ? exception.getResponse()
      : undefined;

    const message =
      typeof exceptionResponse === 'string'
        ? exceptionResponse
        : isHttpException
          ? exception.message
          : 'Internal server error';

    const requestId = request.id?.toString() ?? 'unknown';

    const errorCode =
      statusCode >= 500
        ? 'INTERNAL_SERVER_ERROR'
        : HttpStatus[statusCode] ?? 'HTTP_ERROR';

    const logContext = {
      requestId,
      method: request.method,
      path: request.url,
      statusCode,
      err: exception,
    };

    // 4xx 是调用方错误，5xx 是服务端错误。
    if (statusCode >= 500) {
      this.logger.error(logContext, 'HTTP request failed');
    } else {
      this.logger.warn(logContext, 'HTTP request rejected');
    }

    response.status(statusCode).json({
      statusCode,
      code: errorCode,
      message,
      requestId,
      timestamp: new Date().toISOString(),
      path: request.url,
    });
  }
}