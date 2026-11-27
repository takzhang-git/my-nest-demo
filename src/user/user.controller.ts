import { Body, Controller, Delete, Get, Param, Post, Put, Query } from '@nestjs/common';
import { z } from 'zod';
import { CreateUserSchema, QueryUserSchema, UpdateUserSchema } from './dto/index.js';
import type { CreateUserDto, QueryUserDto, UpdateUserDto } from './dto/index.js';
import { UserService } from './user.service.js';

/** 路径参数 id：必须是正整数 */
const IdParamSchema = z.coerce.number().int('id 必须是整数').positive('id 必须大于 0');

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  /**
   * 创建用户
   * POST /user
   */
  @Post('addUser')
  create(@Body({ schema: CreateUserSchema }) dto: CreateUserDto) {
    return this.userService.create(dto);
  }

  /**
   * 用户列表（分页）
   * GET /user?page=1&pageSize=10&keyword=xx
   */
  @Get()
  findAll(@Query({ schema: QueryUserSchema }) query: QueryUserDto) {
    return this.userService.findAll(query);
  }

  /**
   * 查询单个用户
   * GET /user/:id
   */
  @Get(':id')
  findOne(@Param('id', { schema: IdParamSchema }) id: number) {
    return this.userService.findOne(id);
  }

  /**
   * 更新用户
   * PUT /user/:id
   */
  @Put(':id')
  update(
    @Param('id', { schema: IdParamSchema }) id: number,
    @Body({ schema: UpdateUserSchema }) dto: UpdateUserDto,
  ) {
    return this.userService.update(id, dto);
  }

  /**
   * 删除用户
   * DELETE /user/:id
   */
  @Delete(':id')
  remove(@Param('id', { schema: IdParamSchema }) id: number) {
    return this.userService.remove(id);
  }
}
