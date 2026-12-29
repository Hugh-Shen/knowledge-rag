import { z } from 'zod';

export const RetrievalSearchRequestSchema = z
  .object({
    query: z
      .string()
      .trim()
      .min(1)
      .max(4000),

    /**
     * 可选的业务查询时间。
     *
     * 不传时，API 使用当前时间。
     * 后续可以由 Query Intent 识别组件自动提供。
     */
    asOf: z.iso.datetime({
      offset: true,
    }).optional(),
  })
  .strict();

export type RetrievalSearchRequest = z.infer<
  typeof RetrievalSearchRequestSchema
>;