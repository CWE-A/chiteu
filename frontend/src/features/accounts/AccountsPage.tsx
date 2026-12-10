import { useCallback, useEffect, useState } from 'react';
import { ArrowRightLeft, Edit2, Plus, Trash2, Wallet } from 'lucide-react';
import type { Account, AccountType, Transfer } from '@shared/types';
import { api } from '@/services/api';
import { formatDateVN, formatVND, getNowTimeVN, getTodayVN } from '@/utils/format';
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

const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Tiền mặt',
  bank: 'Ngân hàng',
  momo: 'MoMo',
  zalopay: 'ZaloPay',
  credit_card: 'Thẻ tín dụng',
  other: 'Tài khoản khác',
};

export function AccountsPage() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [transfers, setTransfers] = useState<Transfer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Account modal
  const [accModal, setAccModal] = useState(false);
  const [editingAcc, setEditingAcc] = useState<Account | null>(null);
  const [accName, setAccName] = useState('');
  const [accType, setAccType] = useState<AccountType>('bank');
  const [accInitial, setAccInitial] = useState('0');
  const [accNote, setAccNote] = useState('');

  // Transfer modal
  const [transferModal, setTransferModal] = useState(false);
  const [fromId, setFromId] = useState('');
  const [toId, setToId] = useState('');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(getTodayVN());
  const [transferNote, setTransferNote] = useState('');

  const [deletingAcc, setDeletingAcc] = useState<Account | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [accs, trfs] = await Promise.all([
        api.getAccounts(),
        api.getTransfers(),
      ]);
      setAccounts(accs);
      setTransfers(trfs);
      if (accs.length >= 2 && !fromId) {
        setFromId(accs[0].id);
        setToId(accs[1].id);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải tài khoản.'
      );
    } finally {
      setLoading(false);
    }
  }, [fromId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openCreateAcc = () => {
    setEditingAcc(null);
    setAccName('');
    setAccType('bank');
    setAccInitial('0');
    setAccNote('');
    setAccModal(true);
  };

  const openEditAcc = (acc: Account) => {
    setEditingAcc(acc);
    setAccName(acc.name);
    setAccType(acc.type);
    setAccInitial(String(acc.initial_balance));
    setAccNote(acc.note);
    setAccModal(true);
  };

  const handleSaveAcc = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editingAcc) {
        await api.updateAccount(editingAcc.id, {
          name: accName.trim(),
          type: accType,
          initial_balance: Math.round(Number(accInitial) || 0),
          note: accNote.trim(),
        });
      } else {
        await api.createAccount({
          name: accName.trim(),
          type: accType,
          initial_balance: Math.round(Number(accInitial) || 0),
          note: accNote.trim(),
        });
      }
      setAccModal(false);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Lưu tài khoản thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!fromId || !toId || fromId === toId) {
      setError('Vui lòng chọn 2 tài khoản khác nhau để chuyển tiền.');
      return;
    }
    const amt = Math.round(Number(transferAmount));
    if (!amt || amt <= 0) {
      setError('Số tiền chuyển phải lớn hơn 0.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await api.createTransfer({
        from_account_id: fromId,
        to_account_id: toId,
        amount: amt,
        transfer_date: transferDate,
        transfer_time: getNowTimeVN(),
        note: transferNote.trim(),
      });
      setTransferModal(false);
      setTransferAmount('');
      setTransferNote('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Chuyển tiền thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteAcc = async () => {
    if (!deletingAcc) return;
    setSubmitting(true);
    try {
      await api.deleteAccount(deletingAcc.id);
      setDeletingAcc(null);
      await loadData();
    } catch (err) {
      setDeletingAcc(null);
      setError(err instanceof Error ? err.message : 'Xóa tài khoản thất bại.');
    } finally {
      setSubmitting(false);
    }
  };

  const accMap = new Map(accounts.map((a) => [a.id, a]));
  const totalBalance = accounts.reduce((sum, a) => sum + a.current_balance, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            Tài khoản thanh toán
          </h1>
          <p className="text-sm text-muted-foreground">
            Tổng số dư hiện tại:{' '}
            <span className="font-semibold text-blue-600 dark:text-blue-400">
              {formatVND(totalBalance)}
            </span>
          </p>
        </div>
        <div className="flex gap-2">
          <Button
            variant="outline"
            onClick={() => setTransferModal(true)}
            disabled={accounts.length < 2}
          >
            <ArrowRightLeft className="h-4 w-4" />
            Chuyển tiền nội bộ
          </Button>
          <Button onClick={openCreateAcc}>
            <Plus className="h-4 w-4" />
            Thêm tài khoản
          </Button>
        </div>
      </div>

      {error && <ErrorState message={error} onRetry={loadData} />}

      {loading ? (
        <LoadingState />
      ) : accounts.length === 0 ? (
        <EmptyState title="Chưa có tài khoản thanh toán" />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {accounts.map((acc) => (
            <Card key={acc.id}>
              <CardHeader className="flex flex-row items-start justify-between pb-2">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-500/10 text-blue-600 dark:text-blue-400">
                    <Wallet className="h-4 w-4" />
                  </div>
                  <div>
                    <CardTitle className="text-base">{acc.name}</CardTitle>
                    <Badge variant="secondary" className="mt-1">
                      {ACCOUNT_TYPE_LABELS[acc.type]}
                    </Badge>
                  </div>
                </div>
                <div className="flex gap-1">
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => openEditAcc(acc)}
                  >
                    <Edit2 className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDeletingAcc(acc)}
                  >
                    <Trash2 className="h-4 w-4 text-destructive" />
                  </Button>
                </div>
              </CardHeader>
              <CardContent>
                <div className="text-xl font-bold text-blue-600 dark:text-blue-400">
                  {formatVND(acc.current_balance)}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  Số dư ban đầu: {formatVND(acc.initial_balance)}
                </p>
                {acc.note && (
                  <p className="mt-2 text-xs text-muted-foreground">{acc.note}</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Lịch sử chuyển tiền nội bộ */}
      <Card>
        <CardHeader>
          <CardTitle>Lịch sử chuyển tiền nội bộ</CardTitle>
        </CardHeader>
        <CardContent>
          {transfers.length === 0 ? (
            <EmptyState
              title="Chưa có giao dịch chuyển tiền nội bộ"
              description="Chuyển tiền giữa các tài khoản không được tính vào thu nhập hay chi tiêu."
            />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-2 font-medium">Ngày</th>
                    <th className="pb-2 font-medium">Từ tài khoản</th>
                    <th className="pb-2 font-medium">Đến tài khoản</th>
                    <th className="pb-2 font-medium">Ghi chú</th>
                    <th className="pb-2 text-right font-medium">Số tiền</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {transfers.map((t) => (
                    <tr key={t.id}>
                      <td className="py-2.5 text-muted-foreground">
                        {formatDateVN(t.transfer_date)}
                      </td>
                      <td className="py-2.5 font-medium">
                        {accMap.get(t.from_account_id)?.name || 'N/A'}
                      </td>
                      <td className="py-2.5 font-medium">
                        {accMap.get(t.to_account_id)?.name || 'N/A'}
                      </td>
                      <td className="py-2.5 text-muted-foreground">{t.note}</td>
                      <td className="py-2.5 text-right font-semibold">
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

      {/* Modal Tài khoản */}
      <Dialog
        open={accModal}
        onClose={() => setAccModal(false)}
        title={editingAcc ? 'Cập nhật tài khoản' : 'Thêm tài khoản mới'}
      >
        <form onSubmit={handleSaveAcc} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium">
              Tên tài khoản
            </label>
            <Input
              required
              value={accName}
              onChange={(e) => setAccName(e.target.value)}
              placeholder="VD: Vietcombank, MoMo..."
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Loại tài khoản
              </label>
              <Select
                value={accType}
                onChange={(e) => setAccType(e.target.value as AccountType)}
              >
                {Object.entries(ACCOUNT_TYPE_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Số dư ban đầu (VNĐ)
              </label>
              <Input
                type="number"
                required
                value={accInitial}
                onChange={(e) => setAccInitial(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Ghi chú</label>
            <Input
              value={accNote}
              onChange={(e) => setAccNote(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setAccModal(false)}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang lưu...' : 'Lưu'}
            </Button>
          </div>
        </form>
      </Dialog>

      {/* Modal Chuyển tiền nội bộ */}
      <Dialog
        open={transferModal}
        onClose={() => setTransferModal(false)}
        title="Chuyển tiền nội bộ"
        description="Giao dịch chuyển tiền giữa 2 tài khoản sẽ không tính vào thu/chi."
      >
        <form onSubmit={handleTransfer} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium">
                Từ tài khoản
              </label>
              <Select
                value={fromId}
                onChange={(e) => setFromId(e.target.value)}
              >
                {accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name} ({formatVND(a.current_balance)})
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">
                Đến tài khoản
              </label>
              <Select value={toId} onChange={(e) => setToId(e.target.value)}>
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
              <label className="mb-1 block text-xs font-medium">
                Số tiền (VNĐ)
              </label>
              <Input
                type="number"
                min={1}
                required
                value={transferAmount}
                onChange={(e) => setTransferAmount(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium">Ngày</label>
              <Input
                type="date"
                required
                value={transferDate}
                onChange={(e) => setTransferDate(e.target.value)}
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium">Ghi chú</label>
            <Input
              value={transferNote}
              onChange={(e) => setTransferNote(e.target.value)}
              placeholder="VD: Nạp ví MoMo"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => setTransferModal(false)}
            >
              Hủy
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting ? 'Đang chuyển...' : 'Xác nhận chuyển'}
            </Button>
          </div>
        </form>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deletingAcc)}
        onClose={() => setDeletingAcc(null)}
        onConfirm={handleDeleteAcc}
        loading={submitting}
        title="Xóa tài khoản"
        description={`Bạn có chắc muốn xóa tài khoản "${deletingAcc?.name}"?`}
      />
    </div>
  );
}
