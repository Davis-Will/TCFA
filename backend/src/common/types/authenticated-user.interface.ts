import { RoleCode } from '../../generated/prisma/enums';

export interface AuthenticatedUser {
  id: string;
  schoolId: string | null;
  roleId: string;
  roleCode: RoleCode;
  email: string;
  firstName: string;
  lastName: string;
  username: string;
}

export interface JwtPayload {
  sub: string;
  email: string;
  roleCode: RoleCode;
}
