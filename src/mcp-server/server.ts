import {McpServer} from '@modelcontextprotocol/sdk/server/mcp.js';

import {StdioServerTransport} from '@modelcontextprotocol/sdk/server/stdio.js';
import {z} from 'zod';

const server = new McpServer({
    name: 'Example MCP Server',
    version: '1.0.0',
    description: 'An example MCP server implemented in TypeScript',
});
import {handleDatabaseQuery} from './tools/database.tool.js';
import {handleFileOperation} from './tools/file.tool.js';
import {handleWeatherQuery} from './tools/weather.tool.js';

// 工具1： 查询数据库
server.registerTool(
    'queryDatabase',
    {
        description: 'Query the users table for users based on name and limit',
        inputSchema: z.object({
            name: z.string().optional().describe('The name of the user to search for (partial match)'),
            limit: z.number().optional().describe('The maximum number of users to return'),
        }),
    
    },
    async (args) => {
        try {
            const result = await handleDatabaseQuery(args);
            return {content: [{type: 'text', text: result}]};
        } catch (e) {
            console.error('Error handling database query:', e);
            return {content: [{type: 'text', text: 'An error occurred while querying the database.'}]};
        } finally {
            
        }
    }
);
// 工具2： 文件操作
server.registerTool(
    'fileReader',
    {
        description: 'Read a file from the file system',
        inputSchema: z.object({
            filePath: z.string().describe('The path to the file to read'),
        }),
    },
    async (args) => {
        const {filePath} = args;
        try {
            const content = handleFileOperation({operation: 'read', filePath});
            return {content: [{type: 'text', text: content}]};
        } catch (e) {
            console.error('Error handling file operation:', e);
            return {content: [{type: 'text', text: 'An error occurred while reading the file.'}]};
        } finally {
            
        }
    }
);
// 工具3： 天气查询
server.registerTool(
    'getWeather',
    {
        description: 'Get the current weather for a given location',
        inputSchema: z.object({
            location: z.string().describe('The location to get the weather for'),
        }),
    },
    async (args) => {
        const {location} = args;
        try {
            const result = await handleWeatherQuery({location});
            return {content: [{type: 'text', text: result}]};
        } catch (e) {
            console.error('Error handling weather query:', e);
            return {content: [{type: 'text', text: 'An error occurred while getting the weather.'}]};
        } finally {
            
        }
    }
);

// 启动 MCP 服务器
async function startServer() {
    try {
        const transport = new StdioServerTransport();
        await server.connect(transport);
        // 注意：stdio 传输模式下 stdout 是 JSON-RPC 通信通道，
        // 这里只能用 console.error，任何 console.log 都会破坏协议导致客户端解析失败
        console.error('MCP Server is running (stdio transport)');
    } catch (e) {
        console.error('Failed to start MCP Server:', e);
    } finally {

    }
}
startServer().catch(console.error);