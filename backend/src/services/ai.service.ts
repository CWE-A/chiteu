import type {
  Account,
  AiChatRequest,
  AiChatResponse,
  AppSettings,
  Category,
  ParsedTransactionDraft,
  Transaction,
} from '@shared/types';
import type { Env } from '../config/env';
import { AppError } from '../config/env';
import { addDays, getMonthBounds, getNowIsoVN, getNowTimeVN, getTodayVN } from '../utils/date';
import { appendRow, SHEET_NAMES } from './sheets.service';

interface GeminiIntentResult {
  intent: 'create_transaction' | 'query_analytics' | 'clarify';
  type?: 'income' | 'expense';
  description?: string;
  amount_raw?: string | number | null;
  amount_vnd?: number | null;
  category_name?: string | null;
  account_name?: string | null;
  transaction_date?: string | null;
  note?: string;
  confidence?: number;
  missing_fields?: string[];
  clarification_question?: string;
}

export function normalizeVietnameseAmount(raw: string | number | null | undefined): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return Math.round(raw);
  }
  if (typeof raw !== 'string') return null;
  const s = raw.toLowerCase().replace(/,/g, '.').replace(/\s+/g, '');
  const match = s.match(/^(\d+(?:\.\d+)?)(k|nghin|nghìn|ngan|ngàn|tr|trieu|triệu|cu|củ|m|d|đ|vnd)?$/);
  if (!match) {
    const digits = s.replace(/[^\d]/g, '');
    return digits ? Number(digits) : null;
  }
  const num = parseFloat(match[1]);
  const unit = match[2] || '';
  if (unit === 'k' || unit.startsWith('ngh') || unit.startsWith('ng')) {
    return Math.round(num * 1_000);
  }
  if (unit === 'tr' || unit.startsWith('tri') || unit.startsWith('c') || unit === 'm') {
    return Math.round(num * 1_000_000);
  }
  return Math.round(num);
}

function matchByName<T extends { id: string; name: string }>(
  items: T[],
  candidate: string | null | undefined
): T | undefined {
  if (!candidate) return undefined;
  const norm = candidate.trim().toLowerCase();
  return (
    items.find((i) => i.name.toLowerCase() === norm) ||
    items.find(
      (i) =>
        i.name.toLowerCase().includes(norm) ||
        norm.includes(i.name.toLowerCase())
    )
  );
}

async function callGemini(
  env: Env,
  systemPrompt: string,
  userPrompt: string,
  jsonMode = true
): Promise<string> {
  if (!env.GEMINI_API_KEY) {
    throw new AppError(
      'Chưa cấu hình GEMINI_API_KEY ở backend.',
      'AI_NOT_CONFIGURED',
      503
    );
  }
  const model = env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${env.GEMINI_API_KEY}`;

  const body: Record<string, unknown> = {
    systemInstruction: { parts: [{ text: systemPrompt }] },
    contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
    generationConfig: jsonMode
      ? { responseMimeType: 'application/json', temperature: 0.1 }
      : { temperature: 0.3 },
  };

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new AppError(
      `Lỗi Gemini API (${res.status}): ${errText}`,
      'AI_API_ERROR',
      502
    );
  }

  const data = (await res.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new AppError('AI không trả về phản hồi hợp lệ.', 'AI_EMPTY_RESPONSE', 502);
  }
  return text;
}

function buildAnalyticsContext(
  transactions: Transaction[],
  categories: Category[],
  accounts: Account[]
): Record<string, unknown> {
  const today = getTodayVN();
  const [y, m] = today.split('-').map(Number);
  const thisMonth = getMonthBounds(y, m);
  const prevM = m === 1 ? 12 : m - 1;
  const prevY = m === 1 ? y - 1 : y;
  const lastMonth = getMonthBounds(prevY, prevM);

  const catMap = new Map(categories.map((c) => [c.id, c.name]));

  const summarize = (start: string, end: string) => {
    const list = transactions.filter(
      (t) => t.transaction_date >= start && t.transaction_date <= end
    );
    const income = list
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const expense = list
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);

    const byCat = new Map<string, number>();
    const byDay = new Map<string, number>();
    for (const t of list) {
      if (t.type === 'expense') {
        const cName = catMap.get(t.category_id) || 'Khác';
        byCat.set(cName, (byCat.get(cName) || 0) + t.amount);
        byDay.set(
          t.transaction_date,
          (byDay.get(t.transaction_date) || 0) + t.amount
        );
      }
    }

    const topCategory =
      Array.from(byCat.entries()).sort((a, b) => b[1] - a[1])[0] || null;
    const peakDay =
      Array.from(byDay.entries()).sort((a, b) => b[1] - a[1])[0] || null;

    return {
      income,
      expense,
      savings: income - expense,
      count: list.length,
      top_expense_category: topCategory
        ? { name: topCategory[0], amount: topCategory[1] }
        : null,
      peak_expense_day: peakDay
        ? { date: peakDay[0], amount: peakDay[1] }
        : null,
      by_category: Object.fromEntries(byCat),
    };
  };

  return {
    today,
    this_month: summarize(thisMonth.start, thisMonth.end),
    last_month: summarize(lastMonth.start, lastMonth.end),
    accounts: accounts.map((a) => ({
      name: a.name,
      type: a.type,
      current_balance: a.current_balance,
    })),
  };
}

function fallbackParseVietnamese(
  message: string,
  today: string,
  yesterday: string,
  categories: Category[],
  accounts: Account[]
): GeminiIntentResult {
  const lower = message.toLowerCase().trim();
  const isQuery =
    lower.includes('?') ||
    lower.includes('bao nhiêu') ||
    lower.includes('danh mục nào') ||
    lower.includes('so sánh') ||
    lower.includes('ngày nào') ||
    lower.includes('tiết kiệm được');

  if (isQuery) {
    return { intent: 'query_analytics' };
  }

  const isIncome =
    lower.includes('lương') ||
    lower.includes('thưởng') ||
    lower.includes('nhận ') ||
    lower.includes('thu nhập') ||
    lower.includes('được tặng');
  const txType = isIncome ? 'income' : 'expense';

  const amtMatch = lower.match(
    /(\d+(?:[.,]\d+)?)\s*(k|nghìn|nghin|ngàn|ngan|triệu|trieu|tr|củ|cu|m|đ|d|vnd)?\b/
  );
  const amountVnd = amtMatch ? normalizeVietnameseAmount(amtMatch[0]) : null;

  const matchedAcc = accounts.find((a) =>
    lower.includes(a.name.toLowerCase())
  );

  // Keyword -> category mapping
  const catKeywords: Array<[string[], string]> = [
    [['cafe', 'cà phê', 'trà sữa', 'bạc xỉu'], 'Cà phê'],
    [['ăn', 'bún', 'phở', 'cơm', 'bánh', 'trưa', 'tối', 'sáng', 'nhậu'], 'Ăn uống'],
    [['xăng', 'grab', 'taxi', 'xe', 'gửi xe', 'di chuyển'], 'Di chuyển'],
    [['áo', 'quần', 'giày', 'mua', 'shopee', 'lazada'], 'Mua sắm'],
    [['phim', 'vé', 'game', 'giải trí', 'nhạc'], 'Giải trí'],
    [['điện', 'nước', 'internet', 'wifi', 'hóa đơn', '4g'], 'Hóa đơn'],
    [['thuốc', 'khám', 'bệnh', 'sức khỏe'], 'Sức khỏe'],
    [['lương'], 'Lương'],
    [['thưởng'], 'Thưởng'],
  ];

  let matchedCatName: string | null = null;
  for (const [kws, catName] of catKeywords) {
    if (kws.some((kw) => lower.includes(kw))) {
      matchedCatName = catName;
      break;
    }
  }
  if (!matchedCatName) {
    const directCat = categories.find(
      (c) => c.type === txType && lower.includes(c.name.toLowerCase())
    );
    matchedCatName = directCat?.name || (txType === 'expense' ? 'Khác' : 'Thu nhập khác');
  }

  let desc = message;
  if (amtMatch) desc = desc.replace(amtMatch[0], '');
  if (matchedAcc) {
    desc = desc.replace(new RegExp(matchedAcc.name, 'gi'), '');
  }
  desc = desc.replace(/hôm qua|hôm nay/gi, '').replace(/\s+/g, ' ').trim();

  return {
    intent: 'create_transaction',
    type: txType,
    description: desc || message.slice(0, 40),
    amount_vnd: amountVnd,
    category_name: matchedCatName,
    account_name: matchedAcc?.name || null,
    transaction_date: lower.includes('hôm qua') ? yesterday : today,
    note: '',
    confidence: amountVnd && matchedAcc ? 0.85 : 0.5,
  };
}

function fallbackAnswerAnalytics(
  message: string,
  stats: ReturnType<typeof buildAnalyticsContext>
): string {
  const lower = message.toLowerCase();
  const thisMonth = stats.this_month as {
    income: number;
    expense: number;
    savings: number;
    top_expense_category: { name: string; amount: number } | null;
  };
  const lastMonth = stats.last_month as {
    income: number;
    expense: number;
    savings: number;
  };
  const accounts = stats.accounts as Array<{
    name: string;
    current_balance: number;
  }>;

  if (lower.includes('danh mục')) {
    if (!thisMonth.top_expense_category) {
      return 'Tháng này bạn chưa có khoản chi tiêu nào.';
    }
    return `Tháng này bạn tiêu nhiều nhất vào danh mục "${thisMonth.top_expense_category.name}" với số tiền ${thisMonth.top_expense_category.amount.toLocaleString('vi-VN')}đ.`;
  }
  if (lower.includes('tháng trước')) {
    return `Tháng trước bạn thu ${lastMonth.income.toLocaleString('vi-VN')}đ, chi ${lastMonth.expense.toLocaleString('vi-VN')}đ và tiết kiệm được ${lastMonth.savings.toLocaleString('vi-VN')}đ.`;
  }
  if (lower.includes('tài khoản') || lower.includes('còn bao nhiêu')) {
    const list = accounts
      .map((a) => `${a.name}: ${a.current_balance.toLocaleString('vi-VN')}đ`)
      .join(', ');
    return `Số dư các tài khoản hiện tại: ${list}.`;
  }
  return `Tháng này bạn đã thu ${thisMonth.income.toLocaleString('vi-VN')}đ, chi ${thisMonth.expense.toLocaleString('vi-VN')}đ (chênh lệch: ${thisMonth.savings.toLocaleString('vi-VN')}đ).`;
}

export async function handleAiChat(
  env: Env,
  userId: string,
  req: AiChatRequest,
  context: {
    transactions: Transaction[];
    categories: Category[];
    accounts: Account[];
    settings: AppSettings;
  }
): Promise<AiChatResponse> {
  const today = getTodayVN();
  const yesterday = addDays(today, -1);

  // Duplicate check by request_id
  if (
    context.transactions.some(
      (t) => t.idempotency_key && t.idempotency_key === req.request_id
    )
  ) {
    return {
      reply: 'Yêu cầu này đã được xử lý trước đó (chống lưu trùng).',
      action: 'duplicate_blocked',
    };
  }

  const catListText = context.categories
    .map((c) => `${c.name} (${c.type})`)
    .join(', ');
  const accListText = context.accounts.map((a) => a.name).join(', ');

  const systemPrompt = `Bạn là trợ lý phân tích tài chính cá nhân tiếng Việt.
Hôm nay là ${today}, hôm qua là ${yesterday} (múi giờ Asia/Ho_Chi_Minh).
Danh mục hiện có: [${catListText}].
Tài khoản hiện có: [${accListText}].

Nhiệm vụ: Phân tích tin nhắn người dùng và trả về JSON đúng cấu trúc:
{
  "intent": "create_transaction" | "query_analytics" | "clarify",
  "type": "expense" | "income",
  "description": "tên giao dịch ngắn gọn",
  "amount_vnd": số nguyên VND hoặc null nếu thiếu,
  "category_name": "tên danh mục khớp nhất từ danh sách trên hoặc null",
  "account_name": "tên tài khoản khớp nhất từ danh sách trên hoặc null",
  "transaction_date": "YYYY-MM-DD (mặc định ${today}, nếu 'hôm qua' thì ${yesterday})",
  "note": "ghi chú thêm nếu có",
  "confidence": số thực 0..1,
  "missing_fields": ["danh sách trường còn thiếu nếu có"],
  "clarification_question": "câu hỏi tiếng Việt nếu thiếu thông tin"
}
Quy tắc chuẩn hóa tiền Việt: 10k = 10000, 25 nghìn = 25000, 1.5tr / 1tr5 / 1.5 triệu = 1500000.
Nếu người dùng hỏi số liệu (VD: tháng này tiêu bao nhiêu, còn bao nhiêu tiền...), đặt intent = "query_analytics".`;

  let parsed: GeminiIntentResult;
  try {
    const rawJson = await callGemini(env, systemPrompt, req.message, true);
    parsed = JSON.parse(rawJson) as GeminiIntentResult;
  } catch {
    parsed = fallbackParseVietnamese(
      req.message,
      today,
      yesterday,
      context.categories,
      context.accounts
    );
  }

  // Case 1: Analytics Q&A using real data
  if (parsed.intent === 'query_analytics') {
    const realStats = buildAnalyticsContext(
      context.transactions,
      context.categories,
      context.accounts
    );
    const answerPrompt = `Dữ liệu tài chính thực tế của người dùng (đơn vị VNĐ):
${JSON.stringify(realStats, null, 2)}

Câu hỏi của người dùng: "${req.message}"
Hãy trả lời ngắn gọn, chính xác bằng tiếng Việt dựa HOÀN TOÀN trên số liệu thực tế trên, định dạng số tiền rõ ràng (VD: 1.500.000đ). Không bịa đặt số liệu.`;
    let reply: string;
    try {
      reply = await callGemini(
        env,
        'Bạn là trợ lý tài chính trung thực, chỉ dùng số liệu được cung cấp.',
        answerPrompt,
        false
      );
    } catch {
      reply = fallbackAnswerAnalytics(req.message, realStats);
    }
    return { reply, action: 'answered_query' };
  }

  // Case 2: Transaction creation
  const txType = parsed.type === 'income' ? 'income' : 'expense';
  const amount =
    normalizeVietnameseAmount(parsed.amount_vnd ?? parsed.amount_raw) || null;
  const matchedCat = matchByName(
    context.categories.filter((c) => c.type === txType),
    parsed.category_name
  );
  const matchedAcc = matchByName(context.accounts, parsed.account_name);
  const txDate = parsed.transaction_date || today;

  const missing: string[] = [];
  if (!parsed.description?.trim()) missing.push('description');
  if (!amount || amount <= 0) missing.push('amount');
  if (!matchedCat) missing.push('category');
  if (!matchedAcc) missing.push('account');

  const draft: ParsedTransactionDraft = {
    type: txType,
    description: parsed.description?.trim() || req.message.slice(0, 50),
    amount,
    category_name: matchedCat?.name || parsed.category_name || null,
    category_id: matchedCat?.id || null,
    account_name: matchedAcc?.name || parsed.account_name || null,
    account_id: matchedAcc?.id || null,
    transaction_date: txDate,
    transaction_time: getNowTimeVN(),
    note: parsed.note || '',
    confidence: parsed.confidence ?? 0.5,
    missing_fields: missing,
  };

  const canAutoSave =
    context.settings.auto_save_chatbot &&
    missing.length === 0 &&
    (parsed.confidence ?? 0.8) >= 0.7;

  if (!canAutoSave) {
    const question =
      parsed.clarification_question ||
      `Mình chưa rõ thông tin (${missing.join(', ')}). Bạn vui lòng bổ sung và xác nhận ở khung bên dưới nhé.`;
    return {
      reply: question,
      action: 'needs_confirmation',
      draft,
    };
  }

  // Save directly to Google Sheets
  const nowIso = getNowIsoVN();
  const tx: Transaction = {
    id: crypto.randomUUID(),
    user_id: userId,
    transaction_date: draft.transaction_date,
    transaction_time: draft.transaction_time,
    type: draft.type,
    description: draft.description,
    amount: draft.amount!,
    category_id: draft.category_id!,
    account_id: draft.account_id!,
    note: draft.note,
    source: 'chatbot',
    status: 'active',
    created_at: nowIso,
    updated_at: nowIso,
    idempotency_key: req.request_id,
  };

  await appendRow(
    env,
    SHEET_NAMES.Transactions,
    tx as unknown as Record<string, unknown>
  );

  return {
    reply: `Đã tự động lưu ${tx.type === 'income' ? 'thu nhập' : 'chi tiêu'} "${tx.description}" (${tx.amount.toLocaleString('vi-VN')}đ) vào tài khoản ${matchedAcc!.name} (${matchedCat!.name}).`,
    action: 'saved_transaction',
    transaction: tx,
  };
}
