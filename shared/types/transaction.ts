import type { RecordStatus, TransactionSource, TransactionType } from './common';

export interface Transaction {
  id: string;
  user_id: string;
  transaction_date: string; // YYYY-MM-DD (Asia/Ho_Chi_Minh)
  transaction_time: string; // HH:mm:ss
  type: TransactionType;
  description: string;
  amount: number; // Integer VND
  category_id: string;
  account_id: string;
  note: string;
  source: TransactionSource;
  status: RecordStatus;
  created_at: string;
  updated_at: string;
  idempotency_key?: string;
}

export interface CreateTransactionInput {
  transaction_date: string;
  transaction_time?: string;
  type: TransactionType;
  description: string;
  amount: number;
  category_id: string;
  account_id: string;
  note?: string;
  source?: TransactionSource;
  idempotency_key?: string;
}

export interface UpdateTransactionInput extends Partial<CreateTransactionInput> {}

export interface TransactionFilter {
  startDate?: string;
  endDate?: string;
  month?: number;
  year?: number;
  categoryId?: string;
  accountId?: string;
  type?: TransactionType;
  minAmount?: number;
  maxAmount?: number;
  q?: string;
  page?: number;
  limit?: number;
}
