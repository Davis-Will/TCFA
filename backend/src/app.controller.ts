import { Controller, Get } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator';

@Controller()
export class AppController {
  @Public()
  @Get()
  getInfo() {
    return {
      name: 'TCFA API',
      version: 'v1',
      docs: 'See /api/v1/health for service status',
    };
  }
}
