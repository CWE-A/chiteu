import type { Env } from '../config/env';
import { AppError } from '../config/env';
import { getNowIsoVN } from '../utils/date';

export const SHEET_NAMES = {
  Transactions: 'Transactions',
  Categories: 'Categories',
  Accounts: 'Accounts',
  Budgets: 'Budgets',
  Goals: 'Goals',
  Settings: 'Settings',
  Transfers: 'Transfers',
} as const;

export type SheetName = (typeof SHEET_NAMES)[keyof typeof SHEET_NAMES];

export const SHEET_HEADERS: Record<SheetName, string[]> = {
  Transactions: [
    'id',
    'user_id',
    'transaction_date',
    'transaction_time',
    'type',
    'description',
    'amount',
    'category_id',
    'account_id',
    'note',
    'source',
    'status',
    'created_at',
    'updated_at',
    'idempotency_key',
  ],
  Categories: [
    'id',
    'user_id',
    'name',
    'type',
    'icon',
    'color',
    'is_default',
    'sort_order',
    'created_at',
    'updated_at',
  ],
  Accounts: [
    'id',
    'user_id',
    'name',
    'type',
    'initial_balance',
    'note',
    'is_active',
    'created_at',
    'updated_at',
  ],
  Budgets: [
    'id',
    'user_id',
    'category_id',
    'month',
    'year',
    'amount_limit',
    'note',
    'created_at',
    'updated_at',
  ],
  Goals: [
    'id',
    'user_id',
    'name',
    'target_amount',
    'current_amount',
    'start_date',
    'target_date',
    'status',
    'note',
    'created_at',
    'updated_at',
  ],
  Settings: ['id', 'user_id', 'key', 'value', 'updated_at'],
  Transfers: [
    'id',
    'user_id',
    'transfer_date',
    'transfer_time',
    'from_account_id',
    'to_account_id',
    'amount',
    'note',
    'status',
    'created_at',
    'updated_at',
  ],
};

// Token cache & initialization cache per Worker isolate
let cachedToken: { token: string; expiresAt: number } | null = null;
const initializedSpreadsheets = new Set<string>();

export function extractSpreadsheetId(raw: string | undefined): string {
  const cleaned = (raw || '').trim().replace(/^["']+|["']+$/g, '').trim();
  if (!cleaned) {
    throw new AppError(
      'GOOGLE_SPREADSHEET_ID chưa được cấu hình.',
      'SHEETS_NOT_CONFIGURED',
      503
    );
  }
  const urlMatch = cleaned.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  const id = urlMatch ? urlMatch[1] : cleaned;
  if (!/^[a-zA-Z0-9-_]+$/.test(id)) {
    throw new AppError(
      'GOOGLE_SPREADSHEET_ID không hợp lệ. Vui lòng kiểm tra lại ID hoặc URL Google Sheets.',
      'INVALID_SPREADSHEET_ID',
      400
    );
  }
  return id;
}

export function normalizePrivateKey(raw: string | undefined): string {
  const cleaned = (raw || '').trim().replace(/^["']+|["']+$/g, '').trim();
  return cleaned.replace(/\\n/g, '\n');
}

export function formatGoogleApiError(status: number, rawBody: string): string {
  const trimmed = rawBody.trim();
  if (
    trimmed.startsWith('<!DOCTYPE') ||
    trimmed.startsWith('<html') ||
    trimmed.includes('<html')
  ) {
    const titleMatch = trimmed.match(/<title[^>]*>([^<]+)<\/title>/i);
    const title = titleMatch ? titleMatch[1].trim() : '';
    return `Lỗi Google Sheets API (${status}): Không tìm thấy tệp hoặc URL không hợp lệ${title ? ` (${title})` : ''}. Vui lòng kiểm tra lại GOOGLE_SPREADSHEET_ID và quyền chia sẻ Editor cho Service Account.`;
  }
  try {
    const parsed = JSON.parse(trimmed) as { error?: { message?: string } };
    if (parsed?.error?.message) {
      return `Lỗi Google Sheets API (${status}): ${parsed.error.message}`;
    }
  } catch {
    // Not JSON, fall through
  }
  return `Lỗi Google Sheets API (${status}): ${trimmed.slice(0, 300)}`;
}

function base64UrlEncode(data: Uint8Array | string): string {
  const bytes =
    typeof data === 'string' ? new TextEncoder().encode(data) : data;
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const normalized = normalizePrivateKey(pem)
    .replace(/-----BEGIN PRIVATE KEY-----/, '')
    .replace(/-----END PRIVATE KEY-----/, '')
    .replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

async function getGoogleAccessToken(env: Env): Promise<string> {
  if (
    !env.GOOGLE_SPREADSHEET_ID ||
    !env.GOOGLE_SERVICE_ACCOUNT_EMAIL ||
    !env.GOOGLE_PRIVATE_KEY
  ) {
    throw new AppError(
      'Chưa cấu hình Google Sheets credentials (GOOGLE_SPREADSHEET_ID, GOOGLE_SERVICE_ACCOUNT_EMAIL, GOOGLE_PRIVATE_KEY).',
      'SHEETS_NOT_CONFIGURED',
      503
    );
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt > nowSec + 60) {
    return cachedToken.token;
  }

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: env.GOOGLE_SERVICE_ACCOUNT_EMAIL,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: 'https://oauth2.googleapis.com/token',
      exp: nowSec + 3600,
      iat: nowSec,
    })
  );

  const unsignedJwt = `${header}.${claim}`;
  const key = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(env.GOOGLE_PRIVATE_KEY),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sig = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    key,
    new TextEncoder().encode(unsignedJwt)
  );
  const assertion = `${unsignedJwt}.${base64UrlEncode(new Uint8Array(sig))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!tokenRes.ok) {
    const errText = await tokenRes.text();
    throw new AppError(
      `Không thể xác thực Google Service Account: ${errText}`,
      'GOOGLE_AUTH_FAILED',
      502
    );
  }

  const tokenData = (await tokenRes.json()) as {
    access_token: string;
    expires_in: number;
  };
  cachedToken = {
    token: tokenData.access_token,
    expiresAt: nowSec + (tokenData.expires_in || 3600),
  };
  return cachedToken.token;
}

async function sheetsFetch<T>(
  env: Env,
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = await getGoogleAccessToken(env);
  const spreadsheetId = extractSpreadsheetId(env.GOOGLE_SPREADSHEET_ID);
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(spreadsheetId)}${path}`;
  const res = await fetch(url, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string>),
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new AppError(
      formatGoogleApiError(res.status, text),
      'SHEETS_API_ERROR',
      res.status === 429 ? 429 : 502
    );
  }

  return (await res.json()) as T;
}

function rowToObject<T>(headers: string[], row: string[]): T {
  const obj: Record<string, string> = {};
  headers.forEach((h, i) => {
    obj[h] = row[i] ?? '';
  });
  return obj as unknown as T;
}

function objectToRow(headers: string[], obj: Record<string, unknown>): string[] {
  return headers.map((h) => {
    const val = obj[h];
    if (val === undefined || val === null) return '';
    return String(val);
  });
}

async function ensureSheetsInitialized(env: Env): Promise<void> {
  const spreadsheetId = extractSpreadsheetId(env.GOOGLE_SPREADSHEET_ID);
  if (initializedSpreadsheets.has(spreadsheetId)) return;

  const meta = await sheetsFetch<{
    sheets: Array<{ properties: { title: string } }>;
  }>(env, '?fields=sheets.properties.title');

  const existingTitles = new Set(meta.sheets.map((s) => s.properties.title));
  const missingSheets = (Object.keys(SHEET_NAMES) as SheetName[]).filter(
    (name) => !existingTitles.has(name)
  );

  if (missingSheets.length > 0) {
    await sheetsFetch(env, ':batchUpdate', {
      method: 'POST',
      body: JSON.stringify({
        requests: missingSheets.map((title) => ({
          addSheet: { properties: { title } },
        })),
      }),
    });
  }

  for (const sheet of Object.keys(SHEET_NAMES) as SheetName[]) {
    const check = await sheetsFetch<{ values?: string[][] }>(
      env,
      `/values/${encodeURIComponent(sheet)}!A1:Z1`
    );
    if (!check.values || check.values.length === 0) {
      await sheetsFetch(
        env,
        `/values/${encodeURIComponent(sheet)}!A1:Z1?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          body: JSON.stringify({ values: [SHEET_HEADERS[sheet]] }),
        }
      );
    }
  }

  initializedSpreadsheets.add(spreadsheetId);
}

export async function readSheet(
  env: Env,
  sheet: SheetName
): Promise<Array<Record<string, string>>> {
  await ensureSheetsInitialized(env);
  const data = await sheetsFetch<{ values?: string[][] }>(
    env,
    `/values/${encodeURIComponent(sheet)}!A1:Z`
  );
  const rows = data.values || [];
  if (rows.length <= 1) return [];
  const headers = rows[0];
  return rows.slice(1).map((r) => rowToObject<Record<string, string>>(headers, r));
}

export async function batchReadSheets(
  env: Env,
  sheets: SheetName[]
): Promise<Record<SheetName, Array<Record<string, string>>>> {
  await ensureSheetsInitialized(env);
  const ranges = sheets
    .map((s) => `ranges=${encodeURIComponent(`${s}!A1:Z`)}`)
    .join('&');
  const data = await sheetsFetch<{
    valueRanges: Array<{ values?: string[][] }>;
  }>(env, `/values:batchGet?${ranges}`);

  const result = {} as Record<SheetName, Array<Record<string, string>>>;
  sheets.forEach((sheet, idx) => {
    const rows = data.valueRanges[idx]?.values || [];
    if (rows.length <= 1) {
      result[sheet] = [];
    } else {
      const headers = rows[0];
      result[sheet] = rows
        .slice(1)
        .map((r) => rowToObject<Record<string, string>>(headers, r));
    }
  });
  return result;
}

export async function appendRow(
  env: Env,
  sheet: SheetName,
  record: Record<string, unknown>
): Promise<void> {
  await ensureSheetsInitialized(env);
  const headers = SHEET_HEADERS[sheet];
  const row = objectToRow(headers, record);
  await sheetsFetch(
    env,
    `/values/${encodeURIComponent(sheet)}!A1:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      body: JSON.stringify({ values: [row] }),
    }
  );
}

export async function updateRowById(
  env: Env,
  sheet: SheetName,
  id: string,
  updater: (current: Record<string, string>) => Record<string, unknown>
): Promise<Record<string, unknown>> {
  const data = await sheetsFetch<{ values?: string[][] }>(
    env,
    `/values/${encodeURIComponent(sheet)}!A1:Z`
  );
  const rows = data.values || [];
  if (rows.length <= 1) {
    throw new AppError('Không tìm thấy bản ghi.', 'NOT_FOUND', 404);
  }
  const headers = rows[0];
  const idCol = headers.indexOf('id');
  const rowIndex = rows.findIndex((r, idx) => idx > 0 && r[idCol] === id);
  if (rowIndex === -1) {
    throw new AppError(`Không tìm thấy bản ghi với ID ${id}.`, 'NOT_FOUND', 404);
  }

  const currentObj = rowToObject<Record<string, string>>(headers, rows[rowIndex]);
  const updatedObj = updater(currentObj);
  const newRow = objectToRow(SHEET_HEADERS[sheet], updatedObj);
  const sheetRowNumber = rowIndex + 1;

  await sheetsFetch(
    env,
    `/values/${encodeURIComponent(sheet)}!A${sheetRowNumber}:Z${sheetRowNumber}?valueInputOption=USER_ENTERED`,
    {
      method: 'PUT',
      body: JSON.stringify({ values: [newRow] }),
    }
  );

  return updatedObj;
}

export async function deleteRowById(
  env: Env,
  sheet: SheetName,
  id: string
): Promise<void> {
  const meta = await sheetsFetch<{
    sheets: Array<{ properties: { sheetId: number; title: string } }>;
  }>(env, '?fields=sheets.properties');
  const target = meta.sheets.find((s) => s.properties.title === sheet);
  if (!target) {
    throw new AppError(`Không tìm thấy sheet ${sheet}.`, 'NOT_FOUND', 404);
  }

  const data = await sheetsFetch<{ values?: string[][] }>(
    env,
    `/values/${encodeURIComponent(sheet)}!A1:B`
  );
  const rows = data.values || [];
  const rowIndex = rows.findIndex((r, idx) => idx > 0 && r[0] === id);
  if (rowIndex === -1) {
    throw new AppError(`Không tìm thấy bản ghi với ID ${id}.`, 'NOT_FOUND', 404);
  }

  await sheetsFetch(env, ':batchUpdate', {
    method: 'POST',
    body: JSON.stringify({
      requests: [
        {
          deleteDimension: {
            range: {
              sheetId: target.properties.sheetId,
              dimension: 'ROWS',
              startIndex: rowIndex,
              endIndex: rowIndex + 1,
            },
          },
        },
      ],
    }),
  });
}

const DEFAULT_EXPENSE_CATEGORIES = [
  { name: 'Ăn uống', icon: 'utensils', color: '#f43f5e' },
  { name: 'Cà phê', icon: 'coffee', color: '#f59e0b' },
  { name: 'Di chuyển', icon: 'car', color: '#3b82f6' },
  { name: 'Mua sắm', icon: 'shopping-bag', color: '#ec4899' },
  { name: 'Giải trí', icon: 'film', color: '#8b5cf6' },
  { name: 'Hóa đơn', icon: 'receipt', color: '#6366f1' },
  { name: 'Nhà ở', icon: 'home', color: '#14b8a6' },
  { name: 'Sức khỏe', icon: 'heart-pulse', color: '#10b981' },
  { name: 'Giáo dục', icon: 'graduation-cap', color: '#0ea5e9' },
  { name: 'Du lịch', icon: 'plane', color: '#06b6d4' },
  { name: 'Làm đẹp', icon: 'sparkles', color: '#d946ef' },
  { name: 'Khác', icon: 'more-horizontal', color: '#64748b' },
];

const DEFAULT_INCOME_CATEGORIES = [
  { name: 'Lương', icon: 'banknote', color: '#10b981' },
  { name: 'Thưởng', icon: 'award', color: '#f59e0b' },
  { name: 'Kinh doanh', icon: 'briefcase', color: '#3b82f6' },
  { name: 'Đầu tư', icon: 'trending-up', color: '#8b5cf6' },
  { name: 'Quà tặng', icon: 'gift', color: '#ec4899' },
  { name: 'Thu nhập khác', icon: 'wallet', color: '#64748b' },
];

const DEFAULT_ACCOUNTS = [
  { name: 'Tiền mặt', type: 'cash', initial_balance: 0, note: 'Ví tiền mặt' },
  { name: 'Ngân hàng', type: 'bank', initial_balance: 0, note: 'Tài khoản ngân hàng chính' },
  { name: 'MoMo', type: 'momo', initial_balance: 0, note: 'Ví điện tử MoMo' },
];

export async function initializeSpreadsheet(
  env: Env,
  userId: string
): Promise<{ initialized: boolean; message: string }> {
  const meta = await sheetsFetch<{
    sheets: Array<{ properties: { title: string } }>;
  }>(env, '?fields=sheets.properties.title');

  const existingTitles = new Set(meta.sheets.map((s) => s.properties.title));
  const missingSheets = (Object.keys(SHEET_NAMES) as SheetName[]).filter(
    (name) => !existingTitles.has(name)
  );

  if (missingSheets.length > 0) {
    await sheetsFetch(env, ':batchUpdate', {
      method: 'POST',
      body: JSON.stringify({
        requests: missingSheets.map((title) => ({
          addSheet: { properties: { title } },
        })),
      }),
    });
  }

  // Ensure headers on all 7 sheets
  const existingData = await batchReadSheets(
    env,
    Object.keys(SHEET_NAMES) as SheetName[]
  );

  const now = getNowIsoVN();
  for (const sheet of Object.keys(SHEET_NAMES) as SheetName[]) {
    const check = await sheetsFetch<{ values?: string[][] }>(
      env,
      `/values/${encodeURIComponent(sheet)}!A1:Z1`
    );
    if (!check.values || check.values.length === 0) {
      await sheetsFetch(
        env,
        `/values/${encodeURIComponent(sheet)}!A1:Z1?valueInputOption=USER_ENTERED`,
        {
          method: 'PUT',
          body: JSON.stringify({ values: [SHEET_HEADERS[sheet]] }),
        }
      );
    }
  }

  // Seed default categories if empty
  if (existingData.Categories.length === 0) {
    let order = 1;
    for (const c of DEFAULT_EXPENSE_CATEGORIES) {
      await appendRow(env, 'Categories', {
        id: crypto.randomUUID(),
        user_id: userId,
        name: c.name,
        type: 'expense',
        icon: c.icon,
        color: c.color,
        is_default: 'true',
        sort_order: order++,
        created_at: now,
        updated_at: now,
      });
    }
    for (const c of DEFAULT_INCOME_CATEGORIES) {
      await appendRow(env, 'Categories', {
        id: crypto.randomUUID(),
        user_id: userId,
        name: c.name,
        type: 'income',
        icon: c.icon,
        color: c.color,
        is_default: 'true',
        sort_order: order++,
        created_at: now,
        updated_at: now,
      });
    }
  }

  // Seed default accounts if empty
  if (existingData.Accounts.length === 0) {
    for (const a of DEFAULT_ACCOUNTS) {
      await appendRow(env, 'Accounts', {
        id: crypto.randomUUID(),
        user_id: userId,
        name: a.name,
        type: a.type,
        initial_balance: a.initial_balance,
        note: a.note,
        is_active: 'true',
        created_at: now,
        updated_at: now,
      });
    }
  }

  // Seed default settings if empty
  if (existingData.Settings.length === 0) {
    const defaults: Record<string, string> = {
      theme: 'light',
      auto_save_chatbot: 'true',
      currency: 'VND',
      timezone: 'Asia/Ho_Chi_Minh',
      spreadsheet_initialized: 'true',
    };
    for (const [key, value] of Object.entries(defaults)) {
      await appendRow(env, 'Settings', {
        id: crypto.randomUUID(),
        user_id: userId,
        key,
        value,
        updated_at: now,
      });
    }
  }

  return {
    initialized: true,
    message:
      'Đã kiểm tra và khởi tạo thành công cấu trúc 7 Google Sheets cùng dữ liệu mặc định.',
  };
}
