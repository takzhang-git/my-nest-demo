import { Injectable, OnModuleInit } from '@nestjs/common';
import {ChatOllama} from '@langchain/ollama'; // ChatOllama 是一个大模型，用于生成文本。ChatOllama 是 LangChain 中的一个类，用于生成文本。
import { StateGraph, Annotation, MessagesAnnotation, MemorySaver, START, END } from '@langchain/langgraph' // StateGraph 是一个状态图，用于创建工作流。StateGraph 是 LangGraph 中的一个类，用于创建工作流。
import { config } from '../config.js';
import { SystemMessage, HumanMessage, AIMessage } from '@langchain/core/messages';
import {ToolNode} from '@langchain/langgraph/prebuilt' // ToolNode 是一个节点，用于调用工具。ToolNode 是 LangGraph 中的一个节点，用于调用工具。
import { tool} from '@langchain/core/tools' // tool 是一个工具，用于调用工具。tool 是 LangChain 中的一个类，用于调用工具。
import {z} from 'zod' // zod 是一个数据验证库，类似于 typescript 的类型系统，但更强大，更灵活，更易于使用。用于验证数据结构，避免数据类型错误。

// 自定义 state: 定义这个工作流所有节点共享的数据结构
const RoutingState = Annotation.Root({
    userInput: Annotation<string>(), // 用户输入
    category: Annotation<string>(),  // classify写入， 路由函数读取
    response: Annotation<string>(),  // 各处理节点计入
}); // RoutingState 是 LangGraph 中的一个注解，用于定义一个状态。

@Injectable()
export class RoutingService implements OnModuleInit {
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

        // 节点1： 分类节点， 根据用户输入，分类为技术、价格、其他
        const classify = async (state: typeof RoutingState.State) => {
            // 调用大模型， 根据用户输入，分类为技术、价格、其他
            const res = await llm.invoke([
                new HumanMessage(`把用户问题分类， 只输出类别名， 不要其他的内容：
                    - technical(技术、编程相关问题)
                    - pricing（价格 费用问题）
                    - general（其他一般性问题）
                    用户问题：${state.userInput}
                `),
            ])
            const category = (res.content as string).trim().toLowerCase()
            const valid = ['technical', 'pricing', 'general'];
            return { category: valid.includes(category) ? category : 'general' }
        }

        // 路由函数 根据 state.category 的值决定下一步执行哪个节点
        const routeByCategory =  (state: typeof RoutingState.State) => state.category; // 路由函数是 LangGraph 中的一个函数，用于根据状态决定下一步执行哪个节点。
        // 处理节点， 根据系统提示，生成回答
        const makeHandler = (systemPrompt: string) => 
            async (state: typeof RoutingState.State) => {
                const res = await llm.invoke([
                    new HumanMessage(`${systemPrompt} /n/n 用户问题：${state.userInput}`),
                ])
                return { response: res.content as string }
        }

        // 节点2： 技术节点， 根据系统提示，生成回答
        const technicalHandler = makeHandler('你是一个技术专家，负责回答技术问题。')
        // 节点3： 价格节点， 根据系统提示，生成回答
        const pricingHandler = makeHandler('你是一个价格专家，负责回答价格问题。')
        // 节点4： 其他节点， 根据系统提示，生成回答
        const generalHandler = makeHandler('你是一个其他专家，负责回答其他问题。')
        // 创建工作流,添加节点和边
        this.graph = new StateGraph(RoutingState)
            .addNode('classify', classify)
            .addNode('technical', technicalHandler)
            .addNode('pricing', pricingHandler)
            .addNode('general', generalHandler)
            .addEdge(START, 'classify')
            .addConditionalEdges('classify', routeByCategory, {
                technical: 'technical',
                pricing: 'pricing',
                general: 'general',
            })
            .addEdge('technical', END)
            .addEdge('pricing', END)
            .addEdge('general', END)
            .compile()
    }

    async routeChat(input: string) {
        const res = await this.graph.invoke({ userInput: input })
        return {
            input,
            category: res.category,
            response: res.response,
        }
    }
}
