import { Injectable } from '@nestjs/common';
import { ChatOllama, OllamaEmbeddings} from '@langchain/ollama';// 聊天Ollama模型和Ollama向量化模型
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';// 递归字符文本分割器
import {Document} from '@langchain/core/documents';// 文档
import {MemoryVectorStore} from '@langchain/classic/vectorstores/memory';// 内存向量存储
import { config } from '../config.js';
import type { Response } from 'express';
import {HumanMessage, SystemMessage} from '@langchain/core/messages';
import {StringOutputParser} from '@langchain/core/output_parsers';
import {ChatPromptTemplate, PromptTemplate, FewShotPromptTemplate} from '@langchain/core/prompts'; // 提示词模板


@Injectable()
export class RagService {
    // 创建 chatOllama 实例
    private readonly llm = new ChatOllama({
        model: config.ollama.chatModel,
        temperature: config.ollama.temperature, // 生成文本的随机程度
        baseUrl: config.ollama.host,
        think: false,
        numPredict: 512, // 生成文本的最大token数量
    });
    // 创建向量化模型
    private embeddings = new OllamaEmbeddings({
        model: config.ollama.embedModel,
        baseUrl: config.ollama.host,
    });
    // 内存向量存储(null 表示未初始化)
    // 当前存在内存里面，实际应该存到数据库中
    private vectorStore: MemoryVectorStore | null = null;
    // 文本数量
    private docCount = 0;

    // 加载文档
    async loadDocuments(documents: { id: string, content: string, source?: string }[]) {
        // 文本拆分
        const splitter = new RecursiveCharacterTextSplitter({
            chunkSize: 500, // 每块最大字符数
            chunkOverlap: 50, // 相邻块重叠 50 个字符
            // 分隔符优先级: 从上到下依次尝试
            separators: [
                '\n\n',
                '\n',
                '。',
                '！',
                '？',
                ' ',// 空格
                '',// 强制按字符数截断，不考虑语义
            ]
        })
        const allDocs: Document[] = [];
        for (const doc of documents) {
            // const docs = await splitter.splitDocuments([new Document({
            //     pageContent: doc.content,
            //     metadata: {
            //         source: doc.source,
            //     },
            // })]);
            const chunks = await splitter.createDocuments(
                [doc.content],
                [{source: doc.source || doc.id, docId: doc.id}]
            )
            allDocs.push(...chunks);
        }
        //内部调用 MemoryVectorStore 转成向量
        // fromDocuments批量向量化所有文档块，存入内存向量库
        this.vectorStore = await MemoryVectorStore.fromDocuments(allDocs, this.embeddings);
        this.docCount = allDocs.length;
        return {
            success: true,
            originalDocs: documents.length,
            totalChunk: allDocs.length,
            message: `加载${documents.length}个文档，共${allDocs.length}个块`
        }
    }
    // 纯向量查询，不使用大模型,直接查看检索的结果
    async search(query: string, topK: number = 5) {
        if (!this.vectorStore) {
            return {
                success: false,
                message: `请先调用 /rag/load 加载文档,文档向量化存储`,
            }
        }
        const results = await this.vectorStore.similaritySearchWithScore(query, topK);
        // similaritySearchWithScore 方法
        // 1.把query 向量化 (调用 embeddings.embedQuery)
        // 2.和向量库里面的所有文档块向量计算余弦相似度，得到相似度得分
        // 3.按照相似度排序，返回 topK 个结果
        return {
            query,
            results: results.map(([doc, score]) => ({
                content: doc.pageContent,
                score: parseFloat(score.toFixed(4)), // 保留4位小数, 分数越接近1相关(0-1)
                source: doc.metadata.source,
                docId: doc.metadata.docId,
            })),
        }
    }

    // 完整的rag问答！使用大模型结合向量检索的结果
    async query(question:string, topK=3) {
        if(!this.vectorStore){
            return {error: '请先调用/rag/load 加载文档，文档向量化存储'}
        }
        // setp1: 检索相关的文档块
        const retrieved = await this.vectorStore.similaritySearchWithScore(question, topK);
        console.log('retrieved.length-----', retrieved.length)
        if(!retrieved.length) {
            return {question, answer: '知识库中没有找到相关的内容', source: []}

        }
        // setp2: 把检索结果 拼成 content 字符串@
        // [1]第一块内容\n\n[2] 第二块内容....
        // 编号 方便模型在回答⑩引用： “根据【1】 。。。 根据【2】”
        const context = retrieved.map(([doc], i)=> `[${i + 1}] ${doc.pageContent}`).join('\n\n')

        // setp3: RAG Prompt : 严格限制模型只能 用参考资料回答 

        const prompt = ChatPromptTemplate.fromMessages([
            ['system', `你是知识库回答助手， 严格基于参考资料回答。
                规则：
                1. 只根据参考资料内容回答，不能使用资料外的知识
                2. 资料中没有相关信息，回答"知识库中暂无相关内容"
                3. 回答简洁准确，使用中文
                参考资料：
                {context}
                `],
                ['human', '{question}']
        ])

        // setp4: 调用模型生成 回答
        const chain = prompt.pipe(this.llm).pipe(new StringOutputParser())
        const answer = await chain.invoke({context, question})

        return {
            question,
            answer,
            sources: retrieved.map(([doc, score])=>({
                content: doc.pageContent,
                source: doc.metadata.source,
                sorce: parseFloat(score.toFixed(4)) // 越高 越相关（0-1）
            }))
        }
    }


    getStatus() {
        return {
            loaded: !!this.vectorStore,
            docCount: this.docCount,
            message: this.vectorStore ? `向量库已加载${this.docCount}个文档`: `向量库未加载,请先加载文档`,
        }
    }
    // 清除向量库
    clearKnowledage() {
        this.vectorStore = null;
        this.docCount = 0;
        return {success: true, message: '知识库已经清空'}
    }
}
