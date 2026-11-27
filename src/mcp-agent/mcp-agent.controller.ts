import { Body, Controller, Get, Post } from '@nestjs/common';
import { McpAgentService } from './mcp-agent.service.js';

@Controller('mcp-agent')
export class McpAgentController {
    constructor(private readonly mcpAgentService: McpAgentService) {}

    // 获取 MCP 服务器提供的工具列表
    @Get('tools')
    listTools() {
        return this.mcpAgentService.listTools();
    }

    // 运行 Agent：模型自主决定调用哪些 MCP 工具
    @Post('run')
    run(@Body() body: { message: string }) {
        return this.mcpAgentService.runAgent(body.message);
    }
}
