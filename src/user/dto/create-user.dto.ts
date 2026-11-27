import { z } from 'zod';

/**
 * 创建用户 DTO
 *
 * 使用 Zod 定义，配合 Nest 的 StandardSchemaValidationPipe 做校验：
 *   @Body({ schema: CreateUserSchema }) dto: CreateUserDto
 */
export const CreateUserSchema = z.object({
  // 邮箱必填且唯一（唯一性在数据库层由 @unique 保证）
  email: z.email('邮箱格式不正确'),
  // 姓名必填
  name: z.string().min(1, '姓名不能为空').max(50, '姓名最长 50 个字符'),
  // 年龄可选，默认 0
  age: z.number().int('年龄必须是整数').min(0, '年龄不能小于 0').max(150, '年龄不能大于 150').optional().default(0),
});

export type CreateUserDto = z.infer<typeof CreateUserSchema>;
