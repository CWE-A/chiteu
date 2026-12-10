import type { RecordStatus } from './common';

export type AccountType =
  | 'cash'
  | 'bank'
  | 'momo'
  | 'zalopay'
  | 'credit_card'
  | 'other';

export interface Account {
  id: string;
  user_id: string;
  name: string;
  type: AccountType;
  initial_balance: number; // Integer VND
  current_balance: number; // Computed dynamically from initial_balance + tx + transfers
  note: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface CreateAccountInput {
  name: string;
  type: AccountType;
  initial_balance: number;
  note?: string;
}

export interface UpdateAccountInput extends Partial<CreateAccountInput> {
  is_active?: boolean;
}

export interface Transfer {
  id: string;
  user_id: string;
  transfer_date: string;
  transfer_time: string;
  from_account_id: string;
  to_account_id: string;
  amount: number;
  note: string;
  status: RecordStatus;
  created_at: string;
  updated_at: string;
}

export interface CreateTransferInput {
  transfer_date: string;
  transfer_time?: string;
  from_account_id: string;
  to_account_id: string;
  amount: number;
  note?: string;
}
