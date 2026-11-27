import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { ChatOllama, OllamaEmbeddings } from '@langchain/ollama';
import { StringOutputParser } from '@langchain/core/output_parsers';
import { RecursiveCharacterTextSplitter } from '@langchain/textsplitters';
import { Document } from '@langchain/core/documents';
// 真实的数据库存储 pgvector
import { PGVectorStore, DistanceStrategy } from '@langchain/community/vectorstores/pgvector';
import { ChatPromptTemplate } from '@langchain/core/prompts';
import { Pool } from 'pg';
import { config } from '../config.js'

@Injectable()
export class RagDbService implements OnModuleDestroy {
    // 创建 chatOllama 实例
    private llm = new ChatOllama({
        model: config.ollama.chatModel, // Ollama 模型名称
        temperature: config.ollama.temperature, // 生成文本的随机程度
        baseUrl: config.ollama.host, // Ollama 服务器地址
        think: false, // 是否开启思考模式，开启后模型会先返回一个思考中的消息，等生成完成后再返回最终回答
        numPredict: 512, // 生成文本的最大 token 数量，512 是一个比较合理的值，可以根据需要调整
    });
    // 向量化模型： 把文本转成数字向量 （用于比较相似度）
    private embeddings = new OllamaEmbeddings({
        model: config.ollama.embedModel,
        baseUrl: config.ollama.host
    })
    // postgresql pgvector 连接池
    private pgPool = new Pool({
        connectionString: process.env.DATABASE_URL,
        max: 10, // 连接池最大连接数，根据实际需求调整
        idleTimeoutMillis: 30000, // 连接空闲超时时间，单位毫秒
        connectionTimeoutMillis: 2000, // 连接超时时间，单位毫秒
        // 强制 Postgres 的错误信息用英文输出。
        //
        // 原因：PGVectorStore.ensureCollectionTableInDatabase() 里有一段
        //   catch (e) { if (!e.message.includes("already exists")) throw ... }
        // 它靠匹配英文 "already exists" 来忽略"表/列/约束已存在"这类可重复执行的 DDL。
        // 当数据库 lc_messages 是中文时，报错文案变成"关系 ... 的属性 ... 已经存在"，
        // 匹配不到 "already exists"，于是把可忽略的重复 DDL 当成了致命错误抛出来。
        options: '-c lc_messages=C',
    })
    // PGVectorStore 的配置
    private pgVectorStoreConfig = {
        pool: this.pgPool, // pg 连接池
        // 集合名称：类似命名空间： 可以隔离不同的业务的向量数据
        // 例如：rag_collection 存储RAG相关的文档向量， faq_collection 存储FAQ相关的文档向量
        collectionName: 'rag-knowledge-base', // 存储向量的集合名称（表名前缀）
        collectionTableName: 'langchain_pg_collection', // 存储集合的表名
        // 向量表名
        tableName: 'langchain_pg_embedding', // 存储文档块的表名
        columns: {
            idColumnName: 'id', // 文档ID列
            vectorColumnName: 'embedding', // 向量列
            // 注意：原来的配置写成了 contentCoumnName（拼写错误），
            // PGVectorStore 读的是 contentColumnName，所以这个配置一直被忽略，
            // 实际用的是默认值 "text"，而数据库里的列名也正好是 "text"。
            // 这里显式改成正确的 key 并保持列名为 "text"，避免以后改库时对不上。
            contentColumnName: 'text', // 文档内容列
            metadataColumnName: 'metadata', // 元数据列，存储文档的额外信息（例如来源、文档ID等）
        },
        // 向量距离计算策略：pgvector 支持两种距离计算方式：欧氏距离（L2）和余弦相似度（COSINE）
        distanceStrategy: 'cosine' as DistanceStrategy // 使用余弦相似度计算向量距离
    }
    // PGVectorStore 实例（懒加载，之后复用）
    //
    // 为什么不能每次请求都 PGVectorStore.initialize()：
    // initialize() 内部会执行 _initializeClient() -> pool.connect()，
    // 这个 client 会被实例一直持有，只有调用 vectorStore.end() 才会 release。
    // 如果每次请求都新建实例又不 end()，每请求都会泄漏一个连接，
    // 池子（max: 10）很快被占满，之后所有请求都会卡在 connectionTimeoutMillis 上超时。
    private vectorStore: PGVectorStore | null = null;
    private vectorStoreInit: Promise<PGVectorStore> | null = null;
    // 文档数量
    private docCount = 0;

    // 获取（并在必要时初始化）复用的 PGVectorStore 实例
    private async getVectorStore(): Promise<PGVectorStore> {
        if (this.vectorStore) return this.vectorStore;
        // 用 Promise 缓存，避免并发请求同时初始化、重复建表
        if (!this.vectorStoreInit) {
            this.vectorStoreInit = PGVectorStore.initialize(
                this.embeddings,
                this.pgVectorStoreConfig
            ).then((store) => {
                this.vectorStore = store;
                return store;
            }).finally(() => {
                this.vectorStoreInit = null;
            });
        }
        return this.vectorStoreInit;
    }

    // 加载文档到向量库 （pgvector）
    async loadDocuments(documents: { id: string; content: string; source?: string }[]) {
        // 文本拆分器
        const splitter = new RecursiveCharacterTextSplitter({
            chunkSize: 500,     // 每块最大字符数
            chunkOverlap: 50,   // 相邻块重叠 50 个字符
            // 分隔符优先级：从上到下依次尝试
            separators: [
                '\n\n',  // 第1优先：段落分隔（语义最完整）
                '\n',    // 第2优先：换行
                '。',    // 第3优先：中文句号
                '！', '？',
                ' ',     // 第4优先：空格（英文单词边界）
                '',      // 最后手段：强制按字符数截断
            ],
        })
        const allDocs: Document[] = [];

        for (const doc of documents) {
            const chunks = await splitter.createDocuments(
                [doc.content],
                [{ source: doc.source || doc.id, docId: doc.id }]
            )
            allDocs.push(...chunks);
        }

        // 复用同一个 vectorStore 实例，把向量写进 pgvector
        // 内部会调用 embeddings.embedDocuments 把文本转成向量，
        // 再插入 langchain_pg_embedding 表，文档元信息插入 langchain_pg_collection 表
        const vectorStore = await this.getVectorStore();
        await vectorStore.addDocuments(allDocs);
        this.docCount += documents.length;

        return {
            success: true,
            originalDocs: documents.length,
            totalChunk: allDocs.length,
            message: `加载${documents.length} 篇文档，共${allDocs.length} 个块`
        }
    }

    // 纯向量检索（不通过大模型）
    async search(query: string, topK: number = 5) {
        const vectorStore = await this.getVectorStore();
        const results = await vectorStore.similaritySearchWithScore(query, topK);
        return {
            query: query,
            results: results.map(([doc, score]) => ({
                content: doc.pageContent,
                source: doc.metadata.source,
                similarity: Number((1 - score).toFixed(4)), // 余弦相似度 = 1 - 余弦距离
                distance: Number(score.toFixed(4)), // 原始距离值，越小越相关
            })),
        }
    }

    // 完整的rag回答
    async query(question: string, topK: number = 3) {
        const vectorStore = await this.getVectorStore();
        // step1: 检索相关的文档块
        const retrieved = await vectorStore.similaritySearchWithScore(question, topK);
        // step2: score 是距离值（越小越相关），过滤掉距离 > 0.5 的内容，认为它们和问题不相关
        const filtered = retrieved.filter(([, score]) => score <= 0.5);
        if (!filtered.length) {
            return {
                question,
                answer: '知识库中没有找到相关的内容',
                sources: [],
            };
        }
        // step3: 拼接文档块内容，编号方便模型引用：“根据【1】... 根据【2】”
        const context = filtered
            .map(([doc], i) => `[${i + 1}] ${doc.pageContent}`)
            .join('\n\n');
        // step4: 构建提示词模板，严格限制模型只能用参考资料回答
        const prompt = ChatPromptTemplate.fromMessages([
            [
                'system',
                `你是知识库回答助手， 严格基于参考资料回答。
                规则：
                1. 只根据参考资料内容回答，不能使用资料外的知识
                2. 资料中没有相关信息，回答"知识库中暂无相关内容"
                3. 回答简洁准确，使用中文
                参考资料：
                {context}
                `,
            ],
            ['human', '{question}'],
        ]);
        // step5: 调用大模型生成回答
        const chain = prompt.pipe(this.llm).pipe(new StringOutputParser());
        const answer = await chain.invoke({ context, question });

        return {
            question,
            answer,
            // 注意：这里必须用 filtered，与 context 的编号保持一致
            sources: filtered.map(([doc, score]) => ({
                content: doc.pageContent,
                source: doc.metadata.source,
                similarity: Number((1 - score).toFixed(4)), // 余弦相似度 = 1 - 余弦距离
                distance: Number(score.toFixed(4)), // 距离值，越小越相关（0-1）
            })),
        };
    }

    // 应用关闭时释放 pg 连接池
    async onModuleDestroy() {
        // 注意：不要调用 vectorStore.end()，它内部会 pool.end()，
        // 我们自己统一在下面关闭连接池即可。
        this.vectorStore?.client?.release();
        this.vectorStore = null;
        await this.pgPool.end();
    }
}
