import { Controller, Post, Body, Get, Delete } from '@nestjs/common';
import { RagService } from './rag.service.js';

@Controller('rag')
export class RagController {
    constructor(private readonly ragService: RagService) {}
    // 加载文档
    @Post('load')
    loadDocuments(@Body() body: { documents: { id: string, content: string, source?: string }[] }) {
        return this.ragService.loadDocuments(body.documents);
    }
    @Get('status')
    getStatus() {
        return this.ragService.getStatus();
    }
    // 纯向量查询，不使用大模型,直接查看检索的结果
    @Post('search')
    search(@Body() body: { query: string, topK?: number }) {
        return this.ragService.search(body.query, body.topK || 5);
    }
    // 使用大模型结合向量检索的结果 rag 检索
    @Post('query')
    ragQuery(@Body() body: { question: string, topK?: number }) {
        return this.ragService.query(body.question, body.topK || 5);
    }
    // 清除向量库
    @Delete('clear')
    clearKnowledage() {
        return this.ragService.clearKnowledage();
    }
}
