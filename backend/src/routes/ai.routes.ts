import { Hono } from 'hono';
import { z } from 'zod';
import type { Transaction } from '@shared/types';
import type { Env } from '../config/env';
import { AppError } from '../config/env';
import { authMiddleware, type AppVariables } from '../middleware/auth.middleware';
import { handleAiChat } from '../services/ai.service';
import {
  computeAccountsWithBalance,
  parseCategories,
  parseSettings,
  parseTransactions,
  parseTransfers,
} from '../services/finance.service';
import {
  appendRow,
  batchReadSheets,
  SHEET_NAMES,
} from '../services/sheets.service';
import { getNowIsoVN, getNowTimeVN } from '../utils/date';

export const aiRoutes = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

aiRoutes.use('*', authMiddleware);

const chatSchema = z.object({
  message: z.string().min(1, 'Tin nhắn không được để trống.'),
  request_id: z.string().min(1),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        content: z.string(),
      })
    )
    .optional(),
});

const confirmSchema = z.object({
  type: z.enum(['income', 'expense']),
  description: z.string().min(1),
  amount: z.number().int().positive(),
  category_id: z.string().min(1),
  account_id: z.string().min(1),
  transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  transaction_time: z.string().optional(),
  note: z.string().optional(),
  idempotency_key: z.string().optional(),
});

aiRoutes.post('/chat', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = chatSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError(
      parsed.error.errors[0]?.message || 'Yêu cầu không hợp lệ.',
      'VALIDATION_ERROR',
      400
    );
  }

  const user = c.get('user');
  const sheets = await batchReadSheets(c.env, [
    'Transactions',
    'Categories',
    'Accounts',
    'Transfers',
    'Settings',
  ]);

  const transactions = parseTransactions(sheets.Transactions);
  const categories = parseCategories(sheets.Categories);
  const transfers = parseTransfers(sheets.Transfers);
  const accounts = computeAccountsWithBalance(
    sheets.Accounts,
    transactions,
    transfers
  );
  const settings = parseSettings(sheets.Settings);

  const result = await handleAiChat(c.env, user.sub, parsed.data, {
    transactions,
    categories,
    accounts,
    settings,
  });

  return c.json({ success: true, data: result });
});

aiRoutes.post('/confirm', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const parsed = confirmSchema.safeParse(body);
  if (!parsed.success) {
    throw new AppError(
      parsed.error.errors[0]?.message || 'Dữ liệu xác nhận không hợp lệ.',
      'VALIDATION_ERROR',
      400
    );
  }

  const user = c.get('user');
  const nowIso = getNowIsoVN();
  const tx: Transaction = {
    id: crypto.randomUUID(),
    user_id: user.sub,
    transaction_date: parsed.data.transaction_date,
    transaction_time: parsed.data.transaction_time || getNowTimeVN(),
    type: parsed.data.type,
    description: parsed.data.description.trim(),
    amount: parsed.data.amount,
    category_id: parsed.data.category_id,
    account_id: parsed.data.account_id,
    note: parsed.data.note?.trim() || '',
    source: 'chatbot',
    status: 'active',
    created_at: nowIso,
    updated_at: nowIso,
    idempotency_key: parsed.data.idempotency_key,
  };

  await appendRow(
    c.env,
    SHEET_NAMES.Transactions,
    tx as unknown as Record<string, unknown>
  );

  return c.json({ success: true, data: tx });
});
