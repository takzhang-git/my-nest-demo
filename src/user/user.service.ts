import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateUserDto, QueryUserDto, UpdateUserDto } from './dto/index.js';

@Injectable()
export class UserService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 创建用户
   */
  async create(dto: CreateUserDto) {
    try {
      const user = await this.prisma.user.create({
        data: {
          email: dto.email,
          name: dto.name,
          age: dto.age,
        },
      });
      return {
        success: true,
        message: `用户 ${user.name} 添加成功`,
        data: user,
      };
    } catch (error) {
      // 邮箱唯一约束冲突
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return {
          success: false,
          message: `邮箱 ${dto.email} 已存在`,
          data: null,
        };
      }
      throw error;
    }
  }

  /**
   * 查询单个用户
   */
  async findOne(id: number) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: { posts: true },
    });

    if (!user) {
      throw new NotFoundException(`用户 ${id} 不存在`);
    }

    return {
      success: true,
      message: `用户 ${id} 查询成功`,
      data: user,
    };
  }

  /**
   * 分页查询用户列表
   */
  async findAll(query: QueryUserDto) {
    const { page, pageSize, name, age, email } = query;

    // 各筛选条件彼此独立，全部为 AND 关系
    const where: Prisma.UserWhereInput = {
      ...(name ? { name: { equals: name, mode: 'insensitive' } } : {}),
      ...(age !== undefined ? { age } : {}),
      ...(email ? { email: { equals: email, mode: 'insensitive' } } : {}),
    };

    const [total, list] = await this.prisma.$transaction([
      this.prisma.user.count({ where }),
      this.prisma.user.findMany({
        where,
        orderBy: { id: 'asc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      success: true,
      message: `用户列表查询成功`,
      data: {
        page,
        pageSize,
        total,
        totalPages: Math.ceil(total / pageSize),
        list,
      },
    };
  }

  /**
   * 更新用户
   */
  async update(id: number, dto: UpdateUserDto) {
    const exists = await this.prisma.user.findUnique({ where: { id } });
    if (!exists) {
      throw new NotFoundException(`用户 ${id} 不存在`);
    }

    try {
      const user = await this.prisma.user.update({
        where: { id },
        data: { ...dto },
      });
      return {
        success: true,
        message: `用户 ${id} 更新成功`,
        data: user,
      };
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        return {
          success: false,
          message: `邮箱 ${dto.email} 已存在`,
          data: null,
        };
      }
      throw error;
    }
  }

  /**
   * 删除用户（其名下文章会级联删除）
   */
  async remove(id: number) {
    const exists = await this.prisma.user.findUnique({ where: { id } });
    if (!exists) {
      throw new NotFoundException(`用户 ${id} 不存在`);
    }

    await this.prisma.user.delete({ where: { id } });

    return {
      success: true,
      message: `用户 ${id} 删除成功`,
      data: null,
    };
  }
}
