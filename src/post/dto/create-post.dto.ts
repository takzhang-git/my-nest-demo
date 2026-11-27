import { z } from 'zod';

/**
 * 创建文章 DTO
 *
 * authorId 为必填的正整数：没有作者 id 无法创建文章。
 */
export const CreatePostSchema = z.object({
  // 标题必填
  title: z.string().min(1, '标题不能为空').max(200, '标题最长 200 个字符'),
  // 内容必填
  content: z.string().min(1, '内容不能为空'),
  // 发布日期，可选，默认取当前时间
  date: z.coerce.date().optional(),
  // 作者 id：关联 users.id，必填且必须为正整数
  authorId: z.coerce
    .number({ message: '作者 id 不能为空' })
    .int('作者 id 必须是整数')
    .positive('作者 id 必须大于 0'),
});

export type CreatePostDto = z.infer<typeof CreatePostSchema>;
