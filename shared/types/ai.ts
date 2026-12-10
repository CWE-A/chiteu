import type { TransactionType } from './common';
import type { Transaction } from './transaction';

export interface ParsedTransactionDraft {
  type: TransactionType;
  description: string;
  amount: number | null;
  category_name: string | null;
  category_id: string | null;
  account_name: string | null;
  account_id: string | null;
  transaction_date: string; // YYYY-MM-DD
  transaction_time: string; // HH:mm:ss
  note: string;
  confidence: number; // 0..1
  missing_fields: string[];
}

export type AiChatAction =
  | 'saved_transaction'
  | 'needs_confirmation'
  | 'answered_query'
  | 'duplicate_blocked'
  | 'error';

export interface AiChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
  action?: AiChatAction;
  transaction?: Transaction;
  draft?: ParsedTransactionDraft;
}

export interface AiChatRequest {
  message: string;
  request_id: string;
  history?: Array<{ role: 'user' | 'assistant'; content: string }>;
}

export interface AiChatResponse {
  reply: string;
  action: AiChatAction;
  transaction?: Transaction;
  draft?: ParsedTransactionDraft;
}
