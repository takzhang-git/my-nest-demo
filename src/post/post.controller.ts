import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { CreatePostSchema, QueryPostSchema, UpdatePostSchema } from './dto/index.js';
import type { CreatePostDto, QueryPostDto, UpdatePostDto } from './dto/index.js';
import { PostService } from './post.service.js';

/** 路径参数 id：必须是正整数 */
const IdParamSchema = z.coerce.number().int('id 必须是整数').positive('id 必须大于 0');

@Controller('post')
export class PostController {
  constructor(private readonly postService: PostService) {}

  /**
   * 创建文章（authorId 必填）
   * POST /post
   */
  @Post()
  create(@Body({ schema: CreatePostSchema }) dto: CreatePostDto) {
    return this.postService.create(dto);
  }

  /**
   * 文章列表（分页）
   * GET /post?page=1&pageSize=10&keyword=xx&authorId=1
   */
  @Get()
  findAll(@Query({ schema: QueryPostSchema }) query: QueryPostDto) {
    return this.postService.findAll(query);
  }

  /**
   * 查询单篇文章
   * GET /post/:id
   */
  @Get(':id')
  findOne(@Param('id', { schema: IdParamSchema }) id: number) {
    return this.postService.findOne(id);
  }

  /**
   * 更新文章
   * PUT /post/:id
   */
  @Put(':id')
  update(
    @Param('id', { schema: IdParamSchema }) id: number,
    @Body({ schema: UpdatePostSchema }) dto: UpdatePostDto,
  ) {
    return this.postService.update(id, dto);
  }

  /**
   * 删除文章
   * DELETE /post/:id
   */
  @Delete(':id')
  remove(@Param('id', { schema: IdParamSchema }) id: number) {
    return this.postService.remove(id);
  }
}
