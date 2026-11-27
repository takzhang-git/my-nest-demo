import { z } from 'zod';

/**
 * 更新文章 DTO
 *
 * 所有字段可选；authorId 若传入则同样必须是正整数。
 */
export const UpdatePostSchema = z
  .object({
    title: z.string().min(1, '标题不能为空').max(200, '标题最长 200 个字符').optional(),
    content: z.string().min(1, '内容不能为空').optional(),
    date: z.coerce.date().optional(),
    authorId: z.coerce.number().int('作者 id 必须是整数').positive('作者 id 必须大于 0').optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: '至少需要提供一个要更新的字段',
  });

export type UpdatePostDto = z.infer<typeof UpdatePostSchema>;
