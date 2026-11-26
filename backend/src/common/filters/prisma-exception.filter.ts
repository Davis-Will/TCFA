import {
  Catch,
  ExceptionFilter,
  ArgumentsHost,
  HttpException,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

const PRISMA_ERROR_MAP: Record<string, { status: number; message: string }> = {
  P2002: { status: 409, message: 'A record with this value already exists' },
  P2003: { status: 400, message: 'Related record not found' },
  P2005: { status: 400, message: 'Invalid value for this field' },
  P2006: { status: 400, message: 'Invalid value provided' },
  P2011: { status: 400, message: 'Required field is missing' },
  P2012: { status: 400, message: 'Required field is missing' },
  P2014: { status: 400, message: 'Required relation violation' },
  P2015: { status: 404, message: 'Related record not found' },
  P2016: { status: 400, message: 'Query condition not met' },
  P2017: { status: 409, message: 'Record count mismatch' },
  P2018: { status: 404, message: 'Required connected record not found' },
  P2020: { status: 400, message: 'Value out of range for the field' },
  P2021: {
    status: 500,
    message: 'Table does not exist in the database. Please run migrations.',
  },
  P2022: {
    status: 500,
    message: 'Column does not exist in the database. Please run migrations.',
  },
  P2025: { status: 404, message: 'Record not found' },
};

@Catch()
export class PrismaExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(PrismaExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    // 1. Handle standard NestJS HttpExceptions (BadRequest, Forbidden, Unauthorized, NotFound, etc.)
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const resp = exception.getResponse();
      const message =
        typeof resp === 'object' && resp !== null && 'message' in resp
          ? (resp as { message: string | string[] }).message
          : typeof resp === 'string'
            ? resp
            : exception.message;

      response.status(status).json({
        success: false,
        statusCode: status,
        message,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // 2. Handle known Prisma database errors
    const prismaCode =
      (exception as { code?: string }).code ??
      (exception as { meta?: { constraint?: string } }).meta?.constraint;

    if (
      exception instanceof Error &&
      exception.name === 'PrismaClientKnownRequestError' &&
      prismaCode
    ) {
      const mapped = PRISMA_ERROR_MAP[prismaCode];
      const status = mapped?.status ?? 500;
      const message =
        mapped?.message ?? (exception.message || 'Database error');
      this.logger.error(`Prisma [${prismaCode}] error: ${exception.message}`);

      response.status(status).json({
        success: false,
        statusCode: status,
        message,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // 3. Handle database connection / initialization errors
    if (
      exception instanceof Error &&
      (exception.name === 'PrismaClientUnknownRequestError' ||
        exception.name === 'PrismaClientRustPanicError' ||
        exception.name === 'PrismaClientInitializationError' ||
        (exception as { code?: string }).code === 'ECONNREFUSED')
    ) {
      this.logger.error(`Database connection error: ${exception.message}`);
      response.status(503).json({
        success: false,
        statusCode: 503,
        message:
          'Database service is currently unavailable. Please check that the PostgreSQL server is running.',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    // 4. Default unexpected server error
    const errMessage =
      exception instanceof Error ? exception.message : 'Internal server error';
    this.logger.error(`Unhandled error: ${errMessage}`);

    response.status(500).json({
      success: false,
      statusCode: 500,
      message: errMessage,
      timestamp: new Date().toISOString(),
    });
  }
}
