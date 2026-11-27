import { Controller, Post, Body } from '@nestjs/common';
import { FunctionCallingService } from './function-calling.service.js';

@Controller('function-calling')
export class FunctionCallingController {
    constructor(private readonly functionCallingService: FunctionCallingService) {}

    @Post('run')
    run(@Body() body: { message: string }) {
        return this.functionCallingService.runFcCalling(body.message);
    }
}
