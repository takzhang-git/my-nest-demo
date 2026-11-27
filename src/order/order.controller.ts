import { Controller, Get } from '@nestjs/common';
import { OrderService } from './order.service.js';

@Controller('order')
export class OrderController {
    constructor(private readonly orderService: OrderService) {}
    @Get('getOrder')
    getOrder(): string {
        return this.orderService.getOrder();
    }
}
