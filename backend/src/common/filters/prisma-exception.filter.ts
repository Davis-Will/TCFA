import {
  Catch,
  ExceptionFilter,
  ArgumentsHost,
  BadRequestException,
  NotFoundException,
  ConflictException,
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
  P2025: { status: 404, message: 'Record not found' },
};

@Catch()
export class PrismaExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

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
      const message = mapped?.message ?? 'Database error';

      response.status(status).json({
        success: false,
        statusCode: status,
        message,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (
      exception instanceof Error &&
      (exception.name === 'PrismaClientUnknownRequestError' ||
        exception.name === 'PrismaClientRustPanicError' ||
        exception.name === 'PrismaClientInitializationError')
    ) {
      response.status(500).json({
        success: false,
        statusCode: 500,
        message: 'Database connection error',
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (exception instanceof BadRequestException) {
      const resp = exception.getResponse();
      response.status(400).json(
        typeof resp === 'string'
          ? {
              success: false,
              statusCode: 400,
              message: resp,
              timestamp: new Date().toISOString(),
            }
          : {
              success: false,
              statusCode: 400,
              ...resp,
              timestamp: new Date().toISOString(),
            },
      );
      return;
    }

    if (exception instanceof NotFoundException) {
      response.status(404).json({
        success: false,
        statusCode: 404,
        message: exception.message,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    if (exception instanceof ConflictException) {
      response.status(409).json({
        success: false,
        statusCode: 409,
        message: exception.message,
        timestamp: new Date().toISOString(),
      });
      return;
    }

    response.status(500).json({
      success: false,
      statusCode: 500,
      message:
        exception instanceof Error
          ? exception.message
          : 'Internal server error',
      timestamp: new Date().toISOString(),
    });
  }
}
