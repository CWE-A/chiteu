import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../config/env';
import { AppError } from '../config/env';
import { authMiddleware, type AppVariables } from '../middleware/auth.middleware';
import { getJwtSecret, signJwt } from '../services/auth.service';

export const authRoutes = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

const loginSchema = z.object({
  passcode: z.string().min(1, 'Vui lòng nhập mã truy cập.'),
});

authRoutes.post('/login', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = loginSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError(
      parsed.error.errors[0]?.message || 'Dữ liệu không hợp lệ.',
      'VALIDATION_ERROR',
      400
    );
  }

  const expected = c.env.APP_PASSCODE;
  if (!expected) {
    throw new AppError(
      'APP_PASSCODE chưa được cấu hình ở backend.',
      'SERVER_CONFIG_ERROR',
      500
    );
  }

  if (parsed.data.passcode !== expected) {
    throw new AppError('Mã truy cập không đúng.', 'INVALID_CREDENTIALS', 401);
  }

  const user = {
    id: c.env.DEFAULT_USER_ID || 'user_personal_01',
    name: c.env.DEFAULT_USER_NAME || 'Cá nhân',
    email: c.env.DEFAULT_USER_EMAIL || 'personal@local',
  };

  const token = await signJwt(
    { sub: user.id, name: user.name, email: user.email },
    getJwtSecret(c.env)
  );

  return c.json({
    success: true,
    data: { token, user },
  });
});

authRoutes.get('/me', authMiddleware, (c) => {
  const payload = c.get('user');
  return c.json({
    success: true,
    data: {
      user: {
        id: payload.sub,
        name: payload.name,
        email: payload.email,
      },
    },
  });
});
