import { Injectable, OnModuleInit } from '@nestjs/common';
import {ChatOllama} from '@langchain/ollama';
import { StateGraph, Annotation, MessagesAnnotation, MemorySaver, START, END } from '@langchain/langgraph'
import { config } from '../config.js'
import { SystemMessage, HumanMessage, AIMessage } from '@langchain/core/messages';
import {ToolNode} from '@langchain/langgraph/prebuilt'
import { tool} from '@langchain/core/tools'
import {z} from 'zod'


// 工具1 计算器工具， 输入一个数学表达式 输出结果
const calculatorTool = tool(
    async ({ expression }) => {
        // 模拟计算逻辑，实际应用中可以使用 eval 或其他数学计算库
        try {
            const result = Function(`"use strict"; return (${expression})`)();
            return  `计算结果： ${expression} =  ${result}`;
        } catch (e: any ) {
            return `计算错误：${e.message}`
        }
    },
    {
        name: 'calculator',
        description: '一个计算工具，输入一个数学表达式，输出计算结果。例如：{"expression": "2 + 2 * 3"}',
        schema: z.object({
            expression: z.string().describe('一个数学表达式，例如 "2 + 2 * 3"'),
        }),
    }
)   

// 工具2 查询天气的 工具
const weatherTool = tool(
    async ({ city }) => {
        const mock: Record<string, string> = {
            '北京': '晴天，25度',
            '上海': '多云，28度',
            '广州': '雨天，30度',
            '武汉': '阴天，20度',

        }
        return mock[city] ??  `查询结果：${city} 的天气是 ${mock[city] || '未知'}`
    },
    {
        name: 'get_weather',
        description: '一个查询天气的工具，输入城市名称，输出该城市的天气信息。例如：{"city": "北京"}',
        schema: z.object({
            city: z.string().describe('城市名称，例如 "北京"'),
        }),
    }
)
const tools = [calculatorTool, weatherTool];
@Injectable()
export class ReactAgentService implements OnModuleInit {
    private graph: any;
    onModuleInit() {
        // 创建 chatOllama 实例
        const llm = new ChatOllama({
            model: config.ollama.chatModel, // Ollama 模型名称
            temperature: config.ollama.temperature, // 生成文本的随机程度
            baseUrl: config.ollama.host, // Ollama 服务器地址
            think: false, // 是否开启思考模式，开启后模型会先返回一个思考中的消息，等生成完成后再返回最终回答
            numPredict: 512, // 生成文本的最大 token 数量，512 是一个比较合理的值，可以根据需要调整
        });


        //  bindTools ；把工具的 name / description / schema 信息传递给模型，让模型知道有哪些工具可用，以及如何调用这些工具
        // llm 推理的知道 有哪些工具可以调用， 需要的时候 自动生成 tool_calls 来调用工具，拿到工具结果后继续推理生成最终回答
        const llmWithTools = llm.bindTools(tools);

        //  ToolNode： 封装 执行 llm返回的 tool_calls 的逻辑，自动调用对应工具，获取结果，并把结果返回给 llm 继续推理
        const toolNode = new ToolNode(tools)


        const callModel = async (state: typeof MessagesAnnotation.State) => {
            const messages = [
                new SystemMessage(`你是一个专业的 ai 助手，能够使用工具来回答用户的问题, 可用工具：
                    - calculator: 一个计算工具，输入一个数学表达式，输出计算结果。例如：{"expression": "2 + 2 * 3"}
                    - get_weather: 一个查询天气的工具，输入城市名称，输出该城市的天气信息。例如：{"city": "北京"}
                `),
                ...state.messages,
            ]
            const res = await llmWithTools.invoke(messages)
            return { messages: [res] }
        }

        const shouldContinue = (state: typeof MessagesAnnotation.State) => {
            const last  = state.messages.at(-1) as AIMessage
            // 如果模型返回了 tool_calls，说明它还需要继续调用工具，不应该结束对话
            // 有 tool_calls → 继续调用工具 → 继续对话；没有 tool_calls → 结束对话
            return (last.tool_calls?.length ?? 0) > 0 ? 'tools': END 
        }


        // 构建图：START → callModel → shouldContinue → tools / END 定义了整个工作流的逻辑
        this.graph = new StateGraph(MessagesAnnotation)
            .addNode('callModel', callModel)
            .addNode('tools', toolNode)
            .addEdge(START, 'callModel')
            .addConditionalEdges('callModel', shouldContinue, {
                tools: 'tools',
                [END]: END,
            })
            .addEdge('tools', 'callModel') // 工具执行完---回到llm  形成循环
            .compile({checkpointer: new MemorySaver()}) // 启用 MemorySaver 检查点，自动保存和恢复对话上下文

        console.log('ReactAgentService graph 已初始化')
    }

    async chat(threadId: string, message: string) : Promise<string> {
        // 这里可以实现 React Agent 的具体聊天逻辑，调用上面定义的 graph 来处理用户消息，并返回模型回答
        // 下面是一个简单的示例，实际应用中可以根据需求进行扩展和优化
        // 注意：需要在 graph 中正确处理工具调用的循环逻辑，确保模型能够根据工具结果继续推理，直到得到最终回答

        const result = await this.graph.invoke({ messages: [new HumanMessage(message)] }, { 
            configurable: {thread_id:threadId},
            recursionLimit: 10, // 设置递归限制，防止工具调用过多导致死循环
        })
        // console.log('React Agent 最终回答：', result.messages?.[0]?.content)
        return result.messages.at(-1)?.content || '没有回答';

    }




}