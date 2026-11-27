import { z } from 'zod';

/**
 * 文章列表查询 DTO（分页 + 标题关键字 + 作者过滤）
 */
export const QueryPostSchema = z.object({
  page: z.coerce.number().int().min(1, 'page 最小为 1').optional().default(1),
  pageSize: z.coerce.number().int().min(1, 'pageSize 最小为 1').max(100, 'pageSize 最大为 100').optional().default(10),
  // 标题关键字
  keyword: z.string().optional(),
  // 按作者 id 过滤
  authorId: z.coerce.number().int('作者 id 必须是整数').positive('作者 id 必须大于 0').optional(),
});

export type QueryPostDto = z.infer<typeof QueryPostSchema>;
