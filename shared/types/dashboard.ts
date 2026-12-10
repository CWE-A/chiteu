import type { Transaction } from './transaction';

export interface DashboardSummary {
  total_balance: number;
  total_income: number;
  total_expense: number;
  net_cashflow: number;
  savings_rate: number; // Percentage 0-100 (can be negative if expense > income)
  transaction_count: number;
}

export interface TimeSeriesPoint {
  label: string; // e.g. '10/12' or 'Tháng 12'
  date: string;
  income: number;
  expense: number;
  balance_trend: number;
}

export interface CategoryBreakdownItem {
  category_id: string;
  category_name: string;
  category_color: string;
  category_icon: string;
  amount: number;
  percent: number;
}

export interface AccountBreakdownItem {
  account_id: string;
  account_name: string;
  account_type: string;
  amount: number;
  percent: number;
}

export interface DashboardData {
  summary: DashboardSummary;
  time_series: TimeSeriesPoint[];
  expense_by_category: CategoryBreakdownItem[];
  expense_by_account: AccountBreakdownItem[];
  recent_transactions: Transaction[];
  period: {
    start_date: string;
    end_date: string;
  };
}

export type ReportMode = 'day' | 'month' | 'quarter' | 'year';

export interface ReportData {
  mode: ReportMode;
  period_label: string;
  start_date: string;
  end_date: string;
  total_income: number;
  total_expense: number;
  net_savings: number;
  transaction_count: number;
  top_expense_category: CategoryBreakdownItem | null;
  peak_expense_period?: { label: string; amount: number } | null;
  comparison?: {
    previous_income: number;
    previous_expense: number;
    income_change_percent: number;
    expense_change_percent: number;
  } | null;
  breakdown_by_category: CategoryBreakdownItem[];
  time_series: TimeSeriesPoint[];
  transactions: Transaction[];
}
