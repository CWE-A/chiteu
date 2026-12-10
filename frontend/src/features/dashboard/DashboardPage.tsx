import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDownRight,
  ArrowUpRight,
  Bot,
  PiggyBank,
  Plus,
  Scale,
  Wallet,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type {
  Account,
  Category,
  DashboardData,
  DateRangePreset,
} from '@shared/types';
import { api } from '@/services/api';
import { formatDateVN, formatShortVND, formatVND } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Badge } from '@/components/ui/badge';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/common/StateViews';

const PRESET_OPTIONS: Array<{ value: DateRangePreset; label: string }> = [
  { value: 'today', label: 'Hôm nay' },
  { value: 'yesterday', label: 'Hôm qua' },
  { value: '7d', label: '7 ngày gần nhất' },
  { value: 'this_month', label: 'Tháng này' },
  { value: 'last_month', label: 'Tháng trước' },
  { value: 'this_quarter', label: 'Quý này' },
  { value: 'this_year', label: 'Năm nay' },
  { value: 'custom', label: 'Tùy chỉnh khoảng ngày' },
];

const CHART_COLORS = [
  '#3b82f6',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
  '#6366f1',
];

export function DashboardPage() {
  const [preset, setPreset] = useState<DateRangePreset>('this_month');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (preset === 'custom' && (!startDate || !endDate)) return;
    setLoading(true);
    setError(null);
    try {
      const [dash, cats, accs] = await Promise.all([
        api.getDashboard({
          preset,
          startDate: preset === 'custom' ? startDate : undefined,
          endDate: preset === 'custom' ? endDate : undefined,
        }),
        api.getCategories(),
        api.getAccounts(),
      ]);
      setData(dash);
      setCategories(cats);
      setAccounts(accs);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải dữ liệu Dashboard.'
      );
    } finally {
      setLoading(false);
    }
  }, [preset, startDate, endDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Tổng quan tài chính</h1>
          <p className="text-sm text-muted-foreground">
            {data
              ? `Kỳ thống kê: ${formatDateVN(data.period.start_date)} – ${formatDateVN(data.period.end_date)}`
              : 'Theo dõi thu nhập, chi tiêu và số dư thực tế'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={preset}
            onChange={(e) => setPreset(e.target.value as DateRangePreset)}
            className="w-48"
          >
            {PRESET_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </Select>

          {preset === 'custom' && (
            <div className="flex items-center gap-2">
              <Input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-36"
              />
              <span className="text-muted-foreground">-</span>
              <Input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-36"
              />
            </div>
          )}

          <Link to="/transactions/new">
            <Button size="sm">
              <Plus className="h-4 w-4" />
              Thêm giao dịch
            </Button>
          </Link>
        </div>
      </div>

      {loading ? (
        <LoadingState text="Đang tổng hợp dữ liệu tài chính..." />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : !data ? (
        <EmptyState title="Chưa có dữ liệu" />
      ) : (
        <>
          {/* 5 Thẻ thống kê */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Tổng số dư hiện tại
                </CardTitle>
                <Wallet className="h-4 w-4 text-blue-500" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-blue-600 dark:text-blue-400">
                  {formatVND(data.summary.total_balance)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Tổng các tài khoản
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Tổng thu nhập
                </CardTitle>
                <ArrowUpRight className="h-4 w-4 text-emerald-500" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                  {formatVND(data.summary.total_income)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Trong kỳ đã chọn
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Tổng chi tiêu
                </CardTitle>
                <ArrowDownRight className="h-4 w-4 text-rose-500" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-rose-600 dark:text-rose-400">
                  {formatVND(data.summary.total_expense)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {data.summary.transaction_count} giao dịch
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Chênh lệch thu chi
                </CardTitle>
                <Scale className="h-4 w-4 text-indigo-500" />
              </CardHeader>
              <CardContent>
                <div
                  className={`text-xl font-bold ${
                    data.summary.net_cashflow >= 0
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {data.summary.net_cashflow >= 0 ? '+' : ''}
                  {formatVND(data.summary.net_cashflow)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Thu nhập - Chi tiêu
                </p>
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="flex flex-row items-center justify-between pb-2">
                <CardTitle className="text-sm font-medium text-muted-foreground">
                  Tỷ lệ tiết kiệm
                </CardTitle>
                <PiggyBank className="h-4 w-4 text-amber-500" />
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold">
                  {data.summary.savings_rate.toFixed(1)}%
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Trên tổng thu nhập
                </p>
              </CardContent>
            </Card>
          </div>

          {/* 4 Biểu đồ */}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Thu nhập và Chi tiêu theo thời gian</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {data.time_series.length === 0 ? (
                  <EmptyState title="Chưa có dữ liệu trong kỳ này" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.time_series}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis
                        fontSize={12}
                        tickFormatter={(v: number) => formatShortVND(v)}
                      />
                      <Tooltip
                        formatter={(value: number) => formatVND(value)}
                      />
                      <Legend />
                      <Bar
                        dataKey="income"
                        name="Thu nhập"
                        fill="#10b981"
                        radius={[4, 4, 0, 0]}
                      />
                      <Bar
                        dataKey="expense"
                        name="Chi tiêu"
                        fill="#f43f5e"
                        radius={[4, 4, 0, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Chi tiêu theo danh mục</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {data.expense_by_category.length === 0 ? (
                  <EmptyState title="Chưa có khoản chi nào" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.expense_by_category}
                        dataKey="amount"
                        nameKey="category_name"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        label={(entry) =>
                          `${entry.category_name} (${entry.percent.toFixed(0)}%)`
                        }
                      >
                        {data.expense_by_category.map((item, idx) => (
                          <Cell
                            key={item.category_id}
                            fill={
                              item.category_color ||
                              CHART_COLORS[idx % CHART_COLORS.length]
                            }
                          />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(value: number) => formatVND(value)}
                      />
                    </PieChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Chi tiêu theo phương thức thanh toán</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {data.expense_by_account.length === 0 ? (
                  <EmptyState title="Chưa có dữ liệu thanh toán" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                      data={data.expense_by_account}
                      layout="vertical"
                      margin={{ left: 20 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis
                        type="number"
                        fontSize={12}
                        tickFormatter={(v: number) => formatShortVND(v)}
                      />
                      <YAxis
                        type="category"
                        dataKey="account_name"
                        fontSize={12}
                        width={110}
                      />
                      <Tooltip
                        formatter={(value: number) => formatVND(value)}
                      />
                      <Bar
                        dataKey="amount"
                        name="Chi tiêu"
                        fill="#3b82f6"
                        radius={[0, 4, 4, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Xu hướng tài chính</CardTitle>
              </CardHeader>
              <CardContent className="h-72">
                {data.time_series.length === 0 ? (
                  <EmptyState title="Chưa có dữ liệu xu hướng" />
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.time_series}>
                      <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                      <XAxis dataKey="label" fontSize={12} />
                      <YAxis
                        fontSize={12}
                        tickFormatter={(v: number) => formatShortVND(v)}
                      />
                      <Tooltip
                        formatter={(value: number) => formatVND(value)}
                      />
                      <Area
                        type="monotone"
                        dataKey="balance_trend"
                        name="Dòng tiền ròng tích lũy"
                        stroke="#3b82f6"
                        fill="#3b82f6"
                        fillOpacity={0.2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                )}
              </CardContent>
            </Card>
          </div>

          {/* Giao dịch gần đây */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Giao dịch gần đây</CardTitle>
              <div className="flex items-center gap-2">
                <Link to="/chatbot">
                  <Button variant="outline" size="sm">
                    <Bot className="h-4 w-4" />
                    AI Chatbot
                  </Button>
                </Link>
                <Link to="/transactions">
                  <Button variant="ghost" size="sm">
                    Xem tất cả
                  </Button>
                </Link>
              </div>
            </CardHeader>
            <CardContent>
              {data.recent_transactions.length === 0 ? (
                <EmptyState
                  title="Chưa có giao dịch nào"
                  description="Hãy thêm giao dịch mới hoặc sử dụng AI Chatbot để nhập liệu nhanh."
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="pb-2 font-medium">Tên giao dịch</th>
                        <th className="pb-2 font-medium">Danh mục</th>
                        <th className="pb-2 font-medium">Tài khoản</th>
                        <th className="pb-2 font-medium">Ngày</th>
                        <th className="pb-2 font-medium">Loại</th>
                        <th className="pb-2 text-right font-medium">Số tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {data.recent_transactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-muted/40">
                          <td className="py-3 font-medium">{tx.description}</td>
                          <td className="py-3">
                            {catMap.get(tx.category_id)?.name || 'Khác'}
                          </td>
                          <td className="py-3">
                            {accMap.get(tx.account_id)?.name || 'N/A'}
                          </td>
                          <td className="py-3 text-muted-foreground">
                            {formatDateVN(tx.transaction_date)}
                          </td>
                          <td className="py-3">
                            <Badge
                              variant={
                                tx.type === 'income' ? 'success' : 'danger'
                              }
                            >
                              {tx.type === 'income' ? 'Thu nhập' : 'Chi tiêu'}
                            </Badge>
                          </td>
                          <td
                            className={`py-3 text-right font-semibold ${
                              tx.type === 'income'
                                ? 'text-emerald-600 dark:text-emerald-400'
                                : 'text-rose-600 dark:text-rose-400'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatVND(tx.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
