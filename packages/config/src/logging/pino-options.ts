import { randomUUID } from 'node:crypto';
import type { Params } from 'nestjs-pino';

export function createPinoOptions(
  environment: string,
): Params {
  const isProduction = environment === 'production';

  return {
    pinoHttp: {
      level: isProduction ? 'info' : 'debug',

      // 接受符合要求的外部 requestId，否则由服务端生成。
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

      // 让请求日志和响应日志保持精简。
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

      // 不允许敏感请求头进入日志。
      redact: {
        paths: [
          'req.headers.authorization',
          'req.headers.cookie',
          'req.headers["x-api-key"]',
        ],
        censor: '[REDACTED]',
      },

      // 开发环境美化输出，生产环境输出标准 JSON。
      // 生产环境通过展开语法省略 transport，避免在 exactOptionalPropertyTypes 下显式传入 undefined。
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

      // 不记录健康检查的高频请求。
      autoLogging: {
        ignore: (req) => req.url?.startsWith('/health') ?? false,
      },
    },
  };
}