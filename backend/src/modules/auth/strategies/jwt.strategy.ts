import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { createHash } from 'node:crypto';
import type { Request } from 'express';
import { PrismaService } from '../../../prisma/prisma.service';
import { JwtPayload } from '../../../common/types/authenticated-user.interface';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    private readonly configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.get<string>('JWT_SECRET', 'spip-dev-secret'),
      passReqToCallback: true,
    });
  }

  async validate(req: Request, payload: JwtPayload) {
    const header = req.headers.authorization;
    const rawToken = header?.startsWith('Bearer ') ? header.slice(7) : '';
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    const session = await this.prisma.authSession.findUnique({
      where: { tokenHash },
      select: { id: true, revokedAt: true, expiresAt: true },
    });
    if (!session || session.revokedAt) {
      throw new UnauthorizedException('Session has been revoked');
    }
    if (session.expiresAt < new Date()) {
      throw new UnauthorizedException('Session has expired');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: {
        id: true,
        schoolId: true,
        roleId: true,
        email: true,
        firstName: true,
        lastName: true,
        username: true,
        isActive: true,
        status: true,
        role: { select: { code: true } },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User no longer exists');
    }
    if (!user.isActive || user.status !== 'ACTIVE') {
      throw new UnauthorizedException('Account is not active');
    }

    await this.prisma.authSession.update({
      where: { id: session.id },
      data: { lastUsedAt: new Date() },
    });

    return {
      id: user.id,
      schoolId: user.schoolId,
      roleId: user.roleId,
      roleCode: user.role.code,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      username: user.username,
    };
  }
}
