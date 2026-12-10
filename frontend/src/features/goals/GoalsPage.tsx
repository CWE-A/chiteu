import { useCallback, useEffect, useState } from 'react';
import { Coins, Edit2, Plus, Target, Trash2 } from 'lucide-react';
import type { Goal } from '@shared/types';
import { api } from '@/services/api';
import { formatDateVN, formatVND, getTodayVN } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Progress } from '@/components/ui/progress';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/common/StateViews';

export function GoalsPage() {
  const [goals, setGoals] = useState<Goal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Goal | null>(null);
  const [name, setName] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [currentAmount, setCurrentAmount] = useState('0');
  const [startDate, setStartDate] = useState(getTodayVN());
  const [targetDate, setTargetDate] = useState(getTodayVN());
  const [note, setNote] = useState('');

  const [contributeGoal, setContributeGoal] = useState<Goal | null>(null);
  const [contributeAmount, setContributeAmount] = useState('');
  const [deleting, setDeleting] = useState<Goal | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setGoals(await api.getGoals());
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải mục tiêu tiết kiệm.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setTargetAmount('');
    setCurrentAmount('0');
    setStartDate(getTodayVN());
    setTargetDate(getTodayVN());
    setNote('');
    setModalOpen(true);
  };

  const openEdit = (g: Goal) => {
    setEditing(g);
    setName(g.name);
    setTargetAmount(String(g.target_amount));
    setCurrentAmount(String(g.current_amount));
    setStartDate(g.start_date);
    setTargetDate(g.target_date);
    setNote(g.note);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const payload = {
        name: name.trim(),
        target_amount: Math.round(Number(targetAmount)),
        current_amount: Math.round(Number(currentAmount) || 0),
        start_date: startDate,
        target_date: targetDate,
        note: note.trim(),
      };
      if (editing) {
        await api.updateGoal(editing.id, payload);
      } else {
        await api.createGoal(payload);
      }
      setModalOpen(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu mục tiêu thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleContribute = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!contributeGoal) return;
    const amt = Math.round(Number(contributeAmount));
    if (!amt || amt <= 0) return;
    setSubmitting(true);
    try {
      await api.contributeGoal(contributeGoal.id, { amount: amt });
      setContributeGoal(null);
      setContributeAmount('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nạp tiết kiệm thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setSubmitting(true);
    try {
      await api.deleteGoal(deleting.id);
      setDeleting(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xóa mục tiêu thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Mục tiêu tiết kiệm
          </h1>
          <p className="text-sm text-muted-foreground">
            Theo dõi tiến độ tích lũy cho các kế hoạch tài chính của bạn
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Tạo mục tiêu
        </Button>
      </div>

      {error && <ErrorState message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingState />
      ) : goals.length === 0 ? (
        <EmptyState
          title="Chưa có mục tiêu tiết kiệm"
          description="Hãy tạo mục tiêu đầu tiên (VD: Quỹ dự phòng, Mua xe, Du lịch...)"
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {goals.map((g) => {
            const pct =
              g.target_amount > 0
                ? (g.current_amount / g.target_amount) * 100
                : 0;
            return (
              <Card key={g.id}>
                <CardHeader className="flex flex-row items-start justify-between pb-2">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                      <Target className="h-4 w-4" />
                    </div>
                    <div>
                      <CardTitle>{g.name}</CardTitle>
                      <p className="text-xs text-muted-foreground">
                        {formatDateVN(g.start_date)} →{' '}
                        {formatDateVN(g.target_date)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <Badge
                      variant={
                        g.status === 'completed' ? 'success' : 'secondary'
                      }
                    >
                      {g.status === 'completed' ? 'Hoàn thành' : 'Đang thực hiện'}
                    </Badge>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => openEdit(g)}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => setDeleting(g)}
                    >
                      <Trash2 className="h-4 w-4 text-destructive" />
                    </Button>
                  </div>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Progress value={pct} indicatorClassName="bg-emerald-500" />
                  <div className="flex items-center justify-between text-xs">
                    <span>
                      Đã tích lũy:{' '}
                      <strong className="text-emerald-600 dark:text-emerald-400">
                        {formatVND(g.current_amount)}
                      </strong>{' '}
                      ({pct.toFixed(1)}%)
                    </span>
                    <span className="text-muted-foreground">
                      Mục tiêu: {formatVND(g.target_amount)}
                    </span>
                  </div>
                  {g.note && (
                    <p className="text-xs text-muted-foreground">{g.note}</p>
                  )}
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setContributeGoal(g)}
                  >
                    <Coins className="h-4 w-4" />
                    Thêm tiền tiết kiệm
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Chỉnh sửa mục tiêu' : 'Tạo mục tiêu tiết kiệm'}
      >
        <form onSubmit={handleSave} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">
              Tên mục tiêu
            </label>
            <Input
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="VD: Quỹ dự phòng 6 tháng"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Số tiền mục tiêu (VNĐ)
              </label>
              <Input
                type="number"
                min={1}
                required
                value={targetAmount}
                onChange={(e) => setTargetAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Số tiền hiện có (VNĐ)
              </label>
              <Input
                type="number"
                min={0}
                value={currentAmount}
                onChange={(e) => setCurrentAmount(e.target.value)}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Ngày bắt đầu
              </label>
              <Input
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Ngày dự kiến hoàn thành
              </label>
              <Input
                type="date"
                required
                value={targetDate}
                onChange={(e) => setTargetDate(e.target.value)}
              />
            </div>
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

      <Dialog
        open={Boolean(contributeGoal)}
        onClose={() => setContributeGoal(null)}
        title={`Nạp vào: ${contributeGoal?.name}`}
      >
        <form onSubmit={handleContribute} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">
              Số tiền thêm (VNĐ)
            </label>
            <Input
              type="number"
              min={1}
              required
              value={contributeAmount}
              onChange={(e) => setContributeAmount(e.target.value)}
              placeholder="VD: 1000000"
              autoFocus
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setContributeGoal(null)}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang cập nhật...' : 'Xác nhận'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        loading={submitting}
        title="Xóa mục tiêu"
        description={`Bạn có chắc muốn xóa mục tiêu "${deleting?.name}"?`}
      />
    </div>
  );
}
