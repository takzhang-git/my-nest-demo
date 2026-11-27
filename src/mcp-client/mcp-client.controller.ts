import { Body, Controller, Get, Post } from '@nestjs/common';
import { McpClientService } from './mcp-client.service.js';
@Controller('mcp-client')
export class McpClientController {
    constructor(private readonly mcpClientService: McpClientService) {}
    // 获取工具列表
    @Get('tools')
    async listTools() {
        return this.mcpClientService.listTools();
    }
    // 调用工具
    @Post('call-tool')
    async callTool(@Body() body: { toolName: string, args: Record<string, any> }) {
        return this.mcpClientService.callTool(body.toolName, body.args);
    }
}
