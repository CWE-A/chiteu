import type {
  Account,
  AccountType,
  AppSettings,
  Budget,
  BudgetAlertLevel,
  BudgetWithProgress,
  Category,
  DashboardData,
  DateRangePreset,
  Goal,
  GoalStatus,
  RecordStatus,
  ReportData,
  ReportMode,
  TimeSeriesPoint,
  Transaction,
  TransactionSource,
  TransactionType,
  Transfer,
} from '@shared/types';
import { addDays, getMonthBounds, getTodayVN } from '../utils/date';

function normalizeSheetDate(raw: string | undefined): string {
  if (!raw) return '';
  const trimmed = raw.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  // Handle Google Sheets serial date number (days since 1899-12-30)
  const num = Number(trimmed.replace(',', '.'));
  if (Number.isFinite(num) && num > 20000 && num < 100000) {
    const ms = Date.UTC(1899, 11, 30) + Math.floor(num) * 86_400_000;
    return new Date(ms).toISOString().slice(0, 10);
  }
  return trimmed;
}

function normalizeSheetTime(raw: string | undefined): string {
  if (!raw) return '00:00:00';
  const trimmed = raw.trim();
  if (/^\d{2}:\d{2}(:\d{2})?$/.test(trimmed)) {
    return trimmed.length === 5 ? `${trimmed}:00` : trimmed;
  }
  // Handle Google Sheets serial time fraction (0..1)
  const num = Number(trimmed.replace(',', '.'));
  if (Number.isFinite(num) && num >= 0 && num < 1) {
    const totalSec = Math.round(num * 86_400);
    const h = String(Math.floor(totalSec / 3600) % 24).padStart(2, '0');
    const m = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${h}:${m}:${s}`;
  }
  return '00:00:00';
}

export function parseTransactions(rows: Array<Record<string, string>>): Transaction[] {
  return rows
    .filter((r) => r.id && r.status !== 'deleted')
    .map((r) => ({
      id: r.id,
      user_id: r.user_id,
      transaction_date: normalizeSheetDate(r.transaction_date),
      transaction_time: normalizeSheetTime(r.transaction_time),
      type: (r.type === 'income' ? 'income' : 'expense') as TransactionType,
      description: r.description || '',
      amount: Math.round(Number(r.amount) || 0),
      category_id: r.category_id || '',
      account_id: r.account_id || '',
      note: r.note || '',
      source: (r.source === 'chatbot' ? 'chatbot' : 'form') as TransactionSource,
      status: (r.status === 'deleted' ? 'deleted' : 'active') as RecordStatus,
      created_at: r.created_at || '',
      updated_at: r.updated_at || '',
      idempotency_key: r.idempotency_key || undefined,
    }));
}

export function parseCategories(rows: Array<Record<string, string>>): Category[] {
  return rows
    .filter((r) => r.id)
    .map((r) => ({
      id: r.id,
      user_id: r.user_id,
      name: r.name,
      type: (r.type === 'income' ? 'income' : 'expense') as TransactionType,
      icon: r.icon || 'more-horizontal',
      color: r.color || '#64748b',
      is_default: r.is_default === 'true',
      sort_order: Number(r.sort_order) || 0,
      created_at: r.created_at || '',
      updated_at: r.updated_at || '',
    }))
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function parseTransfers(rows: Array<Record<string, string>>): Transfer[] {
  return rows
    .filter((r) => r.id && r.status !== 'deleted')
    .map((r) => ({
      id: r.id,
      user_id: r.user_id,
      transfer_date: normalizeSheetDate(r.transfer_date),
      transfer_time: normalizeSheetTime(r.transfer_time),
      from_account_id: r.from_account_id,
      to_account_id: r.to_account_id,
      amount: Math.round(Number(r.amount) || 0),
      note: r.note || '',
      status: (r.status === 'deleted' ? 'deleted' : 'active') as RecordStatus,
      created_at: r.created_at || '',
      updated_at: r.updated_at || '',
    }));
}

export function computeAccountsWithBalance(
  accountRows: Array<Record<string, string>>,
  transactions: Transaction[],
  transfers: Transfer[]
): Account[] {
  const deltaMap = new Map<string, number>();

  for (const tx of transactions) {
    const prev = deltaMap.get(tx.account_id) || 0;
    deltaMap.set(
      tx.account_id,
      tx.type === 'income' ? prev + tx.amount : prev - tx.amount
    );
  }

  for (const tr of transfers) {
    deltaMap.set(
      tr.from_account_id,
      (deltaMap.get(tr.from_account_id) || 0) - tr.amount
    );
    deltaMap.set(
      tr.to_account_id,
      (deltaMap.get(tr.to_account_id) || 0) + tr.amount
    );
  }

  return accountRows
    .filter((r) => r.id)
    .map((r) => {
      const initial = Math.round(Number(r.initial_balance) || 0);
      return {
        id: r.id,
        user_id: r.user_id,
        name: r.name,
        type: (r.type || 'other') as AccountType,
        initial_balance: initial,
        current_balance: initial + (deltaMap.get(r.id) || 0),
        note: r.note || '',
        is_active: r.is_active !== 'false',
        created_at: r.created_at || '',
        updated_at: r.updated_at || '',
      };
    });
}

export function parseBudgets(rows: Array<Record<string, string>>): Budget[] {
  return rows
    .filter((r) => r.id)
    .map((r) => ({
      id: r.id,
      user_id: r.user_id,
      category_id: r.category_id,
      month: Number(r.month),
      year: Number(r.year),
      amount_limit: Math.round(Number(r.amount_limit) || 0),
      note: r.note || '',
      created_at: r.created_at || '',
      updated_at: r.updated_at || '',
    }));
}

export function computeBudgetsWithProgress(
  budgets: Budget[],
  categories: Category[],
  transactions: Transaction[],
  month: number,
  year: number
): BudgetWithProgress[] {
  const { start, end } = getMonthBounds(year, month);
  const catMap = new Map(categories.map((c) => [c.id, c]));

  const spentMap = new Map<string, number>();
  for (const tx of transactions) {
    if (
      tx.type === 'expense' &&
      tx.transaction_date >= start &&
      tx.transaction_date <= end
    ) {
      spentMap.set(
        tx.category_id,
        (spentMap.get(tx.category_id) || 0) + tx.amount
      );
    }
  }

  return budgets
    .filter((b) => b.month === month && b.year === year)
    .map((b) => {
      const cat = catMap.get(b.category_id);
      const spent = spentMap.get(b.category_id) || 0;
      const remaining = b.amount_limit - spent;
      const usagePercent =
        b.amount_limit > 0 ? (spent / b.amount_limit) * 100 : 0;

      let alertLevel: BudgetAlertLevel = 'ok';
      if (usagePercent > 100) alertLevel = 'exceeded';
      else if (usagePercent >= 100) alertLevel = 'reached_100';
      else if (usagePercent >= 80) alertLevel = 'warning_80';

      return {
        ...b,
        category_name: cat?.name || 'Khác',
        category_icon: cat?.icon || 'more-horizontal',
        category_color: cat?.color || '#64748b',
        spent_amount: spent,
        remaining_amount: remaining,
        usage_percent: usagePercent,
        alert_level: alertLevel,
      };
    });
}

export function parseGoals(rows: Array<Record<string, string>>): Goal[] {
  return rows
    .filter((r) => r.id)
    .map((r) => ({
      id: r.id,
      user_id: r.user_id,
      name: r.name,
      target_amount: Math.round(Number(r.target_amount) || 0),
      current_amount: Math.round(Number(r.current_amount) || 0),
      start_date: r.start_date,
      target_date: r.target_date,
      status: (r.status || 'active') as GoalStatus,
      note: r.note || '',
      created_at: r.created_at || '',
      updated_at: r.updated_at || '',
    }));
}

export function parseSettings(rows: Array<Record<string, string>>): AppSettings {
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    theme: (map.get('theme') as AppSettings['theme']) || 'light',
    auto_save_chatbot: map.get('auto_save_chatbot') !== 'false',
    default_account_id: map.get('default_account_id') || '',
    currency: 'VND',
    timezone: 'Asia/Ho_Chi_Minh',
    spreadsheet_initialized: map.get('spreadsheet_initialized') === 'true',
  };
}

export function resolveDateRange(
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): { start: string; end: string } {
  const today = getTodayVN();
  const [y, m] = today.split('-').map(Number);

  switch (preset) {
    case 'today':
      return { start: today, end: today };
    case 'yesterday': {
      const yest = addDays(today, -1);
      return { start: yest, end: yest };
    }
    case '7d':
      return { start: addDays(today, -6), end: today };
    case 'this_month':
      return getMonthBounds(y, m);
    case 'last_month': {
      const prevM = m === 1 ? 12 : m - 1;
      const prevY = m === 1 ? y - 1 : y;
      return getMonthBounds(prevY, prevM);
    }
    case 'this_quarter': {
      const qStartMonth = Math.floor((m - 1) / 3) * 3 + 1;
      const { start } = getMonthBounds(y, qStartMonth);
      const { end } = getMonthBounds(y, qStartMonth + 2);
      return { start, end };
    }
    case 'this_year':
      return { start: `${y}-01-01`, end: `${y}-12-31` };
    case 'custom':
      return {
        start: customStart || today,
        end: customEnd || today,
      };
  }
}

export function buildDashboardData(
  transactions: Transaction[],
  categories: Category[],
  accounts: Account[],
  preset: DateRangePreset,
  customStart?: string,
  customEnd?: string
): DashboardData {
  const { start, end } = resolveDateRange(preset, customStart, customEnd);
  const inPeriod = transactions.filter(
    (t) => t.transaction_date >= start && t.transaction_date <= end
  );

  let totalIncome = 0;
  let totalExpense = 0;
  for (const t of inPeriod) {
    if (t.type === 'income') totalIncome += t.amount;
    else totalExpense += t.amount;
  }

  const netCashflow = totalIncome - totalExpense;
  const savingsRate =
    totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome) * 100 : 0;
  const totalBalance = accounts
    .filter((a) => a.is_active)
    .reduce((sum, a) => sum + a.current_balance, 0);

  // Time series grouped by day (or month if > 45 days)
  const useMonthGrouping = preset === 'this_year';
  const seriesMap = new Map<string, { income: number; expense: number }>();
  for (const t of inPeriod) {
    const key = useMonthGrouping
      ? t.transaction_date.slice(0, 7)
      : t.transaction_date;
    const entry = seriesMap.get(key) || { income: 0, expense: 0 };
    if (t.type === 'income') entry.income += t.amount;
    else entry.expense += t.amount;
    seriesMap.set(key, entry);
  }

  let runningTrend = 0;
  const timeSeries: TimeSeriesPoint[] = Array.from(seriesMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, val]) => {
      runningTrend += val.income - val.expense;
      const label = useMonthGrouping
        ? `Th${Number(key.slice(5, 7))}`
        : `${key.slice(8, 10)}/${key.slice(5, 7)}`;
      return {
        label,
        date: key,
        income: val.income,
        expense: val.expense,
        balance_trend: runningTrend,
      };
    });

  // Breakdown by category
  const catMap = new Map(categories.map((c) => [c.id, c]));
  const catTotals = new Map<string, number>();
  for (const t of inPeriod) {
    if (t.type === 'expense') {
      catTotals.set(
        t.category_id,
        (catTotals.get(t.category_id) || 0) + t.amount
      );
    }
  }
  const expenseByCategory = Array.from(catTotals.entries())
    .map(([cid, amount]) => {
      const cat = catMap.get(cid);
      return {
        category_id: cid,
        category_name: cat?.name || 'Khác',
        category_color: cat?.color || '#64748b',
        category_icon: cat?.icon || 'more-horizontal',
        amount,
        percent: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  // Breakdown by account
  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const accTotals = new Map<string, number>();
  for (const t of inPeriod) {
    if (t.type === 'expense') {
      accTotals.set(
        t.account_id,
        (accTotals.get(t.account_id) || 0) + t.amount
      );
    }
  }
  const expenseByAccount = Array.from(accTotals.entries())
    .map(([aid, amount]) => {
      const acc = accMap.get(aid);
      return {
        account_id: aid,
        account_name: acc?.name || 'N/A',
        account_type: acc?.type || 'other',
        amount,
        percent: totalExpense > 0 ? (amount / totalExpense) * 100 : 0,
      };
    })
    .sort((a, b) => b.amount - a.amount);

  const recentTransactions = [...inPeriod]
    .sort((a, b) =>
      `${b.transaction_date} ${b.transaction_time}`.localeCompare(
        `${a.transaction_date} ${a.transaction_time}`
      )
    )
    .slice(0, 8);

  return {
    summary: {
      total_balance: totalBalance,
      total_income: totalIncome,
      total_expense: totalExpense,
      net_cashflow: netCashflow,
      savings_rate: savingsRate,
      transaction_count: inPeriod.length,
    },
    time_series: timeSeries,
    expense_by_category: expenseByCategory,
    expense_by_account: expenseByAccount,
    recent_transactions: recentTransactions,
    period: { start_date: start, end_date: end },
  };
}

export function buildReportData(
  transactions: Transaction[],
  categories: Category[],
  accounts: Account[],
  mode: ReportMode,
  params: { date?: string; month?: number; quarter?: number; year?: number }
): ReportData {
  const today = getTodayVN();
  const [curY, curM] = today.split('-').map(Number);
  const year = params.year || curY;
  const month = params.month || curM;
  const quarter = params.quarter || Math.floor((curM - 1) / 3) + 1;
  const date = params.date || today;

  let start = today;
  let end = today;
  let periodLabel = '';
  let prevStart = '';
  let prevEnd = '';

  if (mode === 'day') {
    start = date;
    end = date;
    periodLabel = `Ngày ${date.slice(8, 10)}/${date.slice(5, 7)}/${date.slice(0, 4)}`;
  } else if (mode === 'month') {
    const bounds = getMonthBounds(year, month);
    start = bounds.start;
    end = bounds.end;
    periodLabel = `Tháng ${month}/${year}`;
    const prevM = month === 1 ? 12 : month - 1;
    const prevY = month === 1 ? year - 1 : year;
    const prevBounds = getMonthBounds(prevY, prevM);
    prevStart = prevBounds.start;
    prevEnd = prevBounds.end;
  } else if (mode === 'quarter') {
    const startM = (quarter - 1) * 3 + 1;
    start = getMonthBounds(year, startM).start;
    end = getMonthBounds(year, startM + 2).end;
    periodLabel = `Quý ${quarter}/${year}`;
  } else {
    start = `${year}-01-01`;
    end = `${year}-12-31`;
    periodLabel = `Năm ${year}`;
  }

  const dash = buildDashboardData(
    transactions,
    categories,
    accounts,
    'custom',
    start,
    end
  );

  let comparison: ReportData['comparison'] = null;
  if (prevStart && prevEnd) {
    const prevTxs = transactions.filter(
      (t) => t.transaction_date >= prevStart && t.transaction_date <= prevEnd
    );
    const prevIncome = prevTxs
      .filter((t) => t.type === 'income')
      .reduce((s, t) => s + t.amount, 0);
    const prevExpense = prevTxs
      .filter((t) => t.type === 'expense')
      .reduce((s, t) => s + t.amount, 0);
    comparison = {
      previous_income: prevIncome,
      previous_expense: prevExpense,
      income_change_percent:
        prevIncome > 0
          ? ((dash.summary.total_income - prevIncome) / prevIncome) * 100
          : 0,
      expense_change_percent:
        prevExpense > 0
          ? ((dash.summary.total_expense - prevExpense) / prevExpense) * 100
          : 0,
    };
  }

  // For yearly mode, ensure 12 months time series
  let timeSeries = dash.time_series;
  if (mode === 'year') {
    const yearTxs = transactions.filter(
      (t) => t.transaction_date >= start && t.transaction_date <= end
    );
    let trend = 0;
    timeSeries = Array.from({ length: 12 }, (_, idx) => {
      const m = idx + 1;
      const prefix = `${year}-${String(m).padStart(2, '0')}`;
      const mTxs = yearTxs.filter((t) => t.transaction_date.startsWith(prefix));
      const inc = mTxs
        .filter((t) => t.type === 'income')
        .reduce((s, t) => s + t.amount, 0);
      const exp = mTxs
        .filter((t) => t.type === 'expense')
        .reduce((s, t) => s + t.amount, 0);
      trend += inc - exp;
      return {
        label: `Th${m}`,
        date: prefix,
        income: inc,
        expense: exp,
        balance_trend: trend,
      };
    });
  }

  const periodTxs = transactions
    .filter((t) => t.transaction_date >= start && t.transaction_date <= end)
    .sort((a, b) =>
      `${b.transaction_date} ${b.transaction_time}`.localeCompare(
        `${a.transaction_date} ${a.transaction_time}`
      )
    );

  return {
    mode,
    period_label: periodLabel,
    start_date: start,
    end_date: end,
    total_income: dash.summary.total_income,
    total_expense: dash.summary.total_expense,
    net_savings: dash.summary.net_cashflow,
    transaction_count: dash.summary.transaction_count,
    top_expense_category: dash.expense_by_category[0] || null,
    comparison,
    breakdown_by_category: dash.expense_by_category,
    time_series: timeSeries,
    transactions: periodTxs,
  };
}
