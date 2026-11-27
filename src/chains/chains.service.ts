import { Injectable } from '@nestjs/common';
import {ChatOllama} from '@langchain/ollama';
import {config} from '../config.js';
import {HumanMessage, SystemMessage} from '@langchain/core/messages';
import {StringOutputParser} from '@langchain/core/output_parsers';
import {ChatPromptTemplate, PromptTemplate, FewShotPromptTemplate} from '@langchain/core/prompts';
import type { Response } from 'express';
import {RunnableSequence, RunnablePassthrough} from '@langchain/core/runnables';

@Injectable()
export class ChainsService {
    // 创建 chatOllama 实例
    private readonly llm = new ChatOllama({
        model: config.ollama.chatModel,
        temperature: config.ollama.temperature,
        baseUrl: config.ollama.host,
        think: false,
        numPredict: 512,
    });
    // 多步骤链式调用 文章润色
    async polish(article: string) {
        // 分析提示词
        const analysisPrompt = ChatPromptTemplate.fromMessages([
            ['system', '你是一个文章分析助手，只输出问题列表，不要其他的内容'],
            ['human', '分析这篇文章存在的问题：\n{article}']
        ]);
        // 润色提示词
        const polishPrompt = ChatPromptTemplate.fromMessages([
            ['system', '你是一个文章润色助手，根据输出的问题列表对文章进行润色，改进文章的表达、结构、用词等方面，使文章更加流畅、清晰、有吸引力。'],
            ['human', '根据以下分析结果润色这篇文章: {analysis}，文章内容是: {article}']
        ]);
        // analysis chain 分析文章 `
        const analysisChain = analysisPrompt.pipe(this.llm).pipe(new StringOutputParser());
        const polishChain = polishPrompt.pipe(this.llm).pipe(new StringOutputParser());
        // 创建多步骤链式调用
        const fullChain = RunnableSequence.from([
           {article: new RunnablePassthrough(), // 保留原文
            analysis: analysisChain, // 分析文章
           },
           polishChain, // 润色文章
        ]);
        const result = await fullChain.invoke({article});
        return {
            original: article,
            polished: result,
        }
    }
    // 顺序链 博客生成的例子 （关键词--- 大纲---文章---seo标题）
    async generateBlog(keywords: string, style: string) {
        // 三条chain: 顺序执行 上一步输出传给下一步  关键词 -> 大纲 -> 文章 -> SEO标题
        const outlinePrompt = ChatPromptTemplate.fromMessages([
            ['system', '你是一个博客大纲生成助手，根据用户提供的关键词和风格要求生成一篇博客文章的大纲。'],
            ['human', '请根据以下关键词和风格要求生成一篇博客文章的大纲。关键词: {keywords}，风格要求: {style}']
        ]).pipe(this.llm).pipe(new StringOutputParser());

        const articlePrompt = ChatPromptTemplate.fromMessages([
            ['system', '你是一个博客文章生成助手，根据用户提供的博客大纲和风格要求生成一篇博客文章。'],
            ['human', '请根据以下博客大纲和风格要求生成一篇博客文章。博客大纲: {outline}']
        ]).pipe(this.llm).pipe(new StringOutputParser());

        const seoTitlePrompt = ChatPromptTemplate.fromMessages([
            ['system', '你是一个SEO标题生成助手，根据用户提供的博客文章内容和风格要求生成3个SEO标题。'],
            ['human', '请根据以下博客文章内容和风格要求生成3个SEO标题。博客文章内容: {article}']
        ]).pipe(this.llm).pipe(new StringOutputParser());
        
        const outLine = await outlinePrompt.invoke({keywords, style});
        const article = await articlePrompt.invoke({outline: outLine});
        const seoTitle = await seoTitlePrompt.invoke({article});
        return {keywords, style, outline: outLine, article, seoTitle }
    }
    //条件的分支链，智能路由的例子，用户输入一个问题，模型会根据问题的内容和类型来判断应该调用哪个功能模块来处理这个问题，比如翻译、总结、分类等
    async smartRouter(question: string) {
        // 智能理由 用户输入一个问题，模型会根据问题的内容和类型来判断应该调用哪个功能模块来处理这个问题，比如翻译、总结、分类等
        // 第一步分类
        const routerPrompt = ChatPromptTemplate.fromMessages([
            ['system', `分析用户的问题，只输出分类标签：
                技术问题-TECH
                退款问题-REFUND
                订单问题-ORDER
                支付问题-PAYMENT
                账户问题-ACCOUNT
                其他问题-OTHER
            `],
            ['human', '用户的问题: {question}']
        ]).pipe(this.llm).pipe(new StringOutputParser());
        const category = await routerPrompt.invoke({question});
        // 定义不同的处理模块映射
        const systemMap: Record<string, string> = {
            TECH: '你是一个技术支持助手，帮助用户解决技术问题。',
            REFUND: '你是一个客服助手，帮助用户处理退款问题。',
            ORDER: '你是一个订单助手，帮助用户查询和修改订单信息。',
            PAYMENT: '你是一个支付助手，帮助用户处理支付问题。',
            ACCOUNT: '你是一个账户助手，帮助用户管理账户信息。',
            OTHER: '你是一个通用助手，帮助用户解答各种问题。'
        }
        const systemMessage = systemMap[category] || systemMap['OTHER'];
        // 第三步把系统角色信息和用户问题一起传给模型，让模型根据不同的角色信息来生成不同的回答内容
        const answerPrompt = ChatPromptTemplate.fromMessages([
            ['system', systemMessage],
            ['human', '用户的问题: {question}']
        ]).pipe(this.llm).pipe(new StringOutputParser());
        const answer = await answerPrompt.invoke({question});
        return {question, category, answer};
    }
}
