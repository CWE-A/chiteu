import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Edit2, Plus, Search, Trash2 } from 'lucide-react';
import type {
  Account,
  Category,
  PaginatedResult,
  Transaction,
  TransactionType,
} from '@shared/types';
import { api } from '@/services/api';
import { formatDateVN, formatVND } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import {
  EmptyState,
  ErrorState,
  LoadingState,
} from '@/components/common/StateViews';

export function TransactionsPage() {
  const [searchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [type, setType] = useState<string>('');
  const [categoryId, setCategoryId] = useState('');
  const [accountId, setAccountId] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [page, setPage] = useState(1);

  const [result, setResult] = useState<PaginatedResult<Transaction> | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingTx, setDeletingTx] = useState<Transaction | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [txRes, cats, accs] = await Promise.all([
        api.getTransactions({
          q: q.trim() || undefined,
          type: (type as TransactionType) || undefined,
          categoryId: categoryId || undefined,
          accountId: accountId || undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
          minAmount: minAmount ? Number(minAmount) : undefined,
          maxAmount: maxAmount ? Number(maxAmount) : undefined,
          page,
          limit: 15,
        }),
        api.getCategories(),
        api.getAccounts(),
      ]);
      setResult(txRes);
      setCategories(cats);
      setAccounts(accs);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải danh sách giao dịch.'
      );
    } finally {
      setLoading(false);
    }
  }, [
    q,
    type,
    categoryId,
    accountId,
    startDate,
    endDate,
    minAmount,
    maxAmount,
    page,
  ]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const accMap = new Map(accounts.map((a) => [a.id, a]));

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    setSubmitting(true);
    try {
      await api.updateTransaction(editingTx.id, {
        type: editingTx.type,
        description: editingTx.description,
        amount: Number(editingTx.amount),
        category_id: editingTx.category_id,
        account_id: editingTx.account_id,
        transaction_date: editingTx.transaction_date,
        transaction_time: editingTx.transaction_time,
        note: editingTx.note,
      });
      setEditingTx(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cập nhật thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!deletingTx) return;
    setSubmitting(true);
    try {
      await api.deleteTransaction(deletingTx.id);
      setDeletingTx(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Xóa giao dịch thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Quản lý giao dịch</h1>
          <p className="text-sm text-muted-foreground">
            Tìm kiếm, lọc và chỉnh sửa toàn bộ thu chi
          </p>
        </div>
        <Link to="/transactions/new">
          <Button>
            <Plus className="h-4 w-4" />
            Thêm giao dịch
          </Button>
        </Link>
      </div>

      {/* Bộ lọc */}
      <Card>
        <CardHeader>
          <CardTitle className="text-sm font-medium">Bộ lọc & Tìm kiếm</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setPage(1);
              }}
              placeholder="Tên hoặc ghi chú..."
              className="pl-9"
            />
          </div>

          <Select
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả loại giao dịch</option>
            <option value="expense">Chi tiêu</option>
            <option value="income">Thu nhập</option>
          </Select>

          <Select
            value={categoryId}
            onChange={(e) => {
              setCategoryId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả danh mục</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.type === 'income' ? 'Thu' : 'Chi'})
              </option>
            ))}
          </Select>

          <Select
            value={accountId}
            onChange={(e) => {
              setAccountId(e.target.value);
              setPage(1);
            }}
          >
            <option value="">Tất cả tài khoản</option>
            {accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </Select>

          <Input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setPage(1);
            }}
            title="Từ ngày"
          />
          <Input
            type="date"
            value={endDate}
            onChange={(e) => {
              setEndDate(e.target.value);
              setPage(1);
            }}
            title="Đến ngày"
          />
          <Input
            type="number"
            placeholder="Số tiền từ (VNĐ)"
            value={minAmount}
            onChange={(e) => {
              setMinAmount(e.target.value);
              setPage(1);
            }}
          />
          <Input
            type="number"
            placeholder="Số tiền đến (VNĐ)"
            value={maxAmount}
            onChange={(e) => {
              setMaxAmount(e.target.value);
              setPage(1);
            }}
          />
        </CardContent>
      </Card>

      {loading ? (
        <LoadingState />
      ) : error ? (
        <ErrorState message={error} onRetry={loadData} />
      ) : !result || result.items.length === 0 ? (
        <EmptyState
          title="Không tìm thấy giao dịch"
          description="Thử thay đổi điều kiện lọc hoặc thêm giao dịch mới."
        />
      ) : (
        <Card>
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b bg-muted/40 text-left text-muted-foreground">
                    <th className="p-3 font-medium">Ngày giờ</th>
                    <th className="p-3 font-medium">Tên giao dịch</th>
                    <th className="p-3 font-medium">Danh mục</th>
                    <th className="p-3 font-medium">Tài khoản</th>
                    <th className="p-3 font-medium">Nguồn</th>
                    <th className="p-3 text-right font-medium">Số tiền</th>
                    <th className="p-3 text-right font-medium">Thao tác</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {result.items.map((tx) => (
                    <tr key={tx.id} className="hover:bg-muted/30">
                      <td className="p-3 whitespace-nowrap text-muted-foreground">
                        <div>{formatDateVN(tx.transaction_date)}</div>
                        <div className="text-xs">{tx.transaction_time}</div>
                      </td>
                      <td className="p-3">
                        <div className="font-medium">{tx.description}</div>
                        {tx.note && (
                          <div className="text-xs text-muted-foreground">
                            {tx.note}
                          </div>
                        )}
                      </td>
                      <td className="p-3">
                        {catMap.get(tx.category_id)?.name || 'Khác'}
                      </td>
                      <td className="p-3">
                        {accMap.get(tx.account_id)?.name || 'N/A'}
                      </td>
                      <td className="p-3">
                        <Badge variant="secondary">
                          {tx.source === 'chatbot' ? 'Chatbot' : 'Form'}
                        </Badge>
                      </td>
                      <td
                        className={`p-3 text-right font-semibold whitespace-nowrap ${
                          tx.type === 'income'
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {tx.type === 'income' ? '+' : '-'}
                        {formatVND(tx.amount)}
                      </td>
                      <td className="p-3 text-right whitespace-nowrap">
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setEditingTx({ ...tx })}
                          title="Sửa"
                        >
                          <Edit2 className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => setDeletingTx(tx)}
                          title="Xóa"
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {result.totalPages > 1 && (
              <div className="flex items-center justify-between border-t px-4 py-3 text-sm">
                <span className="text-muted-foreground">
                  Trang {result.page} / {result.totalPages} ({result.total} giao
                  dịch)
                </span>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => p - 1)}
                  >
                    Trước
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={page >= result.totalPages}
                    onClick={() => setPage((p) => p + 1)}
                  >
                    Sau
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal sửa giao dịch */}
      <Dialog
        open={Boolean(editingTx)}
        onClose={() => setEditingTx(null)}
        title="Chỉnh sửa giao dịch"
      >
        {editingTx && (
          <form onSubmit={handleSaveEdit} className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Loại</label>
                <Select
                  value={editingTx.type}
                  onChange={(e) =>
                    setEditingTx({
                      ...editingTx,
                      type: e.target.value as TransactionType,
                    })
                  }
                >
                  <option value="expense">Chi tiêu</option>
                  <option value="income">Thu nhập</option>
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Số tiền (VNĐ)
                </label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={editingTx.amount}
                  onChange={(e) =>
                    setEditingTx({
                      ...editingTx,
                      amount: Number(e.target.value),
                    })
                  }
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">
                Tên giao dịch
              </label>
              <Input
                required
                value={editingTx.description}
                onChange={(e) =>
                  setEditingTx({ ...editingTx, description: e.target.value })
                }
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Danh mục</label>
                <Select
                  value={editingTx.category_id}
                  onChange={(e) =>
                    setEditingTx({ ...editingTx, category_id: e.target.value })
                  }
                >
                  {categories
                    .filter((c) => c.type === editingTx.type)
                    .map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                </Select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">
                  Tài khoản
                </label>
                <Select
                  value={editingTx.account_id}
                  onChange={(e) =>
                    setEditingTx({ ...editingTx, account_id: e.target.value })
                  }
                >
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-medium">Ngày</label>
                <Input
                  type="date"
                  required
                  value={editingTx.transaction_date}
                  onChange={(e) =>
                    setEditingTx({
                      ...editingTx,
                      transaction_date: e.target.value,
                    })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium">Giờ</label>
                <Input
                  type="time"
                  step="1"
                  value={editingTx.transaction_time}
                  onChange={(e) =>
                    setEditingTx({
                      ...editingTx,
                      transaction_time: e.target.value,
                    })
                  }
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-medium">Ghi chú</label>
              <Input
                value={editingTx.note}
                onChange={(e) =>
                  setEditingTx({ ...editingTx, note: e.target.value })
                }
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingTx(null)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? 'Đang lưu...' : 'Lưu thay đổi'}
              </Button>
            </div>
          </form>
        )}
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingTx)}
        onClose={() => setDeletingTx(null)}
        onConfirm={handleDelete}
        loading={submitting}
        title="Xóa giao dịch"
        description={`Bạn có chắc muốn xóa giao dịch "${deletingTx?.description}" (${formatVND(deletingTx?.amount || 0)})? Số dư tài khoản và Dashboard sẽ được cập nhật lại ngay lập tức.`}
      />
    </div>
  );
}
