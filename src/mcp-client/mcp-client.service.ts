import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import {Client} from '@modelcontextprotocol/sdk/client';
import {StdioClientTransport} from '@modelcontextprotocol/sdk/client/stdio.js';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import 'dotenv/config';

// src/mcp-client/ 或 dist/mcp-client/ 都往上两级就是项目根目录
const projectRoot = resolve(import.meta.dirname, '../..');
// 优先跑编译产物（生产环境 tsx 可能没装），没有再回退到 tsx 直接跑 TS 源码
const compiledServer = resolve(projectRoot, 'dist/mcp-server/server.js');
const sourceServer = resolve(projectRoot, 'src/mcp-server/server.ts');
const useCompiled = existsSync(compiledServer);

@Injectable()
export class McpClientService implements OnModuleInit, OnModuleDestroy {
    private client: Client;
    private transport: StdioClientTransport;
    // 模块初始化时创建MCP客户端连接
    async onModuleInit() {
        this.client = new Client({
            name: 'MCP Client',
            version: '1.0.0',
            description: 'An example MCP client implemented in TypeScript',
        });
        // stdio 模式：适用于与独立的MCP服务器进程通信（子进程）
        // 用 node --import tsx 启动 TS 入口，避免 Windows 下 npx/ts-node.cmd 的 spawn 问题
        this.transport = new StdioClientTransport({
            command: process.execPath,
            args: useCompiled
                ? [compiledServer]
                : ['--import', 'tsx', sourceServer],
            cwd: projectRoot,
            env: {
                ...process.env,
            } as Record<string, string>,
            // 把子进程 stderr 接出来，方便排查 MCP 服务器的报错
            stderr: 'pipe',
        });
        this.transport.stderr?.on('data', (chunk) => {
            console.error('[MCP Server stderr]', chunk.toString().trimEnd());
        });
        await this.client.connect(this.transport);
        // 这里可以添加初始化MCP服务器连接的逻辑
        console.log(`Successfully connected to MCP Server (${useCompiled ? compiledServer : sourceServer})`);
    }
    async listTools() {
        // 这里可以添加调用MCP服务器的逻辑，获取工具列表并返回
        const response = await this.client.listTools();
        return response.tools.map((tool) => ({
            name: tool.name,
            description: tool.description,
            inputSchema: tool.inputSchema,
        }));
    }
    async callTool(toolName: string, args: Record<string, any>) {
        const response = await this.client.callTool({
            name: toolName,
            arguments: args,
        });
        // mcp 响应里面的 content 是一个数组，包含了工具调用的结果，可以根据需要进行处理
        return {
            toolName,
            isError: response.isError,
            content: response
        }
    }
    async onModuleDestroy() {
        await this.client.close();
        // 这里可以添加清理MCP服务器连接的逻辑
        console.log('MCP Client Service destroyed');
    }
}
