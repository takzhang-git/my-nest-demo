import { Controller, Post, Body } from '@nestjs/common';
import { ChainsService } from './chains.service.js';

@Controller('chains')
export class ChainsController {
    constructor(private readonly chainsService: ChainsService) {}
    @Post('polish')
    polish(@Body() body: {article: string}) {
        return this.chainsService.polish(body.article);
    }
    @Post('generate-blog')
    generateBlog(@Body() body: {keywords: string, style: string}) {
        return this.chainsService.generateBlog(body.keywords, body.style);
    }
    @Post('smart-router')
    smartRouter(@Body() body: {question: string}) {
        return this.chainsService.smartRouter(body.question);
    }
}
