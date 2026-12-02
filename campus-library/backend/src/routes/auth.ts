import { Router, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { env } from '../config/env';
import { createSupabaseAuthClient, getSupabaseAdmin } from '../config/supabase';
import { AuthenticatedRequest, requireAdminAuth } from '../middleware/auth';
import { signAdminJwt } from '../utils/jwt';

const authRouter = Router();

const loginSchema = z.object({
  email: z.string().trim().email('Please enter a valid email address.'),
  password: z.string().min(6, 'Password must be at least 6 characters.'),
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 15,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: {
    error: 'Too Many Requests',
    message: 'Too many login attempts. Please wait 15 minutes and try again.',
  },
});

function getCookieOptions() {
  const isProd = env.nodeEnv === 'production';
  return {
    httpOnly: true,
    sameSite: (isProd ? 'none' : 'lax') as 'none' | 'lax',
    secure: isProd,
    maxAge: 8 * 60 * 60 * 1000,
    path: '/',
  };
}

authRouter.post('/login', loginLimiter, async (req: Request, res: Response) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation Error',
      message: parsed.error.issues[0]?.message || 'Invalid email or password format.',
    });
    return;
  }

  const supabaseAdmin = getSupabaseAdmin();
  const authClient = createSupabaseAuthClient();
  if (!supabaseAdmin || !authClient) {
    console.error('[Auth] Missing Supabase server credentials.');
    res.status(503).json({
      error: 'Service Unavailable',
      message: 'Authentication service is temporarily unavailable. Please contact the administrator.',
    });
    return;
  }

  if (!env.jwtSecret || env.jwtSecret.length < 32) {
    console.error('[Auth] JWT_SECRET is missing or shorter than 32 characters.');
    res.status(503).json({
      error: 'Service Unavailable',
      message: 'Authentication service is temporarily unavailable. Please contact the administrator.',
    });
    return;
  }

  const { email, password } = parsed.data;

  try {
    const { data: authData, error: authError } = await authClient.auth.signInWithPassword({
      email,
      password,
    });

    if (authError || !authData.user) {
      res.status(401).json({
        error: 'Unauthorized',
        message: 'Invalid email or password.',
      });
      return;
    }

    const { data: adminRecord, error: adminError } = await supabaseAdmin
      .from('admins')
      .select('id, auth_user_id, email, full_name, role, is_active')
      .eq('auth_user_id', authData.user.id)
      .maybeSingle();

    if (adminError) {
      res.status(500).json({
        error: 'Database Error',
        message: adminError.message,
      });
      return;
    }

    if (!adminRecord || !adminRecord.is_active) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'This account does not have active administrator access.',
      });
      return;
    }

    await supabaseAdmin
      .from('admins')
      .update({ last_login_at: new Date().toISOString() })
      .eq('id', adminRecord.id);

    await supabaseAdmin.from('activity_logs').insert({
      actor_type: 'admin',
      admin_id: adminRecord.id,
      action: 'admin_login',
      entity_type: 'admins',
      entity_id: adminRecord.id,
      metadata: { email: adminRecord.email },
    });

    const token = signAdminJwt({
      sub: adminRecord.id,
      authUserId: adminRecord.auth_user_id,
      email: adminRecord.email,
      fullName: adminRecord.full_name,
      role: adminRecord.role,
    });

    res.cookie(env.jwtCookieName, token, getCookieOptions());

    res.json({
      token,
      admin: {
        id: adminRecord.id,
        authUserId: adminRecord.auth_user_id,
        email: adminRecord.email,
        fullName: adminRecord.full_name,
        role: adminRecord.role,
      },
    });
  } catch (err) {
    res.status(500).json({
      error: 'Authentication Failed',
      message: err instanceof Error ? err.message : 'Unable to complete login.',
    });
  }
});

authRouter.post('/logout', (_req: Request, res: Response) => {
  res.clearCookie(env.jwtCookieName, {
    httpOnly: true,
    sameSite: env.nodeEnv === 'production' ? 'none' : 'lax',
    secure: env.nodeEnv === 'production',
    path: '/',
  });
  res.json({ success: true });
});

authRouter.get('/me', requireAdminAuth, (req: AuthenticatedRequest, res: Response) => {
  res.json({ admin: req.admin });
});

export { authRouter };
