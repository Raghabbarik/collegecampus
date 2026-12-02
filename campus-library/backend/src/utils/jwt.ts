import jwt from 'jsonwebtoken';
import { env } from '../config/env';

export interface AdminJwtPayload {
  sub: string;
  authUserId: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'admin' | 'editor';
}

const JWT_ISSUER = 'campus-library-api';
const JWT_AUDIENCE = 'campus-library-admin';

export function signAdminJwt(payload: AdminJwtPayload): string {
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters on the server.');
  }

  return jwt.sign(payload, env.jwtSecret, {
    algorithm: 'HS256',
    expiresIn: env.jwtExpiresIn as jwt.SignOptions['expiresIn'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });
}

export function verifyAdminJwt(token: string): AdminJwtPayload {
  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    throw new Error('JWT_SECRET is not configured on the server.');
  }

  const decoded = jwt.verify(token, env.jwtSecret, {
    algorithms: ['HS256'],
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
  });

  if (typeof decoded === 'string' || !decoded.sub) {
    throw new Error('Invalid JWT payload.');
  }

  return {
    sub: String(decoded.sub),
    authUserId: String(decoded.authUserId),
    email: String(decoded.email),
    fullName: String(decoded.fullName),
    role: decoded.role as AdminJwtPayload['role'],
  };
}
