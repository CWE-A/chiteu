import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Edit2, Plus, Trash2 } from 'lucide-react';
import type { BudgetWithProgress, Category } from '@shared/types';
import { api } from '@/services/api';
import { formatVND } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { Select } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/common/StateViews';

export function BudgetsPage() {
  const now = new Date();
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [year, setYear] = useState(now.getFullYear());
  const [budgets, setBudgets] = useState<BudgetWithProgress[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BudgetWithProgress | null>(null);
  const [categoryId, setCategoryId] = useState('');
  const [amountLimit, setAmountLimit] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [deleting, setDeleting] = useState<BudgetWithProgress | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [bData, cats] = await Promise.all([
        api.getBudgets(month, year),
        api.getCategories(),
      ]);
      setBudgets(bData);
      setCategories(cats.filter((c) => c.type === 'expense'));
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải ngân sách.'
      );
    } finally {
      setLoading(false);
    }
  }, [month, year]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setCategoryId(categories[0]?.id || '');
    setAmountLimit('');
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (b: BudgetWithProgress) => {
    setEditing(b);
    setCategoryId(b.category_id);
    setAmountLimit(String(b.amount_limit));
    setNote(b.note);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const limit = Math.round(Number(amountLimit));
    if (!limit || limit <= 0) return;
    setSubmitting(true);
    setError(null);
    try {
      if (editing) {
        await api.updateBudget(editing.id, {
          amount_limit: limit,
          note: note.trim(),
        });
      } else {
        await api.createBudget({
          category_id: categoryId,
          month,
          year,
          amount_limit: limit,
          note: note.trim(),
        });
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu ngân sách thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setSubmitting(true);
    try {
      await api.deleteBudget(deleting.id);
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xóa ngân sách thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const renderAlertBadge = (b: BudgetWithProgress) => {
    if (b.alert_level === 'exceeded') {
      return <Badge variant="danger">Vượt ngân sách</Badge>;
    }
    if (b.alert_level === 'reached_100') {
      return <Badge variant="danger">Đạt 100%</Badge>;
    }
    if (b.alert_level === 'warning_80') {
      return <Badge variant="warning">Đạt ≥ 80%</Badge>;
    }
    return <Badge variant="success">An toàn</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Ngân sách tháng</h1>
          <p className="text-sm text-muted-foreground">
            Thiết lập hạn mức chi tiêu theo từng danh mục và cảnh báo sớm
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Select
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="w-28"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                Tháng {m}
              </option>
            ))}
          </Select>
          <Input
            type="number"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24"
          />
          <Button onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Thiết lập
          </Button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingState />
      ) : budgets.length === 0 ? (
        <EmptyState
          title={`Chưa có ngân sách cho tháng ${month}/${year}`}
          description="Thiết lập hạn mức để hệ thống tự động cảnh báo khi đạt 80%, 100% hoặc vượt mức."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {budgets.map((b) => {
            const barColor =
              b.alert_level === 'exceeded' || b.alert_level === 'reached_100'
                ? 'bg-rose-500'
                : b.alert_level === 'warning_80'
                  ? 'bg-amber-500'
                  : 'bg-emerald-500';
            return (
              <Card key={b.id}>
                <CardHeader className="flex flex-row items-start justify-between pb-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <CardTitle>{b.category_name}</CardTitle>
                      {renderAlertBadge(b)}
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Hạn mức: {formatVND(b.amount_limit)}
                    </p>
                  </div>
                  <div className="flex gap-1">
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(b)}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleting(b)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Progress
                    value={b.usage_percent}
                    indicatorClassName={barColor}
                  />
                  <div className="flex justify-between text-xs">
                    <span>
                      Đã dùng:{' '}
                      <strong className="text-foreground">
                        {formatVND(b.spent_amount)}
                      </strong>{' '}
                      ({b.usage_percent.toFixed(1)}%)
                    </span>
                    <span
                      className={
                        b.remaining_amount < 0
                          ? 'font-semibold text-rose-600'
                          : 'text-muted-foreground'
                      }
                    >
                      {b.remaining_amount >= 0
                        ? `Còn lại: ${formatVND(b.remaining_amount)}`
                        : `Vượt: ${formatVND(Math.abs(b.remaining_amount))}`}
                    </span>
                  </div>
                  {b.alert_level !== 'ok' && (
                    <div className="flex items-center gap-1.5 rounded-lg bg-amber-500/10 px-2.5 py-1.5 text-xs text-amber-700 dark:text-amber-300">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                      <span>
                        {b.alert_level === 'exceeded'
                          ? 'Chi tiêu đã vượt ngân sách tháng này!'
                          : b.alert_level === 'reached_100'
                            ? 'Bạn đã dùng hết 100% ngân sách danh mục này.'
                            : 'Bạn đã sử dụng từ 80% ngân sách trở lên.'}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Cập nhật ngân sách' : 'Thiết lập ngân sách mới'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          {!editing && (
            <div>
              <label className="mb-1 block text-xs font-medium">
                Danh mục chi tiêu
              </label>
              <Select
                value={categoryId}
                onChange={(e) => setCategoryId(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs font-medium">
              Hạn mức tháng {month}/{year} (VNĐ)
            </label>
            <Input
              type="number"
              min={1}
              required
              value={amountLimit}
              onChange={(e) => setAmountLimit(e.target.value)}
              placeholder="VD: 3000000"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Ghi chú</label>
            <Input value={note} onChange={(e) => setNote(e.target.value)} />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setModalOpen(false)}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={submitting}
        title="Xóa ngân sách"
        description={`Xóa ngân sách danh mục "${deleting?.category_name}" tháng ${month}/${year}?`}
      />
    </div>
  );
}
