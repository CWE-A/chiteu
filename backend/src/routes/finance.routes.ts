import { Hono } from 'hono';
import { z } from 'zod';
import type {
  DateRangePreset,
  ReportMode,
  Transaction,
  Transfer,
} from '@shared/types';
import type { Env } from '../config/env';
import { AppError } from '../config/env';
import { authMiddleware, type AppVariables } from '../middleware/auth.middleware';
import {
  buildDashboardData,
  buildReportData,
  computeAccountsWithBalance,
  computeBudgetsWithProgress,
  parseBudgets,
  parseCategories,
  parseGoals,
  parseSettings,
  parseTransactions,
  parseTransfers,
} from '../services/finance.service';
import {
  appendRow,
  batchReadSheets,
  deleteRowById,
  initializeSpreadsheet,
  readSheet,
  SHEET_NAMES,
  updateRowById,
} from '../services/sheets.service';
import { getNowIsoVN, getNowTimeVN } from '../utils/date';

export const financeRoutes = new Hono<{
  Bindings: Env;
  Variables: AppVariables;
}>();

financeRoutes.use('*', authMiddleware);

function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown): T {
  const res = schema.safeParse(data);
  if (!res.success) {
    throw new AppError(
      res.error.errors[0]?.message || 'Dữ liệu đầu vào không hợp lệ.',
      'VALIDATION_ERROR',
      400,
      res.error.flatten()
    );
  }
  return res.data;
}

// --- SHEETS INIT & BACKUP ---
financeRoutes.post('/sheets/init', async (c) => {
  const user = c.get('user');
  const result = await initializeSpreadsheet(c.env, user.sub);
  return c.json({ success: true, data: result });
});

financeRoutes.get('/backup/export', async (c) => {
  const all = await batchReadSheets(c.env, [
    'Transactions',
    'Categories',
    'Accounts',
    'Budgets',
    'Goals',
    'Settings',
    'Transfers',
  ]);
  return c.json({
    success: true,
    data: {
      exported_at: getNowIsoVN(),
      sheets: all,
    },
  });
});

// --- DASHBOARD ---
financeRoutes.get('/dashboard', async (c) => {
  const preset = (c.req.query('preset') || 'this_month') as DateRangePreset;
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');

  const sheets = await batchReadSheets(c.env, [
    'Transactions',
    'Categories',
    'Accounts',
    'Transfers',
  ]);
  const transactions = parseTransactions(sheets.Transactions);
  const categories = parseCategories(sheets.Categories);
  const transfers = parseTransfers(sheets.Transfers);
  const accounts = computeAccountsWithBalance(
    sheets.Accounts,
    transactions,
    transfers
  );

  const data = buildDashboardData(
    transactions,
    categories,
    accounts,
    preset,
    startDate,
    endDate
  );
  return c.json({ success: true, data });
});

// --- TRANSACTIONS ---
const txSchema = z.object({
  transaction_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  transaction_time: z.string().optional(),
  type: z.enum(['income', 'expense']),
  description: z.string().min(1, 'Tên giao dịch không được để trống.'),
  amount: z.number().int().positive('Số tiền phải là số nguyên dương.'),
  category_id: z.string().min(1),
  account_id: z.string().min(1),
  note: z.string().optional(),
  source: z.enum(['form', 'chatbot']).optional(),
  idempotency_key: z.string().optional(),
});

financeRoutes.get('/transactions', async (c) => {
  const rows = await readSheet(c.env, 'Transactions');
  let list = parseTransactions(rows);

  const q = c.req.query('q')?.toLowerCase().trim();
  const type = c.req.query('type');
  const categoryId = c.req.query('categoryId');
  const accountId = c.req.query('accountId');
  const startDate = c.req.query('startDate');
  const endDate = c.req.query('endDate');
  const month = c.req.query('month') ? Number(c.req.query('month')) : undefined;
  const year = c.req.query('year') ? Number(c.req.query('year')) : undefined;
  const minAmount = c.req.query('minAmount')
    ? Number(c.req.query('minAmount'))
    : undefined;
  const maxAmount = c.req.query('maxAmount')
    ? Number(c.req.query('maxAmount'))
    : undefined;
  const page = Math.max(1, Number(c.req.query('page') || 1));
  const limit = Math.min(100, Math.max(1, Number(c.req.query('limit') || 15)));

  if (q) {
    list = list.filter(
      (t) =>
        t.description.toLowerCase().includes(q) ||
        t.note.toLowerCase().includes(q)
    );
  }
  if (type === 'income' || type === 'expense') {
    list = list.filter((t) => t.type === type);
  }
  if (categoryId) list = list.filter((t) => t.category_id === categoryId);
  if (accountId) list = list.filter((t) => t.account_id === accountId);
  if (startDate) list = list.filter((t) => t.transaction_date >= startDate);
  if (endDate) list = list.filter((t) => t.transaction_date <= endDate);
  if (year && month) {
    const prefix = `${year}-${String(month).padStart(2, '0')}`;
    list = list.filter((t) => t.transaction_date.startsWith(prefix));
  } else if (year) {
    list = list.filter((t) => t.transaction_date.startsWith(`${year}-`));
  }
  if (minAmount !== undefined) list = list.filter((t) => t.amount >= minAmount);
  if (maxAmount !== undefined) list = list.filter((t) => t.amount <= maxAmount);

  list.sort((a, b) =>
    `${b.transaction_date} ${b.transaction_time}`.localeCompare(
      `${a.transaction_date} ${a.transaction_time}`
    )
  );

  const total = list.length;
  const totalPages = Math.max(1, Math.ceil(total / limit));
  const items = list.slice((page - 1) * limit, page * limit);

  return c.json({
    success: true,
    data: { items, total, page, limit, totalPages },
  });
});

financeRoutes.post('/transactions', async (c) => {
  const input = parseOrThrow(txSchema, await c.req.json().catch(() => ({})));
  const user = c.get('user');

  if (input.idempotency_key) {
    const existing = parseTransactions(await readSheet(c.env, 'Transactions'));
    const dup = existing.find(
      (t) => t.idempotency_key === input.idempotency_key
    );
    if (dup) {
      return c.json({ success: true, data: dup });
    }
  }

  const nowIso = getNowIsoVN();
  const tx: Transaction = {
    id: crypto.randomUUID(),
    user_id: user.sub,
    transaction_date: input.transaction_date,
    transaction_time: input.transaction_time || getNowTimeVN(),
    type: input.type,
    description: input.description.trim(),
    amount: input.amount,
    category_id: input.category_id,
    account_id: input.account_id,
    note: input.note?.trim() || '',
    source: input.source || 'form',
    status: 'active',
    created_at: nowIso,
    updated_at: nowIso,
    idempotency_key: input.idempotency_key || '',
  };

  await appendRow(
    c.env,
    SHEET_NAMES.Transactions,
    tx as unknown as Record<string, unknown>
  );
  return c.json({ success: true, data: tx }, 201);
});

financeRoutes.put('/transactions/:id', async (c) => {
  const id = c.req.param('id');
  const input = parseOrThrow(
    txSchema.partial(),
    await c.req.json().catch(() => ({}))
  );
  const nowIso = getNowIsoVN();

  const updated = await updateRowById(c.env, 'Transactions', id, (cur) => ({
    ...cur,
    ...input,
    updated_at: nowIso,
  }));

  return c.json({ success: true, data: updated });
});

financeRoutes.delete('/transactions/:id', async (c) => {
  const id = c.req.param('id');
  const nowIso = getNowIsoVN();
  await updateRowById(c.env, 'Transactions', id, (cur) => ({
    ...cur,
    status: 'deleted',
    updated_at: nowIso,
  }));
  return c.json({ success: true, data: { deleted: true } });
});

// --- CATEGORIES ---
const categorySchema = z.object({
  name: z.string().min(1, 'Tên danh mục không được để trống.'),
  type: z.enum(['income', 'expense']),
  icon: z.string().min(1),
  color: z.string().min(1),
  sort_order: z.number().int().optional(),
});

financeRoutes.get('/categories', async (c) => {
  const rows = await readSheet(c.env, 'Categories');
  return c.json({ success: true, data: parseCategories(rows) });
});

financeRoutes.post('/categories', async (c) => {
  const input = parseOrThrow(
    categorySchema,
    await c.req.json().catch(() => ({}))
  );
  const user = c.get('user');
  const nowIso = getNowIsoVN();
  const record = {
    id: crypto.randomUUID(),
    user_id: user.sub,
    name: input.name.trim(),
    type: input.type,
    icon: input.icon,
    color: input.color,
    is_default: false,
    sort_order: input.sort_order ?? 99,
    created_at: nowIso,
    updated_at: nowIso,
  };
  await appendRow(c.env, 'Categories', record);
  return c.json({ success: true, data: record }, 201);
});

financeRoutes.put('/categories/:id', async (c) => {
  const id = c.req.param('id');
  const input = parseOrThrow(
    categorySchema.partial(),
    await c.req.json().catch(() => ({}))
  );
  const updated = await updateRowById(c.env, 'Categories', id, (cur) => ({
    ...cur,
    ...input,
    updated_at: getNowIsoVN(),
  }));
  return c.json({ success: true, data: updated });
});

financeRoutes.delete('/categories/:id', async (c) => {
  const id = c.req.param('id');
  const txs = parseTransactions(await readSheet(c.env, 'Transactions'));
  if (txs.some((t) => t.category_id === id)) {
    throw new AppError(
      'Không thể xóa danh mục đang được giao dịch sử dụng. Vui lòng chuyển các giao dịch liên quan sang danh mục khác trước.',
      'CATEGORY_IN_USE',
      409
    );
  }
  await deleteRowById(c.env, 'Categories', id);
  return c.json({ success: true, data: { deleted: true } });
});

// --- ACCOUNTS & TRANSFERS ---
const accountSchema = z.object({
  name: z.string().min(1, 'Tên tài khoản không được để trống.'),
  type: z.enum(['cash', 'bank', 'momo', 'zalopay', 'credit_card', 'other']),
  initial_balance: z.number().int(),
  note: z.string().optional(),
  is_active: z.boolean().optional(),
});

financeRoutes.get('/accounts', async (c) => {
  const sheets = await batchReadSheets(c.env, [
    'Accounts',
    'Transactions',
    'Transfers',
  ]);
  const transactions = parseTransactions(sheets.Transactions);
  const transfers = parseTransfers(sheets.Transfers);
  const accounts = computeAccountsWithBalance(
    sheets.Accounts,
    transactions,
    transfers
  );
  return c.json({ success: true, data: accounts });
});

financeRoutes.post('/accounts', async (c) => {
  const input = parseOrThrow(
    accountSchema,
    await c.req.json().catch(() => ({}))
  );
  const user = c.get('user');
  const nowIso = getNowIsoVN();
  const record = {
    id: crypto.randomUUID(),
    user_id: user.sub,
    name: input.name.trim(),
    type: input.type,
    initial_balance: input.initial_balance,
    note: input.note?.trim() || '',
    is_active: true,
    created_at: nowIso,
    updated_at: nowIso,
  };
  await appendRow(c.env, 'Accounts', record);
  return c.json(
    {
      success: true,
      data: { ...record, current_balance: input.initial_balance },
    },
    201
  );
});

financeRoutes.put('/accounts/:id', async (c) => {
  const id = c.req.param('id');
  const input = parseOrThrow(
    accountSchema.partial(),
    await c.req.json().catch(() => ({}))
  );
  const updated = await updateRowById(c.env, 'Accounts', id, (cur) => ({
    ...cur,
    ...input,
    updated_at: getNowIsoVN(),
  }));
  return c.json({ success: true, data: updated });
});

financeRoutes.delete('/accounts/:id', async (c) => {
  const id = c.req.param('id');
  const sheets = await batchReadSheets(c.env, ['Transactions', 'Transfers']);
  const txs = parseTransactions(sheets.Transactions);
  const trfs = parseTransfers(sheets.Transfers);

  if (
    txs.some((t) => t.account_id === id) ||
    trfs.some((tr) => tr.from_account_id === id || tr.to_account_id === id)
  ) {
    throw new AppError(
      'Không thể xóa tài khoản đang có giao dịch hoặc lịch sử chuyển tiền.',
      'ACCOUNT_IN_USE',
      409
    );
  }
  await deleteRowById(c.env, 'Accounts', id);
  return c.json({ success: true, data: { deleted: true } });
});

const transferSchema = z.object({
  transfer_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  transfer_time: z.string().optional(),
  from_account_id: z.string().min(1),
  to_account_id: z.string().min(1),
  amount: z.number().int().positive('Số tiền chuyển phải lớn hơn 0.'),
  note: z.string().optional(),
});

financeRoutes.get('/transfers', async (c) => {
  const rows = await readSheet(c.env, 'Transfers');
  const list = parseTransfers(rows).sort((a, b) =>
    `${b.transfer_date} ${b.transfer_time}`.localeCompare(
      `${a.transfer_date} ${a.transfer_time}`
    )
  );
  return c.json({ success: true, data: list });
});

financeRoutes.post('/transfers', async (c) => {
  const input = parseOrThrow(
    transferSchema,
    await c.req.json().catch(() => ({}))
  );
  if (input.from_account_id === input.to_account_id) {
    throw new AppError(
      'Tài khoản nguồn và tài khoản đích phải khác nhau.',
      'INVALID_TRANSFER',
      400
    );
  }
  const user = c.get('user');
  const nowIso = getNowIsoVN();
  const transfer: Transfer = {
    id: crypto.randomUUID(),
    user_id: user.sub,
    transfer_date: input.transfer_date,
    transfer_time: input.transfer_time || getNowTimeVN(),
    from_account_id: input.from_account_id,
    to_account_id: input.to_account_id,
    amount: input.amount,
    note: input.note?.trim() || '',
    status: 'active',
    created_at: nowIso,
    updated_at: nowIso,
  };
  await appendRow(
    c.env,
    'Transfers',
    transfer as unknown as Record<string, unknown>
  );
  return c.json({ success: true, data: transfer }, 201);
});

financeRoutes.delete('/transfers/:id', async (c) => {
  const id = c.req.param('id');
  await updateRowById(c.env, 'Transfers', id, (cur) => ({
    ...cur,
    status: 'deleted',
    updated_at: getNowIsoVN(),
  }));
  return c.json({ success: true, data: { deleted: true } });
});

// --- BUDGETS ---
const budgetSchema = z.object({
  category_id: z.string().min(1),
  month: z.number().int().min(1).max(12),
  year: z.number().int().min(2000).max(2100),
  amount_limit: z.number().int().positive(),
  note: z.string().optional(),
});

financeRoutes.get('/budgets', async (c) => {
  const now = new Date();
  const month = Number(c.req.query('month') || now.getMonth() + 1);
  const year = Number(c.req.query('year') || now.getFullYear());

  const sheets = await batchReadSheets(c.env, [
    'Budgets',
    'Categories',
    'Transactions',
  ]);
  const budgets = parseBudgets(sheets.Budgets);
  const categories = parseCategories(sheets.Categories);
  const transactions = parseTransactions(sheets.Transactions);

  const data = computeBudgetsWithProgress(
    budgets,
    categories,
    transactions,
    month,
    year
  );
  return c.json({ success: true, data });
});

financeRoutes.post('/budgets', async (c) => {
  const input = parseOrThrow(
    budgetSchema,
    await c.req.json().catch(() => ({}))
  );
  const user = c.get('user');
  const nowIso = getNowIsoVN();
  const record = {
    id: crypto.randomUUID(),
    user_id: user.sub,
    category_id: input.category_id,
    month: input.month,
    year: input.year,
    amount_limit: input.amount_limit,
    note: input.note?.trim() || '',
    created_at: nowIso,
    updated_at: nowIso,
  };
  await appendRow(c.env, 'Budgets', record);
  return c.json({ success: true, data: record }, 201);
});

financeRoutes.put('/budgets/:id', async (c) => {
  const id = c.req.param('id');
  const input = parseOrThrow(
    budgetSchema.partial(),
    await c.req.json().catch(() => ({}))
  );
  const updated = await updateRowById(c.env, 'Budgets', id, (cur) => ({
    ...cur,
    ...input,
    updated_at: getNowIsoVN(),
  }));
  return c.json({ success: true, data: updated });
});

financeRoutes.delete('/budgets/:id', async (c) => {
  const id = c.req.param('id');
  await deleteRowById(c.env, 'Budgets', id);
  return c.json({ success: true, data: { deleted: true } });
});

// --- GOALS ---
const goalSchema = z.object({
  name: z.string().min(1),
  target_amount: z.number().int().positive(),
  current_amount: z.number().int().min(0).optional(),
  start_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  target_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  status: z.enum(['active', 'completed', 'paused']).optional(),
  note: z.string().optional(),
});

financeRoutes.get('/goals', async (c) => {
  const rows = await readSheet(c.env, 'Goals');
  return c.json({ success: true, data: parseGoals(rows) });
});

financeRoutes.post('/goals', async (c) => {
  const input = parseOrThrow(goalSchema, await c.req.json().catch(() => ({})));
  const user = c.get('user');
  const nowIso = getNowIsoVN();
  const curAmt = input.current_amount ?? 0;
  const record = {
    id: crypto.randomUUID(),
    user_id: user.sub,
    name: input.name.trim(),
    target_amount: input.target_amount,
    current_amount: curAmt,
    start_date: input.start_date,
    target_date: input.target_date,
    status: curAmt >= input.target_amount ? 'completed' : 'active',
    note: input.note?.trim() || '',
    created_at: nowIso,
    updated_at: nowIso,
  };
  await appendRow(c.env, 'Goals', record);
  return c.json({ success: true, data: record }, 201);
});

financeRoutes.put('/goals/:id', async (c) => {
  const id = c.req.param('id');
  const input = parseOrThrow(
    goalSchema.partial(),
    await c.req.json().catch(() => ({}))
  );
  const updated = await updateRowById(c.env, 'Goals', id, (cur) => ({
    ...cur,
    ...input,
    updated_at: getNowIsoVN(),
  }));
  return c.json({ success: true, data: updated });
});

financeRoutes.post('/goals/:id/contribute', async (c) => {
  const id = c.req.param('id');
  const input = parseOrThrow(
    z.object({ amount: z.number().int().positive() }),
    await c.req.json().catch(() => ({}))
  );
  const updated = await updateRowById(c.env, 'Goals', id, (cur) => {
    const nextAmt = Math.round(Number(cur.current_amount) || 0) + input.amount;
    const targetAmt = Math.round(Number(cur.target_amount) || 0);
    return {
      ...cur,
      current_amount: nextAmt,
      status: nextAmt >= targetAmt ? 'completed' : cur.status,
      updated_at: getNowIsoVN(),
    };
  });
  return c.json({ success: true, data: updated });
});

financeRoutes.delete('/goals/:id', async (c) => {
  const id = c.req.param('id');
  await deleteRowById(c.env, 'Goals', id);
  return c.json({ success: true, data: { deleted: true } });
});

// --- REPORTS ---
financeRoutes.get('/reports', async (c) => {
  const mode = (c.req.query('mode') || 'month') as ReportMode;
  const date = c.req.query('date');
  const month = c.req.query('month') ? Number(c.req.query('month')) : undefined;
  const quarter = c.req.query('quarter')
    ? Number(c.req.query('quarter'))
    : undefined;
  const year = c.req.query('year') ? Number(c.req.query('year')) : undefined;

  const sheets = await batchReadSheets(c.env, [
    'Transactions',
    'Categories',
    'Accounts',
    'Transfers',
  ]);
  const transactions = parseTransactions(sheets.Transactions);
  const categories = parseCategories(sheets.Categories);
  const transfers = parseTransfers(sheets.Transfers);
  const accounts = computeAccountsWithBalance(
    sheets.Accounts,
    transactions,
    transfers
  );

  const data = buildReportData(transactions, categories, accounts, mode, {
    date,
    month,
    quarter,
    year,
  });
  return c.json({ success: true, data });
});

// --- SETTINGS ---
financeRoutes.get('/settings', async (c) => {
  const rows = await readSheet(c.env, 'Settings');
  return c.json({ success: true, data: parseSettings(rows) });
});

financeRoutes.put('/settings', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as Record<string, unknown>;
  const user = c.get('user');
  const rows = await readSheet(c.env, 'Settings');
  const nowIso = getNowIsoVN();

  for (const [key, val] of Object.entries(body)) {
    const existing = rows.find((r) => r.key === key);
    if (existing) {
      await updateRowById(c.env, 'Settings', existing.id, (cur) => ({
        ...cur,
        value: String(val),
        updated_at: nowIso,
      }));
    } else {
      await appendRow(c.env, 'Settings', {
        id: crypto.randomUUID(),
        user_id: user.sub,
        key,
        value: String(val),
        updated_at: nowIso,
      });
    }
  }

  const refreshed = await readSheet(c.env, 'Settings');
  return c.json({ success: true, data: parseSettings(refreshed) });
});
