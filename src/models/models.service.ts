import { Injectable } from '@nestjs/common';
import { config } from '../config.js';
import {ChatOllama} from '@langchain/ollama';
import {HumanMessage,SystemMessage} from '@langchain/core/messages';
import type { Response } from 'express';
import {StringOutputParser} from '@langchain/core/output_parsers';// 字符串输出解析器

@Injectable()
export class ModelsService {
    // 创建 ChatOllama 实例
    private llm = new ChatOllama({
        baseUrl: config.ollama.host,
        model: config.ollama.chatModel,
        temperature: config.ollama.temperature,
        think: false,// 是否启用思考，即在生成文本之前先思考一下，适合需要推理的场景
        numPredict: 512, // 生成文本的最大token数量
    });

    async baseChat(message: string) {
        const response = await this.llm.invoke(
            [new HumanMessage(message ?? '')]
        );
        // return response.content;
        console.log(response);
        return {
            question: message,
            answer: response.content,
            usage: response.usage_metadata, // 包含token数量、耗时等信息
        }
    }
    // 设定模型的角色,返回完整答案
    async baseChatSystem(syeterm: string | undefined, message: string) {
        // syeterm 可能为空（未传 system 提示词），此时不追加 SystemMessage
        const messages = [
            ...(syeterm ? [new SystemMessage(syeterm)] : []), // 如果syeterm存在，则添加系统消息
            new HumanMessage(message ?? ''), // 添加用户消息
        ];
        const response = await this.llm.invoke(messages);
        // return stream; // 返回流式响应,可以逐个token返回，适合流式输出，前端可以实时显示
        return {
            syeterm,
            question: message,
            answer: response.content,
            usage: response.usage_metadata, // 包含token数量、耗时等信息
        }
    }
    // 流式输出
    async baseChatStream({message}: {message: string}, res: Response) {
        // 设置响应头
        res.setHeader('Content-Type', 'text/event-stream');
        res.setHeader('Cache-Control', 'no-cache');
        res.setHeader('Connection', 'keep-alive');
        // 允许跨域
        res.setHeader('Access-Control-Allow-Origin', '*');
        const stream = await this.llm.stream([
            new HumanMessage(message ?? ''),
        ]);
        // sse 格式固定: data: 服务器发送的数据\n\n，需要手动拼接
        for await (const chunk of stream) {
            console.log(chunk, 'chunk');
            // answer += chunk.content; // 将每个token拼接起来
            // res.write(`data: ${JSON.stringify(chunk)}\n\n`);
            res.write(`data: ${JSON.stringify({text: chunk.content})}\n\n`);
        }
        // 流结束时，发送一个特殊事件通知客户端
        res.write('data: [DONE]\n\n');
        res.end();
    }
    // pipe + StringOutputParser
    async baseChatWithParser(message: string) {
        const chain = this.llm.pipe(new StringOutputParser());
        const answer = await chain.invoke([new HumanMessage(message ?? '')]);
        // answer 直接是字符串类型, 不需要 .content
        return {
            question: message,
            answer,
        }
    }
}
