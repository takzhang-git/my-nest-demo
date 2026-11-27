import { Injectable } from '@nestjs/common';
import { ChatOllama } from '@langchain/ollama';
import { config } from '../config.js';
import type { Response } from 'express';
import {HumanMessage, SystemMessage} from '@langchain/core/messages';
import {StringOutputParser} from '@langchain/core/output_parsers';
import {ChatPromptTemplate, PromptTemplate, FewShotPromptTemplate} from '@langchain/core/prompts'; // 提示词模板

@Injectable()
export class PromptsService {
    // 创建 chatOllama 实例
    private readonly llm = new ChatOllama({
        model: config.ollama.chatModel,
        temperature: config.ollama.temperature, // 生成文本的随机程度
        baseUrl: config.ollama.host,
        think: false,
        numPredict: 512, // 生成文本的最大token数量
    });
    // 多消息对话模板
    async translate(text: string, targetLanguage: string) {
        // 创建提示词模板, fromMessages 接受一个消息数组，每个消息由一个角色（system、user、assistant）和内容组成，模板中可以使用占位符 {text} 和 {targetLanguage} 来动态替换用户输入的文本和目标语言
        const prompt = ChatPromptTemplate.fromMessages([
            // new SystemMessage(`You are a helpful assistant that translates text from English to ${targetLanguage}.`),
            // new HumanMessage(`Translate the following text: ${text}`),
            ['system', '你是一个翻译助手，只输出翻译结果，帮助用户将文本翻译成指定的语言'],
            ['user', '请将以下文本翻译成{targetLanguage}：{text}']
        ]);
        // 创建输出解析器
        const outputParser = new StringOutputParser();
        // 创建链
        const chain = prompt.pipe(this.llm).pipe(outputParser);
        // return chain.invoke({text});
        const result = await chain.invoke({text, targetLanguage});
        return {original: text, translation: result};
    }
    // 摘要生成 PromptTemplate 根据模板生成摘要
    async summarize(text: string, maxLength: number) {
        const prompt = ChatPromptTemplate.fromTemplate('请把以下文本总结成{maxLength}字以内的摘要：{text}');
        const chain = prompt.pipe(this.llm).pipe(new StringOutputParser());
        const result = await chain.invoke({text, maxLength});
        return {original: text, summary: result};
    }
    // 根据少量样本进行分类 FewShotPromptTemplate
    async classify(text: string) {
        const samples = [
            {text: '今天天气不错，我们去玩吧', label: '积极'},
            {text: '我心情很差，不想说话', label: '消极'},
            {text: '我生病了，需要休息', label: '中性'},
            {text: '我考试考砸了，心情很糟糕', label: '消极'},
            {text: '我今天很开心，因为考试考好了', label: '积极'},
            {text: '他很好，我喜欢他', label: '积极'},
        ]
        const prompt = PromptTemplate.fromTemplate('输入： {text}\n输出：{label}');
        const fewShotPrompt = new FewShotPromptTemplate({
            examples: samples,
            examplePrompt: prompt,
            prefix: '请根据输入的文本内容进行分类，输出积极、消极或中性',
            suffix: '输入： {text}\n输出：',
            inputVariables: ['text'],
        });
        const formattedPrompt = await fewShotPrompt.format({text});
        const res = await this.llm.invoke(formattedPrompt);
        return {text, label: res.content};
    }
    // 代码审查的例子，输入一段代码和编程语言，模型会帮你找出其中的错误和改进建议
    async codeReview(code: string, language: string) {
        const prompt = ChatPromptTemplate.fromMessages([
            ['system', '你是一个资深{language}代码审查助手，帮助用户找出代码中的错误和改进建议。'],
            ['human', '请帮我审查以下的 {language} 代码，并指出其中的错误和改进建议：\n{code}']
        ])
        const chian = prompt.pipe(this.llm).pipe(new StringOutputParser());
        const res = await chian.invoke({
            code,
            language
        });
        return {language, code, review: res};
    }
}
