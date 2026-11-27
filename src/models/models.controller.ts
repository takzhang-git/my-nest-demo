import { Controller, Post, Body, BadRequestException, Res } from '@nestjs/common';
import { ModelsService } from './models.service.js';
import type { Response } from 'express';

@Controller('models')
export class ModelsController {
    constructor(private readonly modelsService: ModelsService) {}
    @Post('chat')
    chat(@Body() body: { message: string }) {
        if (!body?.message) {
            throw new BadRequestException('message 不能为空');
        }
        return this.modelsService.baseChat(body.message);
    }
    @Post('chat-system')
    // 同时兼容 syeterm（历史拼写）与 system（正确拼写）
    chatSystem(@Body() body: { syeterm?: string; system?: string; message: string }) {
        if (!body?.message) {
            throw new BadRequestException('message 不能为空');
        }
        const system = body.system ?? body.syeterm;
        return this.modelsService.baseChatSystem(system, body.message);
    }
    @Post('chat-stream')
    chatStream(@Body() {message}: {message: string}, @Res() res: Response) {
        return this.modelsService.baseChatStream({message}, res);
    }
    @Post('chat-parser')
    chatWithParser(@Body() {message}: {message: string}) {
        return this.modelsService.baseChatWithParser(message);
    }
}
