import { useEffect, useRef, useState } from 'react';
import { Bot, CheckCircle2, Send, Sparkles, User } from 'lucide-react';
import type {
  Account,
  AiChatMessage,
  Category,
  ParsedTransactionDraft,
  TransactionType,
} from '@shared/types';
import { api } from '@/services/api';
import { formatDateVN, formatVND } from '@/utils/format';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';

const QUICK_PROMPTS = [
  'Cafe 10k ngân hàng',
  'Ăn sáng 25 nghìn tiền mặt',
  'Đổ xăng 70k tiền mặt',
  'Nhận lương 15 triệu ngân hàng',
  'Tháng này tôi tiêu bao nhiêu tiền?',
  'Tôi tiêu nhiều nhất vào danh mục nào?',
];

export function ChatbotPage() {
  const [messages, setMessages] = useState<AiChatMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content:
        'Xin chào! Tôi là trợ lý tài chính AI. Bạn có thể nhập nhanh giao dịch tự nhiên (VD: "Cafe 10k ngân hàng") để tôi tự động lưu, hoặc hỏi tôi về số liệu thu chi của bạn.',
      created_at: new Date().toISOString(),
    },
  ]);
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [pendingDraft, setPendingDraft] = useState<{
    messageId: string;
    draft: ParsedTransactionDraft;
  } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    Promise.all([api.getCategories(), api.getAccounts()])
      .then(([cats, accs]) => {
        setCategories(cats);
        setAccounts(accs);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, sending]);

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || sending) return;

    const userMsg: AiChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: trimmed,
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg]);
    setInput('');
    setSending(true);

    try {
      const history = messages.slice(-6).map((m) => ({
        role: m.role,
        content: m.content,
      }));
      const res = await api.aiChat({
        message: trimmed,
        request_id: crypto.randomUUID(),
        history,
      });

      const assistantMsg: AiChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: res.reply,
        created_at: new Date().toISOString(),
        action: res.action,
        transaction: res.transaction,
        draft: res.draft,
      };
      setMessages((prev) => [...prev, assistantMsg]);

      if (res.action === 'needs_confirmation' && res.draft) {
        setPendingDraft({ messageId: assistantMsg.id, draft: res.draft });
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content:
            err instanceof Error
              ? `Không thể xử lý yêu cầu: ${err.message}`
              : 'Đã xảy ra lỗi kết nối AI. Giao dịch chưa được lưu.',
          created_at: new Date().toISOString(),
          action: 'error',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDraft) return;
    const d = pendingDraft.draft;
    if (!d.amount || d.amount <= 0 || !d.category_id || !d.account_id) return;

    setSending(true);
    try {
      const saved = await api.aiConfirm({
        type: d.type,
        description: d.description,
        amount: d.amount,
        category_id: d.category_id,
        account_id: d.account_id,
        transaction_date: d.transaction_date,
        transaction_time: d.transaction_time,
        note: d.note,
        source: 'chatbot',
        idempotency_key: crypto.randomUUID(),
      });
      setPendingDraft(null);
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: `Đã xác nhận và lưu giao dịch "${saved.description}" (${formatVND(saved.amount)}) thành công!`,
          created_at: new Date().toISOString(),
          action: 'saved_transaction',
          transaction: saved,
        },
      ]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: 'assistant',
          content:
            err instanceof Error
              ? `Lưu giao dịch thất bại: ${err.message}`
              : 'Lưu giao dịch thất bại.',
          created_at: new Date().toISOString(),
          action: 'error',
        },
      ]);
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="mx-auto flex h-[calc(100vh-8rem)] max-w-4xl flex-col gap-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold tracking-tight">
            <Sparkles className="h-6 w-6 text-primary" />
            AI Chatbot Tài Chính
          </h1>
          <p className="text-sm text-muted-foreground">
            Nhập giao dịch bằng tiếng Việt tự nhiên (tự động lưu) hoặc hỏi thống kê
          </p>
        </div>
      </div>

      {/* Gợi ý nhanh */}
      <div className="flex flex-wrap gap-2">
        {QUICK_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending}
            onClick={() => void sendMessage(prompt)}
            className="rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground transition-colors hover:border-primary hover:text-foreground"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Khung chat */}
      <Card className="flex min-h-0 flex-1 flex-col">
        <CardContent className="flex-1 space-y-4 overflow-y-auto p-4">
          {messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-3 ${
                msg.role === 'user' ? 'justify-end' : 'justify-start'
              }`}
            >
              {msg.role === 'assistant' && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Bot className="h-4 w-4" />
                </div>
              )}

              <div
                className={`max-w-[82%] space-y-2 rounded-2xl px-4 py-2.5 text-sm ${
                  msg.role === 'user'
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted text-foreground'
                }`}
              >
                <p className="whitespace-pre-wrap leading-relaxed">{msg.content}</p>

                {msg.action === 'saved_transaction' && msg.transaction && (
                  <div className="rounded-xl border bg-card p-3 text-card-foreground shadow-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400">
                        <CheckCircle2 className="h-4 w-4" />
                        Đã tự động lưu
                      </span>
                      <Badge
                        variant={
                          msg.transaction.type === 'income'
                            ? 'success'
                            : 'danger'
                        }
                      >
                        {msg.transaction.type === 'income'
                          ? 'Thu nhập'
                          : 'Chi tiêu'}
                      </Badge>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1 text-xs">
                      <span className="text-muted-foreground">Mô tả:</span>
                      <span className="font-medium">
                        {msg.transaction.description}
                      </span>
                      <span className="text-muted-foreground">Số tiền:</span>
                      <span className="font-semibold">
                        {formatVND(msg.transaction.amount)}
                      </span>
                      <span className="text-muted-foreground">Ngày:</span>
                      <span>
                        {formatDateVN(msg.transaction.transaction_date)}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {msg.role === 'user' && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}

          {sending && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Bot className="h-4 w-4 animate-pulse text-primary" />
              <span>AI đang phân tích...</span>
            </div>
          )}
          <div ref={endRef} />
        </CardContent>

        {/* Form bổ sung khi AI cần xác nhận */}
        {pendingDraft && (
          <div className="border-t bg-muted/40 p-4">
            <CardHeader className="p-0 pb-3">
              <CardTitle className="text-sm">
                Bổ sung & xác nhận thông tin giao dịch
              </CardTitle>
            </CardHeader>
            <form
              onSubmit={handleConfirmDraft}
              className="grid gap-2 sm:grid-cols-5"
            >
              <Select
                value={pendingDraft.draft.type}
                onChange={(e) =>
                  setPendingDraft({
                    ...pendingDraft,
                    draft: {
                      ...pendingDraft.draft,
                      type: e.target.value as TransactionType,
                    },
                  })
                }
              >
                <option value="expense">Chi tiêu</option>
                <option value="income">Thu nhập</option>
              </Select>
              <Input
                value={pendingDraft.draft.description}
                onChange={(e) =>
                  setPendingDraft({
                    ...pendingDraft,
                    draft: {
                      ...pendingDraft.draft,
                      description: e.target.value,
                    },
                  })
                }
                placeholder="Tên giao dịch"
                required
              />
              <Input
                type="number"
                min={1}
                value={pendingDraft.draft.amount ?? ''}
                onChange={(e) =>
                  setPendingDraft({
                    ...pendingDraft,
                    draft: {
                      ...pendingDraft.draft,
                      amount: Number(e.target.value),
                    },
                  })
                }
                placeholder="Số tiền (VNĐ)"
                required
              />
              <Select
                value={pendingDraft.draft.category_id ?? ''}
                onChange={(e) =>
                  setPendingDraft({
                    ...pendingDraft,
                    draft: {
                      ...pendingDraft.draft,
                      category_id: e.target.value,
                    },
                  })
                }
                required
              >
                <option value="">Chọn danh mục</option>
                {categories
                  .filter((c) => c.type === pendingDraft.draft.type)
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
              </Select>
              <div className="flex gap-2">
                <Select
                  value={pendingDraft.draft.account_id ?? ''}
                  onChange={(e) =>
                    setPendingDraft({
                      ...pendingDraft,
                      draft: {
                        ...pendingDraft.draft,
                        account_id: e.target.value,
                      },
                    })
                  }
                  required
                >
                  <option value="">Tài khoản</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </Select>
                <Button type="submit" size="sm" disabled={sending}>
                  Lưu
                </Button>
              </div>
            </form>
          </div>
        )}

        {/* Thanh nhập tin nhắn */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendMessage(input);
          }}
          className="flex items-center gap-2 border-t p-3"
        >
          <Input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Nhập giao dịch (VD: Ăn tối 120k MoMo) hoặc hỏi số liệu..."
            disabled={sending}
          />
          <Button type="submit" disabled={sending || !input.trim()}>
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Gửi</span>
          </Button>
        </form>
      </Card>
    </div>
  );
}
