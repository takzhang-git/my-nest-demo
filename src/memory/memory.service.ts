import { Injectable } from '@nestjs/common';
import {ChatOllama} from '@langchain/ollama';
import {config} from '../config.js';
import {HumanMessage, SystemMessage, ToolMessage, AIMessage, BaseMessage} from '@langchain/core/messages';
import {StringOutputParser} from '@langchain/core/output_parsers';
import {ChatPromptTemplate, PromptTemplate, FewShotPromptTemplate} from '@langchain/core/prompts';
import type { Response } from 'express';
import {RunnableSequence, RunnablePassthrough} from '@langchain/core/runnables';
import {tool} from '@langchain/core/tools';
import {z} from 'zod';

@Injectable()
export class MemoryService {
    // 创建 chatOllama 实例
    private readonly llm = new ChatOllama({
        model: config.ollama.chatModel,
        temperature: config.ollama.temperature,
        baseUrl: config.ollama.host,
        think: false, // 关闭思考
        numPredict: 512,
    });
    // 存储会话历史
    private sessions = new Map<string, BaseMessage[]>();
    private systemMessage = new SystemMessage(
        '你是一个智能助手，能记住对话历史，根据上下文准确地回答'
    );
    //
    private getOrCreate(sessionId: string): BaseMessage[] {
        // 新会话，初始化系统消息
        if(!this.sessions.has(sessionId)) {
            this.sessions.set(sessionId, [this.systemMessage]);
        }
        return this.sessions.get(sessionId)!
    }
    async chat(sessionId: string, message: string) {
        const history = this.getOrCreate(sessionId);
        // 添加用户消息
        history.push(new HumanMessage(message));
        // 调用 LLM 生成回复
        const response = await this.llm.invoke(history);
        // 添加 LLM 回复
        history.push(response);
        // 返回回复
        return {
            sessionId,
            message,
            reply: response.content,
            truns: Math.floor((history.length- 1) / 2),
            // history: history.map(h => h.type === 'human' ? '你：' + h.content : '我：' + h.content),
        }
    }

    // ── 查看会话历史 ──────────────────────────────────────
    getHistory(sessionId: string) {
        const history = this.sessions.get(sessionId)
        if (!history) return { sessionId, exists: false, messages: [] }

        const messages = history
            .filter(m => !(m instanceof SystemMessage))
            .map((m, i) => ({
                index: i + 1,
                role: m instanceof HumanMessage ? 'user' : 'assistant',
                content: m.content,
            }))

        return {
            sessionId,
            exists: true,
            turns: Math.floor(messages.length / 2),
            messages,
        }
    }
    // ── 清空会话 ──────────────────────────────────────────
    clearSession(sessionId: string) {
        if (!this.sessions.has(sessionId)) {
            return { sessionId, cleared: false, message: '会话不存在' }
        }
        this.sessions.set(sessionId, [this.systemMessage])
        return { sessionId, cleared: true, message: '会话已清空' }
    }
    // ── 列出所有会话 ──────────────────────────────────────
    listSessions() {
        const sessions = Array.from(this.sessions.entries()).map(([id, h]) => ({
            sessionId: id,
            turns: Math.floor((h.length - 1) / 2),
        }))
        return { total: sessions.length, sessions }
    }
    // ── 多轮对话（SSE 流式版本）──────────────────────────
    async chatStream(sessionId: string, message: string, res: Response) {
        res.setHeader('Content-Type', 'text/event-stream')
        res.setHeader('Cache-Control', 'no-cache')
        res.setHeader('Connection', 'keep-alive')
        res.setHeader('Access-Control-Allow-Origin', '*')

        const history = this.getOrCreate(sessionId)
        history.push(new HumanMessage(message))

        let fullReply = ''

        const stream = await this.llm.stream(history)
        for await (const chunk of stream) {
            if (chunk.content) {
                const text = String(chunk.content)
                fullReply += text
                res.write(`data: ${JSON.stringify({ text, sessionId })}\n\n`)
            }
        }

        // 流结束后把完整回复存入历史
        history.push(new AIMessage(fullReply))
        res.write(`data: ${JSON.stringify({ text: '[DONE]', turns: Math.floor((history.length - 1) / 2) })}\n\n`)
        res.end()
    }
}
