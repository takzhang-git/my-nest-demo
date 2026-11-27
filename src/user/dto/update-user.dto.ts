import { z } from 'zod';

/**
 * 更新用户 DTO
 *
 * 所有字段均为可选，只更新传入的字段。
 */
export const UpdateUserSchema = z
  .object({
    email: z.email('邮箱格式不正确').optional(),
    name: z.string().min(1, '姓名不能为空').max(50, '姓名最长 50 个字符').optional(),
    age: z.number().int('年龄必须是整数').min(0, '年龄不能小于 0').max(150, '年龄不能大于 150').optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: '至少需要提供一个要更新的字段',
  });

export type UpdateUserDto = z.infer<typeof UpdateUserSchema>;
