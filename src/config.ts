export const config = {
    ollama: {
        // ollama 服务地址
        host: 'http://localhost:11434',
        // 对话模型 
        // 拉取命令：ollama pull qwen3.5:0.8b
        chatModel: 'qwen3.5:0.8b',
        // 嵌入模型 向量化模型，用于计算文本的向量表示 RAG检索，约669Mb
        // 拉取命令：ollama pull mxbai-embed-large
        embedModel: 'mxbai-embed-large',
        // 温度参数（0-1）
        // 0   = 最保守，每次输出几乎相同，适合问答/代码
        // 0.3 = 稍有变化，适合大多数场景
        // 0.7 = 较有创意，适合写作
        // 1.0 = 最随机，适合头脑风暴
        temperature: 0.3,

    },
}