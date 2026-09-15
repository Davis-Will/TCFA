import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { tap, Observable } from 'rxjs';
import { AUDIT_KEY, AuditMetadata } from './audit.decorator';
import { AuditService } from './audit.service';
import type { AuthenticatedUser } from '../../common/types/authenticated-user.interface';

interface RequestLike {
  user?: AuthenticatedUser;
  params?: Record<string, string>;
  ip?: string;
  headers?: Record<string, string | string[] | undefined>;
}

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  private readonly logger = new Logger(AuditInterceptor.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly auditService: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const meta = this.reflector.get<AuditMetadata | undefined>(
      AUDIT_KEY,
      context.getHandler(),
    );
    if (!meta) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest<RequestLike>();
    const user = request.user;

    return next.handle().pipe(
      tap((value) => {
        const raw = this.extractData(value);
        const entityId =
          (meta.idParam ? request.params?.[meta.idParam] : undefined) ??
          this.entityIdOf(raw);
        const userAgent = request.headers?.['user-agent'];
        void this.auditService
          .record({
            userId: user?.id,
            schoolId: user?.schoolId ?? undefined,
            action: meta.action,
            entityType: meta.entityType,
            entityId,
            afterData: raw,
            ipAddress: request.ip,
            userAgent: Array.isArray(userAgent) ? userAgent[0] : userAgent,
          })
          .catch((error: Error) => {
            this.logger.warn(`Failed to write audit log: ${error.message}`);
          });
      }),
    );
  }

  private extractData(value: unknown): unknown {
    if (
      value &&
      typeof value === 'object' &&
      'success' in value &&
      (value as { success?: boolean }).success === true &&
      'data' in value &&
      'timestamp' in value
    ) {
      return (value as { data: unknown }).data;
    }
    return value;
  }

  private entityIdOf(value: unknown): string | undefined {
    if (value && typeof value === 'object' && 'id' in value) {
      const id = (value as { id?: unknown }).id;
      return typeof id === 'string' ? id : undefined;
    }
    return undefined;
  }
}
