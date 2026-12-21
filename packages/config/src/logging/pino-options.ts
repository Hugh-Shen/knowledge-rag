import { randomUUID } from 'node:crypto';
import type { Params } from 'nestjs-pino';

export type LogLevel = 'error' | 'warn' | 'info' | 'debug';

export function createPinoOptions(
  environment: string,
  logLevel: LogLevel,
): Params {
  const isProduction = environment === 'production';

  return {
    pinoHttp: {
      // 由统一环境变量控制日志级别。
      level: logLevel,

      // 优先接受合法的上游 requestId，否则由当前服务生成。
      genReqId(req) {
        const incomingId = req.headers['x-request-id'];

        if (
          typeof incomingId === 'string' &&
          incomingId.length <= 128 &&
          /^[a-zA-Z0-9._:-]+$/.test(incomingId)
        ) {
          return incomingId;
        }

        return randomUUID();
      },

      // 只保留排查问题需要的请求字段。
      serializers: {
        req(req) {
          return {
            id: req.id,
            method: req.method,
            url: req.url,
          };
        },
        res(res) {
          return {
            statusCode: res.statusCode,
          };
        },
      },

      // 避免认证凭证、Cookie 等敏感数据进入日志。
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'req.headers["x-api-key"]',
        ],
        censor: '[REDACTED]',
      },

      // 本地开发输出易读文本，生产环境输出标准 JSON。
      ...(isProduction
        ? {}
        : {
            transport: {
              target: 'pino-pretty',
              options: {
                colorize: true,
                singleLine: true,
                translateTime: 'SYS:standard',
              },
            },
          }),

      // 健康检查会被基础设施频繁调用，不记录为普通 HTTP 请求日志。
      autoLogging: {
        ignore: (req) => req.url?.startsWith('/health') ?? false,
      },
    },
  };
}