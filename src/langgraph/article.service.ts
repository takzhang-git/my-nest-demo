import { Injectable, OnModuleInit } from '@nestjs/common';
import { ChatOpenAI } from '@langchain/openai';
import {ChatOllama} from '@langchain/ollama';
import { StateGraph, Annotation, MessagesAnnotation, MemorySaver, START, END } from '@langchain/langgraph'
import { config } from '../config.js'
import { SystemMessage, HumanMessage } from '@langchain/core/messages';

// 自定义 state: 定义这个工作流所有节点共享的数据结构
// Annotation.Root 是 LangGraph 中的一个注解，用于定义一个根状态。
// Annotation 是 LangGraph 中的一个注解，用于定义一个状态。
// Annotation<string> 是 LangGraph 中的一个注解，用于定义一个字符串状态。
// Annotation<string[]> 是 LangGraph 中的一个注解，用于定义一个字符串数组状态。

const ArticleState = Annotation.Root({
    // 原始文章，（输入，各节点只读）
    article: Annotation<string>(),
    // 关键词列表，（ extractKeywords写入 ，generateSummary读取，供后续节点使用）
    // reducer 定义了如果这个字段被多次写入，应该如何合并这些写入结果。这里我们选择将所有写入的关键词列表合并成一个总的列表。
    keywords: Annotation<string[]>({
        reducer: (prev, curr) => [...prev, ...curr],
        default: () => [], // 定义默认值为一个空数组，确保在没有写入时也能正常使用
    }),
    // 最终摘要，（ generateSummary 写入，供最终输出）
    summary: Annotation<string>(),
    // 日志，（记录处理过程中的信息）耗时
    log: Annotation<string>({
        reducer: (prev, curr) => prev + '\n' + curr,
        default: () => '',
    }),
})

@Injectable()
export class ArticleService implements OnModuleInit {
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
        // 节点1： 提取关键词
        const extractKeywords = async (state: typeof ArticleState.State) => {
            const t0 = Date.now();
            const res = await llm.invoke([
                new SystemMessage('你是一个专业的文本分析助手，负责从文章中提取关键词。'),
                new HumanMessage(`请从以下文章中提取关键词：\n\n${state.article}\n\n只需要返回关键词列表， 从文章提前4-7个关键词，逗号分隔，不要其他内容。`),
            ])
            const  keywords = (res.content as string).split(/[,，]/).map(k => k.trim()).filter(Boolean);
            // 模拟提取关键词的结果，实际应用中应该根据模型的回答解析出关键词列表
            return { keywords, log: `提取关键词耗时 ${(Date.now() - t0) / 1000} 秒` }
        }
        // 节点2： 生成摘要
        // state.keywords  此时已经包含了 extractKeywords 节点提取的关键词，可以直接在 generateSummary 节点中使用这些关键词来生成摘要
        const generateSummary = async (state: typeof ArticleState.State) => {
            const t0 = Date.now();
            const res = await llm.invoke([
                new SystemMessage('你是一个专业的文本总结助手，负责根据文章内容和关键词生成摘要。'),
                new HumanMessage(`请根据以下文章内容和关键词生成摘要：\n\n文章内容：${state.article}\n\n关键词：${state.keywords.join('、')}\n\n只需要返回摘要内容， 控制在200字以内，不要其他内容。`),
            ])
            // 模拟生成摘要的结果，实际应用中应该根据模型的回答解析出摘要文本
            return { summary: res.content as string, log: `生成摘要耗时 ${(Date.now() - t0) / 1000} 秒` }
        }
        // 创建工作流,添加节点和边
        this.graph = new StateGraph(ArticleState)
            .addNode('extractKeywords', extractKeywords)
            .addNode('generateSummary', generateSummary)
            .addEdge(START, 'extractKeywords')
            .addEdge('extractKeywords', 'generateSummary')
            .addEdge('generateSummary', END)
            .compile()
    }
    // 处理文章 生成摘要和关键词 并返回结果
    async process(article: string) {
        // 这里可以实现文章处理的具体逻辑，比如调用 LLM 进行摘要、提取关键词、生成标题等
        // 下面是一个简单的示例，实际应用中可以根据需求进行扩展和优化

        // this.graph 不是大模型，为什么可以调用invoke方法？
        // this.graph 是一个 StateGraph 实例，StateGraph 是 LangGraph 中的一个类，用于创建工作流。
        // StateGraph 实例可以调用 invoke 方法，invoke 方法会调用工作流中的节点，并返回结果。
        // invoke 方法的参数是一个对象，对象中包含工作流中所有节点的状态。
        // 在这个例子中，invoke 方法的参数是一个对象，对象中包含 article 状态。
        // article 状态是 ArticleState 实例中的一个字段，用于存储文章内容。
        // 因此，this.graph.invoke({ article }) 会调用工作流中的节点，并返回结果。
        // 结果是一个对象，对象中包含 keywords、summary 和 log 字段。
        // keywords 字段是提取关键词的结果，summary 字段是生成摘要的结果，log 字段是处理过程中的日志信息。
        const res = await this.graph.invoke({ article })
        return {
            keywords: res.keywords,
            summary: res.summary,
            log: res.log,
        }
    }

}