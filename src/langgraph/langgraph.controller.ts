import { Controller, Post, Body, Get, Param } from '@nestjs/common';
import { LanggraphService } from './langgraph.service.js';
import { ArticleService } from './article.service.js';
import { ReactAgentService } from './react-agent.service.js';
import { RoutingService } from './routing.service.js';
import { ParallelService } from './parallel.service.js';
import { SupervisorService } from './supervisor.service.js';
import { PipelineService } from './pipeline.service.js';
import { CodeReviewService } from './code-review.service.js';
import { EmailService } from './email.service.js';

@Controller('langgraph')
export class LanggraphController {
    constructor(
        private readonly svc: LanggraphService,
        private readonly articleSvc: ArticleService,
        private readonly reactSvc: ReactAgentService,
        private readonly routingSvc: RoutingService,
        private readonly parallelSvc: ParallelService,
        private readonly supervisorSvc: SupervisorService,
        private readonly pipelineSvc: PipelineService,
        private readonly codeReviewSvc: CodeReviewService,
        private readonly emailSvc: EmailService,
    ) {}
    // 工作流一：无记忆简单问答
    @Post('simple-chat')
    simpleChat(@Body() body: { message: string }) {
        return this.svc.simpleChat(body.message).then((answer: string) => ({ answer }))
    }
    // 工作流二：有记忆简单问答
    @Post('memory-chat')
    memoryChat(@Body() body: {threadId: string, message: string }) {
        return this.svc.memoryChat(body.threadId, body.message).then((answer: string) => ({ answer }))
    }
    // 获取对话历史
    @Get('history/:threadId')
    getHistory(@Param('threadId') threadId: string) {
        return this.svc.getHistory(threadId)
    }

    // 工作流三：文章摘要流水线
    @Post('article')
    processArticle(@Body() body: { article: string }) {
        return this.articleSvc.process(body.article)
    }
    // 工作流四：React Agent  ReAct Agent 是一种能够在对话过程中调用工具（如搜索、计算等）的智能体，适用于需要动态交互和工具使用的复杂场景
    @Post('react-chat')
    reactChat(@Body() body: { threadId: string; message: string }) {
        return this.reactSvc.chat(body.threadId, body.message).then((answer: string) => ({ answer }))
    }
    // 工作流五：路由工作流
    @Post('route')
    routeChat(@Body() body: { input: string }) {
        return this.routingSvc.routeChat(body.input);
    }
    // 工作流六：并行工作流
    @Post('parallel')
    parallelChat(@Body() body: { task: string }) {
        return this.parallelSvc.parallelChat(body.task);
    }
    // 工作流七：Supervisor 监督模式
    @Post('supervisor')
    supervisorChat(@Body() body: { input: string }) {
        return this.supervisorSvc.run(body.input);
    }
    // 工作流八：Pipeline 流水线模式
    @Post('pipeline')
    pipelineChat(@Body() body: { topic: string }) {
        return this.pipelineSvc.process(body.topic);
    }
    // 工作流九：Code Review 代码审查
    @Post('code-review')
    codeReview(@Body() body: { code: string, language?: string }) {
        return this.codeReviewSvc.review(body.code, body.language);
    }
    // 工作流十：Email 邮件处理
    @Post('email/start')
    processEmail(@Body() body: { request: string, threadId: string }) {
        return this.emailSvc.start(body.request, body.threadId);
    }
    @Post('email/:threadId/approve')
    approveEmail(@Param('threadId') threadId: string) {
        return this.emailSvc.approve(threadId);
    }
    @Post('email/:threadId/reject')
    rejectEmail(@Param('threadId') threadId: string) {
        return this.emailSvc.reject(threadId);
    }
    @Post('email/:threadId/modify')
    emailModify(@Param('threadId') threadId: string, @Body() body: { feedback: string }) {
        return this.emailSvc.modify(threadId, body.feedback);
    }
    @Get('email/:threadId/status')
    getEmailStatus(@Param('threadId') threadId: string) {
        return this.emailSvc.getStatus(threadId);
    }
}
