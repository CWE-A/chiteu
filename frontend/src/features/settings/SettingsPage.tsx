import { useEffect, useState } from 'react';
import { CheckCircle2, Database, Download, Moon, Sun } from 'lucide-react';
import type { AppSettings } from '@shared/types';
import { api } from '@/services/api';
import { useTheme } from '@/app/ThemeContext';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { ErrorState, LoadingState } from '@/components/common/StateViews';

export function SettingsPage() {
  const { theme, setTheme } = useTheme();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getSettings()
      .then(setSettings)
      .catch((err) =>
        setError(err instanceof Error ? err.message : 'Không thể tải cài đặt.')
      )
      .finally(() => setLoading(false));
  }, []);

  const handleToggleAutoSave = async () => {
    if (!settings) return;
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const updated = await api.updateSettings({
        auto_save_chatbot: !settings.auto_save_chatbot,
      });
      setSettings(updated);
      setStatusMsg('Đã cập nhật cấu hình AI Chatbot.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Cập nhật thất bại.');
    } finally {
      setSaving(false);
    }
  };

  const handleInitSheets = async () => {
    setSaving(true);
    setError(null);
    setStatusMsg(null);
    try {
      const res = await api.initSheets();
      setStatusMsg(res.message);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Khởi tạo Google Sheets thất bại.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleBackup = async () => {
    setSaving(true);
    setError(null);
    try {
      const data = await api.exportBackup();
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `backup-chi-tieu-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg('Đã tải xuống bản sao lưu JSON.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sao lưu thất bại.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingState />;

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Cài đặt hệ thống</h1>
        <p className="text-sm text-muted-foreground">
          Quản lý giao diện, chế độ AI Chatbot và đồng bộ Google Sheets
        </p>
      </div>

      {error && <ErrorState message={error} />}
      {statusMsg && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-700 dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4" />
          <span>{statusMsg}</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Giao diện</CardTitle>
          <CardDescription>
            Chuyển đổi giữa chế độ sáng (Light Mode) và tối (Dark Mode)
          </CardDescription>
        </CardHeader>
        <CardContent className="flex gap-3">
          <Button
            variant={theme === 'light' ? 'default' : 'outline'}
            onClick={() => setTheme('light')}
          >
            <Sun className="h-4 w-4" />
            Light Mode
          </Button>
          <Button
            variant={theme === 'dark' ? 'default' : 'outline'}
            onClick={() => setTheme('dark')}
          >
            <Moon className="h-4 w-4" />
            Dark Mode
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>AI Chatbot Auto Save</CardTitle>
          <CardDescription>
            Tự động lưu giao dịch vào Google Sheets khi AI phân tích đủ thông
            tin và có độ tin cậy cao
          </CardDescription>
        </CardHeader>
        <CardContent className="flex items-center justify-between">
          <span className="text-sm font-medium">
            Trạng thái:{' '}
            {settings?.auto_save_chatbot ? 'Đang bật (Auto Save)' : 'Đang tắt'}
          </span>
          <Button
            variant="outline"
            onClick={handleToggleAutoSave}
            disabled={saving}
          >
            {settings?.auto_save_chatbot ? 'Tắt Auto Save' : 'Bật Auto Save'}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Google Sheets & Sao lưu dữ liệu</CardTitle>
          <CardDescription>
            Khởi tạo cấu trúc 7 sheet mặc định hoặc tải bản sao lưu toàn bộ dữ
            liệu
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button onClick={handleInitSheets} disabled={saving}>
            <Database className="h-4 w-4" />
            Khởi tạo / Kiểm tra Google Sheets
          </Button>
          <Button variant="outline" onClick={handleBackup} disabled={saving}>
            <Download className="h-4 w-4" />
            Tải Backup JSON
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
