export type BudgetAlertLevel = 'ok' | 'warning_80' | 'reached_100' | 'exceeded';

export interface Budget {
  id: string;
  user_id: string;
  category_id: string;
  month: number; // 1-12
  year: number;
  amount_limit: number;
  note: string;
  created_at: string;
  updated_at: string;
}

export interface BudgetWithProgress extends Budget {
  category_name: string;
  category_icon: string;
  category_color: string;
  spent_amount: number;
  remaining_amount: number;
  usage_percent: number;
  alert_level: BudgetAlertLevel;
}

export interface CreateBudgetInput {
  category_id: string;
  month: number;
  year: number;
  amount_limit: number;
  note?: string;
}

export interface UpdateBudgetInput {
  amount_limit?: number;
  note?: string;
}
