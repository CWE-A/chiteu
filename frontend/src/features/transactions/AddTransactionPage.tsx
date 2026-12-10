import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2 } from 'lucide-react';
import type { Account, Category, TransactionType } from '@shared/types';
import { api } from '@/services/api';
import { getNowTimeVN, getTodayVN } from '@/utils/format';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ErrorState, LoadingState } from '@/components/common/StateViews';

export function AddTransactionPage() {
  const navigate = useNavigate();
  const [type, setType] = useState<TransactionType>('expense');
  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [date, setDate] = useState(getTodayVN());
  const [time, setTime] = useState(getNowTimeVN());
  const [note, setNote] = useState('');

  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.getCategories(), api.getAccounts()])
      .then(([cats, accs]) => {
        setCategories(cats);
        setAccounts(accs.filter((a) => a.is_active));
        const firstAcc = accs.find((a) => a.is_active);
        if (firstAcc) setAccountId(firstAcc.id);
      })
      .catch((err) => {
        setError(
          err instanceof Error
            ? err.message
            : 'Không thể tải danh mục và tài khoản.'
        );
      })
      .finally(() => setLoading(false));
  }, []);

  const filteredCategories = categories.filter((c) => c.type === type);

  useEffect(() => {
    if (
      filteredCategories.length > 0 &&
      !filteredCategories.some((c) => c.id === categoryId)
    ) {
      setCategoryId(filteredCategories[0].id);
    }
  }, [type, categories, categoryId, filteredCategories]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericAmount = Math.round(Number(amount));
    if (!description.trim() || !numericAmount || numericAmount <= 0) {
      setError('Vui lòng nhập tên giao dịch và số tiền hợp lệ (> 0).');
      return;
    }
    if (!categoryId || !accountId) {
      setError('Vui lòng chọn danh mục và tài khoản thanh toán.');
      return;
    }

    setSubmitting(true);
    setError(null);
    setSuccessMsg(null);
    try {
      await api.createTransaction({
        type,
        description: description.trim(),
        amount: numericAmount,
        category_id: categoryId,
        account_id: accountId,
        transaction_date: date,
        transaction_time: time,
        note: note.trim(),
        source: 'form',
        idempotency_key: crypto.randomUUID(),
      });
      setSuccessMsg('Đã lưu giao dịch thành công!');
      setDescription('');
      setAmount('');
      setNote('');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Lưu giao dịch thất bại.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Thêm giao dịch mới</h1>
        <p className="text-sm text-muted-foreground">
          Ghi nhận thu nhập hoặc chi tiêu vào sổ giao dịch
        </p>
      </div>

      {error && <ErrorState message={error} />}

      {successMsg && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 className="h-4 w-4" />
            {successMsg}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => navigate('/transactions')}
          >
            Xem danh sách
          </Button>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Thông tin giao dịch</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
              <button
                type="button"
                onClick={() => setType('expense')}
                className={`rounded-md py-2 text-sm font-medium transition-colors ${
                  type === 'expense'
                    ? 'bg-rose-500 text-white shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Chi tiêu
              </button>
              <button
                type="button"
                onClick={() => setType('income')}
                className={`rounded-md py-2 text-sm font-medium transition-colors ${
                  type === 'income'
                    ? 'bg-emerald-500 text-white shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                Thu nhập
              </button>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Tên giao dịch *</label>
                <Input
                  required
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="VD: Ăn trưa, Nhận lương..."
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Số tiền (VNĐ) *</label>
                <Input
                  type="number"
                  min={1}
                  step={1}
                  required
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  placeholder="VD: 50000"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Danh mục *</label>
                <Select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                >
                  {filteredCategories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </Select>
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  Tài khoản thanh toán *
                </label>
                <Select
                  value={accountId}
                  onChange={(e) => setAccountId(e.target.value)}
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Ngày giao dịch *</label>
                <Input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-sm font-medium">Giờ giao dịch</label>
                <Input
                  type="time"
                  step="1"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="text-sm font-medium">Ghi chú</label>
              <Input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Ghi chú thêm (không bắt buộc)..."
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate('/transactions')}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Đang lưu...' : 'Lưu giao dịch'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
