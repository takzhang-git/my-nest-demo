import { Injectable, OnModuleInit } from '@nestjs/common';
import { ChatOpenAI } from '@langchain/openai';
import {ChatOllama} from '@langchain/ollama';
import { StateGraph, Annotation, MessagesAnnotation, MemorySaver, START, END } from '@langchain/langgraph'
import { config } from '../config.js';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';


@Injectable()
export class LanggraphService implements OnModuleInit {
    private simpleGraph: any;
    private memoryGraph: any;

    onModuleInit() {
        // 创建 chatOllama 实例
        const llm = new ChatOllama({
            model: config.ollama.chatModel, // Ollama 模型名称
            temperature: config.ollama.temperature, // 生成文本的随机程度
            baseUrl: config.ollama.host, // Ollama 服务器地址
            think: false, // 是否开启思考模式，开启后模型会先返回一个思考中的消息，等生成完成后再返回最终回答
            numPredict: 512, // 生成文本的最大 token 数量，512 是一个比较合理的值，可以根据需要调整
        }); 
        // 工作流1：无记忆简单问答 每次调用 invoke 都是全新的对话，没有上下文记忆
        const callModel = async (state: typeof MessagesAnnotation.State) => {
            const res = await llm.invoke(state.messages)
            // 直接返回模型回答，不需要更新状态，因为没有上下文记忆
            return  { messages: [res] }
        }
        // 创建工作流,添加节点和边
        this.simpleGraph = new StateGraph(MessagesAnnotation)
        .addNode('callModel',  callModel )
        .addEdge(START, 'callModel')
        .addEdge('callModel', END)
        .compile()

        // 工作流2：有记忆简单问答 --多轮对话 MemorySaver 会自动将对话记录保存在内存中，并在下一次调用时恢复上下文
        const callModelWithMemory = async (state: typeof MessagesAnnotation.State) => {
            const messages = [
                new SystemMessage('你是专业的 ai 助手 ，回答简洁清晰, 请记住之前的对话内容。'),
                ...state.messages,
            ]
            const res = await llm.invoke(messages)
            // 将模型回答保存到内存中，供下一轮对话使用
            return { messages: [res] }
        }

        this.memoryGraph = new StateGraph(MessagesAnnotation)
        .addNode('callModel',  callModelWithMemory )
        .addEdge(START, 'callModel')
        .addEdge('callModel', END) // 也可以选择结束对话
        .compile({checkpointer: new MemorySaver()}) // 启用 MemorySaver 检查点，自动保存和恢复对话上下文
    }

    async simpleChat(message: string): Promise<string> {
        const res = await this.simpleGraph.invoke({ messages: [new SystemMessage('你是专业的 ai 助手 ，回答简洁清晰'), new HumanMessage(message)] })
        return res.messages[2]?.content as string || '系统繁忙，请稍后再试'
    }
    
    
    
    
    
    
    
    
    // 工作流2：有记忆简单问答 --多轮对话 MemorySaver 会自动将对话记录保存在内存中，并在下一次调用时恢复上下文
    async memoryChat(threadId: string, message: string): Promise<string> {
        // MemorySaver 会自动将对话记录保存在内存中，并在下一次调用时恢复上下文
        const res = await this.memoryGraph.invoke(
            { messages: [new HumanMessage(message)] },
            { configurable: {thread_id: threadId } } // 每个 threadId 对应一个独立的对话上下文
        )
        console.log('LLM 返回的完整消息对象：', res.messages);
        return res.messages.at(-1)?.content || '没有回答'; // 返回最后一条消息的内容作为回答

    }
    // 获取对话历史
    async getHistory(threadId: string) {
        // 直接从 MemorySaver 中获取对话历史
        const state = await this.memoryGraph.getState({
            configurable: { thread_id: threadId },
        });

        return (state.values.messages ?? []).map((msg: any) => ({
            role: msg._getType?.() === 'human' ? 'user' : 'assistant',
            content: msg.content,
        }))

    }
}
