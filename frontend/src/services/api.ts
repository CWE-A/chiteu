import type {
  Account,
  AiChatRequest,
  AiChatResponse,
  ApiResponse,
  AppSettings,
  AuthUser,
  BudgetWithProgress,
  Category,
  ContributeGoalInput,
  CreateAccountInput,
  CreateBudgetInput,
  CreateCategoryInput,
  CreateGoalInput,
  CreateTransactionInput,
  CreateTransferInput,
  DashboardData,
  DateRangePreset,
  Goal,
  PaginatedResult,
  ReportData,
  ReportMode,
  Transaction,
  TransactionFilter,
  Transfer,
  UpdateAccountInput,
  UpdateBudgetInput,
  UpdateCategoryInput,
  UpdateGoalInput,
  UpdateTransactionInput,
} from '@shared/types';

const API_BASE = import.meta.env.VITE_API_URL || '';

export class ApiError extends Error {
  code: string;
  status: number;

  constructor(message: string, code = 'API_ERROR', status = 500) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

function getToken(): string | null {
  return localStorage.getItem('auth_token');
}

export function setAuthToken(token: string | null) {
  if (token) {
    localStorage.setItem('auth_token', token);
  } else {
    localStorage.removeItem('auth_token');
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...options,
      headers,
    });
  } catch {
    throw new ApiError(
      'Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng.',
      'NETWORK_ERROR',
      0
    );
  }

  const json = (await res.json().catch(() => null)) as ApiResponse<T> | null;
  if (!res.ok || !json?.success) {
    const errMsg =
      json?.error?.message || `Lỗi máy chủ (${res.status})`;
    const errCode = json?.error?.code || 'HTTP_ERROR';
    if (res.status === 401) {
      setAuthToken(null);
    }
    throw new ApiError(errMsg, errCode, res.status);
  }

  return json.data as T;
}

function buildQuery(params: Record<string, unknown>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') {
      sp.set(k, String(v));
    }
  }
  const str = sp.toString();
  return str ? `?${str}` : '';
}

export const api = {
  // Auth
  login: (passcode: string) =>
    request<{ token: string; user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ passcode }),
    }),
  me: () => request<{ user: AuthUser }>('/api/auth/me'),

  // System
  health: () =>
    request<{ status: string; sheetsConnected: boolean }>('/api/health'),
  initSheets: () =>
    request<{ initialized: boolean; message: string }>('/api/sheets/init', {
      method: 'POST',
    }),

  // Dashboard
  getDashboard: (params: {
    preset: DateRangePreset;
    startDate?: string;
    endDate?: string;
  }) => request<DashboardData>(`/api/dashboard${buildQuery(params)}`),

  // Transactions
  getTransactions: (filter: TransactionFilter) =>
    request<PaginatedResult<Transaction>>(
      `/api/transactions${buildQuery(filter as Record<string, unknown>)}`
    ),
  createTransaction: (input: CreateTransactionInput) =>
    request<Transaction>('/api/transactions', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateTransaction: (id: string, input: UpdateTransactionInput) =>
    request<Transaction>(`/api/transactions/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  deleteTransaction: (id: string) =>
    request<{ deleted: boolean }>(`/api/transactions/${id}`, {
      method: 'DELETE',
    }),

  // Categories
  getCategories: () => request<Category[]>('/api/categories'),
  createCategory: (input: CreateCategoryInput) =>
    request<Category>('/api/categories', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateCategory: (id: string, input: UpdateCategoryInput) =>
    request<Category>(`/api/categories/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  deleteCategory: (id: string) =>
    request<{ deleted: boolean }>(`/api/categories/${id}`, {
      method: 'DELETE',
    }),

  // Accounts & Transfers
  getAccounts: () => request<Account[]>('/api/accounts'),
  createAccount: (input: CreateAccountInput) =>
    request<Account>('/api/accounts', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateAccount: (id: string, input: UpdateAccountInput) =>
    request<Account>(`/api/accounts/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  deleteAccount: (id: string) =>
    request<{ deleted: boolean }>(`/api/accounts/${id}`, {
      method: 'DELETE',
    }),
  getTransfers: () => request<Transfer[]>('/api/transfers'),
  createTransfer: (input: CreateTransferInput) =>
    request<Transfer>('/api/transfers', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  deleteTransfer: (id: string) =>
    request<{ deleted: boolean }>(`/api/transfers/${id}`, {
      method: 'DELETE',
    }),

  // Budgets
  getBudgets: (month: number, year: number) =>
    request<BudgetWithProgress[]>(`/api/budgets${buildQuery({ month, year })}`),
  createBudget: (input: CreateBudgetInput) =>
    request<BudgetWithProgress>('/api/budgets', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateBudget: (id: string, input: UpdateBudgetInput) =>
    request<BudgetWithProgress>(`/api/budgets/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  deleteBudget: (id: string) =>
    request<{ deleted: boolean }>(`/api/budgets/${id}`, {
      method: 'DELETE',
    }),

  // Goals
  getGoals: () => request<Goal[]>('/api/goals'),
  createGoal: (input: CreateGoalInput) =>
    request<Goal>('/api/goals', {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateGoal: (id: string, input: UpdateGoalInput) =>
    request<Goal>(`/api/goals/${id}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  contributeGoal: (id: string, input: ContributeGoalInput) =>
    request<Goal>(`/api/goals/${id}/contribute`, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  deleteGoal: (id: string) =>
    request<{ deleted: boolean }>(`/api/goals/${id}`, {
      method: 'DELETE',
    }),

  // Reports
  getReports: (params: {
    mode: ReportMode;
    date?: string;
    month?: number;
    quarter?: number;
    year?: number;
  }) => request<ReportData>(`/api/reports${buildQuery(params)}`),

  // AI Chatbot
  aiChat: (payload: AiChatRequest) =>
    request<AiChatResponse>('/api/ai/chat', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  aiConfirm: (payload: CreateTransactionInput) =>
    request<Transaction>('/api/ai/confirm', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  // Settings & Backup
  getSettings: () => request<AppSettings>('/api/settings'),
  updateSettings: (input: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(input),
    }),
  exportBackup: () => request<Record<string, unknown>>('/api/backup/export'),
};
