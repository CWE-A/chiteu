import type { MiddlewareHandler } from 'hono';
import type { Env } from '../config/env';
import { AppError } from '../config/env';
import { getJwtSecret, verifyJwt, type JwtPayload } from '../services/auth.service';

export type AppVariables = {
  user: JwtPayload;
};

export const authMiddleware: MiddlewareHandler<{
  Bindings: Env;
  Variables: AppVariables;
}> = async (c, next) => {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Vui lòng đăng nhập để tiếp tục.', 'UNAUTHORIZED', 401);
  }
  const token = authHeader.slice(7).trim();
  const payload = await verifyJwt(token, getJwtSecret(c.env));
  c.set('user', payload);
  await next();
};
