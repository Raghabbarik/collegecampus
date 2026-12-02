import { NextFunction, Request, Response } from 'express';
import { env } from '../config/env';
import { getSupabaseAdmin } from '../config/supabase';
import { verifyAdminJwt } from '../utils/jwt';

export interface AuthenticatedAdmin {
  id: string;
  authUserId: string;
  email: string;
  fullName: string;
  role: 'super_admin' | 'admin' | 'editor';
}

export interface AuthenticatedRequest extends Request {
  admin?: AuthenticatedAdmin;
}

interface CachedAdminEntry {
  admin: AuthenticatedAdmin;
  expiresAt: number;
}

const ADMIN_CACHE_TTL_MS = 30_000;
const adminCache = new Map<string, CachedAdminEntry>();

export function invalidateAdminCache(adminId?: string): void {
  if (adminId) {
    adminCache.delete(adminId);
  } else {
    adminCache.clear();
  }
}

function extractJwtFromRequest(req: Request): string | null {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    if (token) return token;
  }

  const cookieToken = req.cookies?.[env.jwtCookieName];
  if (typeof cookieToken === 'string' && cookieToken.trim()) {
    return cookieToken.trim();
  }

  return null;
}

export async function requireAdminAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): Promise<void> {
  const supabase = getSupabaseAdmin();
  if (!supabase) {
    console.error('[Auth Middleware] Missing Supabase server credentials.');
    res.status(503).json({
      error: 'Service Unavailable',
      message: 'Authentication service is temporarily unavailable.',
    });
    return;
  }

  const token = extractJwtFromRequest(req);
  if (!token) {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Authentication token is required.',
    });
    return;
  }

  try {
    const payload = verifyAdminJwt(token);

    const cached = adminCache.get(payload.sub);
    if (cached && cached.expiresAt > Date.now()) {
      req.admin = cached.admin;
      next();
      return;
    }

    const { data: adminRecord, error: adminError } = await supabase
      .from('admins')
      .select('id, auth_user_id, email, full_name, role, is_active')
      .eq('id', payload.sub)
      .maybeSingle();

    if (adminError) {
      res.status(500).json({
        error: 'Authorization lookup failed',
        message: adminError.message,
      });
      return;
    }

    if (!adminRecord || !adminRecord.is_active) {
      adminCache.delete(payload.sub);
      res.status(403).json({
        error: 'Forbidden',
        message: 'Your account does not have active administrator access.',
      });
      return;
    }

    const authenticatedAdmin: AuthenticatedAdmin = {
      id: adminRecord.id,
      authUserId: adminRecord.auth_user_id,
      email: adminRecord.email,
      fullName: adminRecord.full_name,
      role: adminRecord.role,
    };

    adminCache.set(payload.sub, {
      admin: authenticatedAdmin,
      expiresAt: Date.now() + ADMIN_CACHE_TTL_MS,
    });

    req.admin = authenticatedAdmin;
    next();
  } catch {
    res.status(401).json({
      error: 'Unauthorized',
      message: 'Invalid or expired authentication token.',
    });
  }
}
