import { Hono } from 'hono';
import { cors } from 'hono/cors';
import type { Env } from './config/env';
import { AppError } from './config/env';
import type { AppVariables } from './middleware/auth.middleware';
import { authRoutes } from './routes/auth.routes';
import { financeRoutes } from './routes/finance.routes';
import { aiRoutes } from './routes/ai.routes';

const app = new Hono<{ Bindings: Env; Variables: AppVariables }>();

app.use('*', async (c, next) => {
  const origin = c.env.CORS_ORIGIN || '*';
  const middleware = cors({
    origin,
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowHeaders: ['Content-Type', 'Authorization'],
  });
  return middleware(c, next);
});

app.onError((err, c) => {
  if (err instanceof AppError) {
    return c.json(
      {
        success: false,
        error: {
          code: err.code,
          message: err.message,
          details: err.details,
        },
      },
      err.status as 400
    );
  }
  console.error('Unhandled error:', err);
  return c.json(
    {
      success: false,
      error: {
        code: 'INTERNAL_ERROR',
        message: 'Đã xảy ra lỗi hệ thống không mong muốn.',
      },
    },
    500
  );
});

app.get('/api/health', (c) => {
  const sheetsConfigured = Boolean(
    c.env.GOOGLE_SPREADSHEET_ID &&
      c.env.GOOGLE_SERVICE_ACCOUNT_EMAIL &&
      c.env.GOOGLE_PRIVATE_KEY
  );
  return c.json({
    success: true,
    data: {
      status: 'ok',
      sheetsConnected: sheetsConfigured,
    },
  });
});

app.route('/api/auth', authRoutes);
app.route('/api/ai', aiRoutes);
app.route('/api', financeRoutes);

export default app;
