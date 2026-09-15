import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as crypto from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { SCOPES_KEY } from '../decorators/require-scopes.decorator';
import { AuthenticatedUser } from '../types/authenticated-user.interface';

@Injectable()
export class ApiKeyGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const rawApiKey =
      request.headers['x-api-key'] ||
      request.headers['X-API-KEY'] ||
      request.headers['x-api-token'];

    // If no API key header is provided, check if an authenticated JWT user already exists on the request
    if (!rawApiKey) {
      if (request.user) {
        return true;
      }
      throw new UnauthorizedException(
        'Missing API key. Please provide a valid X-API-KEY header.',
      );
    }

    const keyString = String(rawApiKey).trim();
    if (
      !keyString.startsWith('tcfa_live_') &&
      !keyString.startsWith('tcfa_test_')
    ) {
      throw new UnauthorizedException(
        'Invalid API key format. Expected prefix "tcfa_live_" or "tcfa_test_".',
      );
    }

    const keyHash = crypto.createHash('sha256').update(keyString).digest('hex');

    const apiKey = await this.prisma.apiKey.findUnique({
      where: { keyHash },
      include: {
        school: true,
        user: {
          include: {
            role: true,
          },
        },
      },
    });

    if (!apiKey || !apiKey.isActive) {
      throw new UnauthorizedException(
        'API key is invalid, inactive, or revoked.',
      );
    }

    if (apiKey.expiresAt && new Date(apiKey.expiresAt) < new Date()) {
      throw new UnauthorizedException('API key has expired.');
    }

    // Check required scopes
    const requiredScopes = this.reflector.getAllAndOverride<string[]>(
      SCOPES_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (requiredScopes && requiredScopes.length > 0) {
      const keyScopes = apiKey.scopes || [];
      const hasWildcard = keyScopes.includes('*');

      if (!hasWildcard) {
        const missing = requiredScopes.filter(
          (scope) => !keyScopes.includes(scope),
        );
        if (missing.length > 0) {
          throw new ForbiddenException(
            `API key missing required permission scope(s): ${missing.join(', ')}`,
          );
        }
      }
    }

    // Track last used timestamp non-blockingly
    this.prisma.apiKey
      .update({
        where: { id: apiKey.id },
        data: { lastUsedAt: new Date() },
      })
      .catch(() => {});

    // Attach to request
    request.apiKey = apiKey;
    request.user = {
      id: apiKey.userId,
      email: apiKey.user.email,
      roleCode: apiKey.user.role.code,
      schoolId: apiKey.schoolId,
    } as AuthenticatedUser;

    return true;
  }
}
