import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { json, urlencoded } from 'express';
import { AppModule } from './app.module';
import { RolesService } from './modules/roles/roles.service';
import { PrismaExceptionFilter } from './common/filters/prisma-exception.filter';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bodyParser: false });

  app.use(json({ limit: '50mb' }));
  app.use(urlencoded({ extended: true, limit: '50mb' }));

  app.setGlobalPrefix('api/v1');

  app.enableCors({
    origin: true,
    credentials: true,
  });

  app.useGlobalFilters(new PrismaExceptionFilter());

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  await app.get(RolesService).ensureDefaultRoles();

  // Swagger OpenAPI Documentation at /api/v1/docs
  const { DocumentBuilder, SwaggerModule } = await import('@nestjs/swagger');
  const swaggerConfig = new DocumentBuilder()
    .setTitle('TCFA Platform & Developer APIs')
    .setDescription(
      'Official API documentation for TCFA (Cognitive Fluency Assessment Platform). Includes Developer APIs for automated curriculum systems, question ingestion, longitudinal student telemetry, and cohort analytics.',
    )
    .setVersion('1.0')
    .addApiKey(
      {
        type: 'apiKey',
        name: 'X-API-KEY',
        in: 'header',
        description: 'Developer API Key (format: tcfa_live_...)',
      },
      'x-api-key',
    )
    .addBearerAuth()
    .build();

  const swaggerDocument = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/v1/docs', app, swaggerDocument, {
    customSiteTitle: 'TCFA Developer API Docs',
  });

  const port = process.env.PORT ?? 5000;
  await app.listen(port, '0.0.0.0');

  const { networkInterfaces } = await import('node:os');
  const interfaces = networkInterfaces();
  const lanIps: string[] = [];
  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name] || []) {
      if (
        (iface.family === 'IPv4' || (iface.family as unknown) === 4) &&
        !iface.internal
      ) {
        lanIps.push(iface.address);
      }
    }
  }

  const primaryLanIp = lanIps[0] ?? '127.0.0.1';
  console.log('\n======================================================');
  console.log('  TCFA Backend API Server Running');
  console.log(`  - Local:   http://localhost:${port}/api/v1`);
  lanIps.forEach((ip) => {
    console.log(`  - Network: http://${ip}:${port}/api/v1`);
  });
  console.log(`  - Swagger: http://${primaryLanIp}:${port}/api/v1/docs`);
  console.log('======================================================\n');
}
void bootstrap();
