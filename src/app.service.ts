import { Injectable } from '@nestjs/common';

@Injectable()
export class AppService {
  getHello(): string {
    return '你好 takzhang';
  }
  getTakzhang(): string {
    return '你好 takzhang 我是服务层 自定义的service层';
  }
}
