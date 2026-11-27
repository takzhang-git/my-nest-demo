import { Module } from '@nestjs/common';
import { RagDbController } from './rag-db.controller.js';
import { RagDbService } from './rag-db.service.js';

@Module({
  controllers: [RagDbController],
  providers: [RagDbService]
})
export class RagDbModule {}
