import { useCallback, useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { ReportData, ReportMode } from '@shared/types';
import { api } from '@/services/api';
import { formatDateVN, formatShortVND, formatVND, getTodayVN } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/common/StateViews';

export function ReportsPage() {
  const now = new Date();
  const [mode, setMode] = useState<ReportMode>('month');
  const [date, setDate] = useState(getTodayVN());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [quarter, setQuarter] = useState(Math.floor(now.getMonth() / 3) + 1);
  const [year, setYear] = useState(now.getFullYear());

  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.getReports({ mode, date, month, quarter, year });
      setReport(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải báo cáo.');
    } finally {
      setLoading(false);
    }
  }, [mode, date, month, quarter, year]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const exportCsv = () => {
    if (!report) return;
    const headers = [
      'ID',
      'Ngày',
      'Giờ',
      'Loại',
      'Mô tả',
      'Số tiền (VND)',
      'Ghi chú',
      'Nguồn',
    ];
    const rows = report.transactions.map((t) => [
      t.id,
      t.transaction_date,
      t.transaction_time,
      t.type === 'income' ? 'Thu nhập' : 'Chi tiêu',
      `"${(t.description || '').replace(/"/g, '""')}"`,
      t.amount,
      `"${(t.note || '').replace(/"/g, '""')}"`,
      t.source,
    ]);
    const csv =
      '\uFEFF' + [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bao-cao-${mode}-${report.start_date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Báo cáo & Thống kê
          </h1>
          <p className="text-sm text-muted-foreground">
            Phân tích chi tiết theo ngày, tháng, quý và năm
          </p>
        </div>
        <Button variant="outline" onClick={exportCsv} disabled={!report}>
          <Download className="h-4 w-4" />
          Xuất CSV / Excel
        </Button>
      </div>

      {/* Bộ chọn chế độ */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-4">
          <div className="inline-flex rounded-lg bg-muted p-1">
            {(
              [
                ['day', 'Theo ngày'],
                ['month', 'Theo tháng'],
                ['quarter', 'Theo quý'],
                ['year', 'Theo năm'],
              ] as Array<[ReportMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setMode(m)}
                className={`rounded-md px-3 py-1.5 text-sm font-medium ${
                  mode === m
                    ? 'bg-background shadow-sm'
                    : 'text-muted-foreground'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'day' && (
            <Input
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-40"
            />
          )}
          {mode === 'month' && (
            <Select
              value={month}
              onChange={(e) => setMonth(Number(e.target.value))}
              className="w-32"
            >
              {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                <option key={m} value={m}>
                  Tháng {m}
                </option>
              ))}
            </Select>
          )}
          {mode === 'quarter' && (
            <Select
              value={quarter}
              onChange={(e) => setQuarter(Number(e.target.value))}
              className="w-28"
            >
              {[1, 2, 3, 4].map((q) => (
                <option key={q} value={q}>
                  Quý {q}
                </option>
              ))}
            </Select>
          )}
          {mode !== 'day' && (
            <Input
              type="number"
              value={year}
              onChange={(e) => setYear(Number(e.target.value))}
              className="w-24"
            />
          )}
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : !report ? (
        <EmptyState title="Không có dữ liệu báo cáo" />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  Tổng thu nhập ({report.period_label})
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-emerald-600 dark:text-emerald-400">
                  {formatVND(report.total_income)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  Tổng chi tiêu
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-rose-600 dark:text-rose-400">
                  {formatVND(report.total_expense)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  Tiết kiệm ròng
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-blue-600 dark:text-blue-400">
                  {formatVND(report.net_savings)}
                </div>
              </CardContent>
            </Card>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-xs text-muted-foreground">
                  Danh mục chi lớn nhất
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="text-base font-bold">
                  {report.top_expense_category
                    ? `${report.top_expense_category.category_name} (${formatVND(report.top_expense_category.amount)})`
                    : 'Chưa có'}
                </div>
              </CardContent>
            </Card>
          </div>

          {report.comparison && (
            <Card>
              <CardContent className="flex flex-wrap gap-6 p-4 text-sm">
                <span>
                  So với kỳ trước: Thu nhập{' '}
                  <strong>
                    {report.comparison.income_change_percent >= 0 ? '+' : ''}
                    {report.comparison.income_change_percent.toFixed(1)}%
                  </strong>
                </span>
                <span>
                  Chi tiêu{' '}
                  <strong>
                    {report.comparison.expense_change_percent >= 0 ? '+' : ''}
                    {report.comparison.expense_change_percent.toFixed(1)}%
                  </strong>
                </span>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle>Biểu đồ thu chi ({report.period_label})</CardTitle>
            </CardHeader>
            <CardContent className="h-72">
              {report.time_series.length === 0 ? (
                <EmptyState title="Không có dữ liệu biểu đồ" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={report.time_series}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                    <XAxis dataKey="label" fontSize={12} />
                    <YAxis
                      fontSize={12}
                      tickFormatter={(v: number) => formatShortVND(v)}
                    />
                    <Tooltip formatter={(v: number) => formatVND(v)} />
                    <Legend />
                    <Bar dataKey="income" name="Thu nhập" fill="#10b981" />
                    <Bar dataKey="expense" name="Chi tiêu" fill="#f43f5e" />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                Chi tiết giao dịch ({report.transaction_count})
              </CardTitle>
            </CardHeader>
            <CardContent>
              {report.transactions.length === 0 ? (
                <EmptyState title="Không có giao dịch trong kỳ này" />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b text-left text-muted-foreground">
                        <th className="pb-2 font-medium">Ngày</th>
                        <th className="pb-2 font-medium">Mô tả</th>
                        <th className="pb-2 font-medium">Loại</th>
                        <th className="pb-2 text-right font-medium">Số tiền</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {report.transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="py-2 text-muted-foreground">
                            {formatDateVN(t.transaction_date)}
                          </td>
                          <td className="py-2 font-medium">{t.description}</td>
                          <td className="py-2">
                            {t.type === 'income' ? 'Thu nhập' : 'Chi tiêu'}
                          </td>
                          <td className="py-2 text-right font-semibold">
                            {formatVND(t.amount)}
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
