import {
  BadRequestException,
  type PipeTransform,
} from '@nestjs/common';

import { z } from 'zod';

/**
 * 将 Zod Schema 接入 NestJS 请求生命周期。
 */
export class ZodValidationPipe<
  TSchema extends z.ZodType,
> implements PipeTransform {
  constructor(
    private readonly schema: TSchema,
  ) {}

  transform(value: unknown): z.output<TSchema> {
    const result = this.schema.safeParse(value);

    if (!result.success) {
      throw new BadRequestException({
        code: 'VALIDATION_ERROR',
        message: '请求参数不合法',
      });
    }

    return result.data;
  }
}