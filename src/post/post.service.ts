import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreatePostDto, QueryPostDto, UpdatePostDto } from './dto/index.js';

@Injectable()
export class PostService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 创建文章
   *
   * 必须传入 authorId，且该作者必须真实存在，否则创建失败。
   */
  async create(dto: CreatePostDto) {
    // 校验作者是否存在
    const author = await this.prisma.user.findUnique({ where: { id: dto.authorId } });
    if (!author) {
      throw new BadRequestException(`作者 ${dto.authorId} 不存在，无法创建文章`);
    }

    const post = await this.prisma.post.create({
      data: {
        title: dto.title,
        content: dto.content,
        date: dto.date ?? new Date(),
        authorId: dto.authorId,
      },
      include: { author: true },
    });

    return {
      success: true,
      message: `文章 ${post.title} 创建成功`,
      data: post,
    };
  }

  /**
   * 查询单篇文章
   */
  async findOne(id: number) {
    const post = await this.prisma.post.findUnique({
      where: { id },
      include: { author: true },
    });

    if (!post) {
      throw new NotFoundException(`文章 ${id} 不存在`);
    }

    return {
      success: true,
      message: `文章 ${id} 查询成功`,
      data: post,
    };
  }

  /**
   * 分页查询文章列表
   */
  async findAll(query: QueryPostDto) {
    const { page, pageSize, keyword, authorId } = query;

    const where: Prisma.PostWhereInput = {
      ...(keyword ? { title: { contains: keyword, mode: 'insensitive' } } : {}),
      ...(authorId ? { authorId } : {}),
    };

    const [total, list] = await this.prisma.$transaction([
      this.prisma.post.count({ where }),
      this.prisma.post.findMany({
        where,
        include: { author: true },
        orderBy: { date: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
    ]);

    return {
      success: true,
      message: `文章列表查询成功`,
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
   * 更新文章
   */
  async update(id: number, dto: UpdatePostDto) {
    const exists = await this.prisma.post.findUnique({ where: { id } });
    if (!exists) {
      throw new NotFoundException(`文章 ${id} 不存在`);
    }

    // 若修改了作者，需要校验新作者是否存在
    if (dto.authorId !== undefined) {
      const author = await this.prisma.user.findUnique({ where: { id: dto.authorId } });
      if (!author) {
        throw new BadRequestException(`作者 ${dto.authorId} 不存在，无法更新文章`);
      }
    }

    const post = await this.prisma.post.update({
      where: { id },
      data: { ...dto },
      include: { author: true },
    });

    return {
      success: true,
      message: `文章 ${id} 更新成功`,
      data: post,
    };
  }

  /**
   * 删除文章
   */
  async remove(id: number) {
    const exists = await this.prisma.post.findUnique({ where: { id } });
    if (!exists) {
      throw new NotFoundException(`文章 ${id} 不存在`);
    }

    await this.prisma.post.delete({ where: { id } });

    return {
      success: true,
      message: `文章 ${id} 删除成功`,
      data: null,
    };
  }
}
