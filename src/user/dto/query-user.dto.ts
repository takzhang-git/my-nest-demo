import { z } from 'zod';

/**
 * 用户列表查询 DTO（分页 + 多维度精确筛选）
 *
 * 各筛选条件彼此独立，可任意组合，之间是 AND 关系：
 *   GET /user?age=30            → 所有 30 岁的用户
 *   GET /user?name=张三          → 所有叫张三的用户
 *   GET /user?email=a@b.com     → 指定邮箱的用户
 *   GET /user?name=张三&age=30   → 既叫张三又 30 岁
 */
export const QueryUserSchema = z.object({
  // 页码，从 1 开始
  page: z.coerce.number().int().min(1, 'page 最小为 1').optional().default(1),
  // 每页条数
  pageSize: z.coerce.number().int().min(1, 'pageSize 最小为 1').max(100, 'pageSize 最大为 100').optional().default(10),
  // 按姓名筛选（精确匹配，忽略大小写）
  name: z.string().min(1, 'name 不能为空字符串').optional(),
  // 按年龄筛选（精确匹配）
  age: z.coerce.number().int('age 必须是整数').min(0, 'age 不能小于 0').optional(),
  // 按邮箱筛选（精确匹配，忽略大小写）
  email: z.email('邮箱格式不正确').optional(),
});

export type QueryUserDto = z.infer<typeof QueryUserSchema>;
