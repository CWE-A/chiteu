import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDashboardData,
  computeAccountsWithBalance,
  computeBudgetsWithProgress,
} from '../src/services/finance.service.ts';
import { normalizeVietnameseAmount } from '../src/services/ai.service.ts';
import type { Budget, Category, Transaction, Transfer } from '../../shared/types/index.ts';

test('normalizeVietnameseAmount parses Vietnamese currency expressions accurately', () => {
  assert.equal(normalizeVietnameseAmount('10k'), 10_000);
  assert.equal(normalizeVietnameseAmount('25 nghìn'), 25_000);
  assert.equal(normalizeVietnameseAmount('350k'), 350_000);
  assert.equal(normalizeVietnameseAmount('15 triệu'), 15_000_000);
  assert.equal(normalizeVietnameseAmount('1.5tr'), 1_500_000);
  assert.equal(normalizeVietnameseAmount(120000), 120_000);
});

test('computeAccountsWithBalance and buildDashboardData exclude transfers from income/expense', () => {
  const accountRows = [
    {
      id: 'acc_cash',
      user_id: 'u1',
      name: 'Tiền mặt',
      type: 'cash',
      initial_balance: '1000000',
      note: '',
      is_active: 'true',
      created_at: '',
      updated_at: '',
    },
    {
      id: 'acc_bank',
      user_id: 'u1',
      name: 'Ngân hàng',
      type: 'bank',
      initial_balance: '5000000',
      note: '',
      is_active: 'true',
      created_at: '',
      updated_at: '',
    },
  ];

  const categories: Category[] = [
    {
      id: 'cat_food',
      user_id: 'u1',
      name: 'Ăn uống',
      type: 'expense',
      icon: 'utensils',
      color: '#f43f5e',
      is_default: true,
      sort_order: 1,
      created_at: '',
      updated_at: '',
    },
    {
      id: 'cat_salary',
      user_id: 'u1',
      name: 'Lương',
      type: 'income',
      icon: 'banknote',
      color: '#10b981',
      is_default: true,
      sort_order: 2,
      created_at: '',
      updated_at: '',
    },
  ];

  const transactions: Transaction[] = [
    {
      id: 'tx1',
      user_id: 'u1',
      transaction_date: '2026-12-10',
      transaction_time: '08:00:00',
      type: 'income',
      description: 'Nhận lương',
      amount: 15_000_000,
      category_id: 'cat_salary',
      account_id: 'acc_bank',
      note: '',
      source: 'form',
      status: 'active',
      created_at: '',
      updated_at: '',
    },
    {
      id: 'tx2',
      user_id: 'u1',
      transaction_date: '2026-12-10',
      transaction_time: '12:00:00',
      type: 'expense',
      description: 'Ăn trưa',
      amount: 50_000,
      category_id: 'cat_food',
      account_id: 'acc_cash',
      note: '',
      source: 'chatbot',
      status: 'active',
      created_at: '',
      updated_at: '',
    },
  ];

  const transfers: Transfer[] = [
    {
      id: 'tr1',
      user_id: 'u1',
      transfer_date: '2026-12-10',
      transfer_time: '10:00:00',
      from_account_id: 'acc_bank',
      to_account_id: 'acc_cash',
      amount: 500_000,
      note: 'Rút tiền mặt',
      status: 'active',
      created_at: '',
      updated_at: '',
    },
  ];

  const accounts = computeAccountsWithBalance(accountRows, transactions, transfers);
  const cash = accounts.find((a) => a.id === 'acc_cash')!;
  const bank = accounts.find((a) => a.id === 'acc_bank')!;

  // Cash: 1,000,000 - 50,000 + 500,000 = 1,450,000
  assert.equal(cash.current_balance, 1_450_000);
  // Bank: 5,000,000 + 15,000,000 - 500,000 = 19,500,000
  assert.equal(bank.current_balance, 19_500_000);

  const dash = buildDashboardData(
    transactions,
    categories,
    accounts,
    'custom',
    '2026-12-01',
    '2026-12-31'
  );
  // Transfer must NOT be included in income or expense
  assert.equal(dash.summary.total_income, 15_000_000);
  assert.equal(dash.summary.total_expense, 50_000);
  assert.equal(dash.summary.net_cashflow, 14_950_000);
  assert.equal(dash.summary.total_balance, 20_950_000);
});

test('computeBudgetsWithProgress triggers 80%, 100%, and exceeded alerts accurately', () => {
  const categories: Category[] = [
    {
      id: 'c1',
      user_id: 'u1',
      name: 'Ăn uống',
      type: 'expense',
      icon: 'utensils',
      color: '#f43f5e',
      is_default: true,
      sort_order: 1,
      created_at: '',
      updated_at: '',
    },
  ];
  const budgets: Budget[] = [
    {
      id: 'b1',
      user_id: 'u1',
      category_id: 'c1',
      month: 12,
      year: 2026,
      amount_limit: 1_000_000,
      note: '',
      created_at: '',
      updated_at: '',
    },
  ];

  const makeTx = (amount: number): Transaction => ({
    id: 'tx',
    user_id: 'u1',
    transaction_date: '2026-12-10',
    transaction_time: '12:00:00',
    type: 'expense',
    description: 'Test',
    amount,
    category_id: 'c1',
    account_id: 'a1',
    note: '',
    source: 'form',
    status: 'active',
    created_at: '',
    updated_at: '',
  });

  assert.equal(
    computeBudgetsWithProgress(budgets, categories, [makeTx(800_000)], 12, 2026)[0]
      .alert_level,
    'warning_80'
  );
  assert.equal(
    computeBudgetsWithProgress(budgets, categories, [makeTx(1_000_000)], 12, 2026)[0]
      .alert_level,
    'reached_100'
  );
  assert.equal(
    computeBudgetsWithProgress(budgets, categories, [makeTx(1_200_000)], 12, 2026)[0]
      .alert_level,
    'exceeded'
  );
});
