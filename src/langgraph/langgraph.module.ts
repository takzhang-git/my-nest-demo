import { Module } from '@nestjs/common';
import { LanggraphService } from './langgraph.service.js';
import { ArticleService } from './article.service.js';
import { LanggraphController } from './langgraph.controller.js';
import { ReactAgentService } from './react-agent.service.js';
import { RoutingService } from './routing.service.js';
import { ParallelService } from './parallel.service.js';
import { SupervisorService } from './supervisor.service.js';
import { PipelineService } from './pipeline.service.js';
import { CodeReviewService } from './code-review.service.js';
import { EmailService } from './email.service.js';

@Module({
  providers: [LanggraphService, ArticleService, ReactAgentService, RoutingService, ParallelService, SupervisorService, PipelineService, CodeReviewService, EmailService],
  controllers: [LanggraphController]
})
export class LanggraphModule {}
