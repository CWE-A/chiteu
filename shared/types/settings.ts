export interface AppSettings {
  theme: 'light' | 'dark' | 'system';
  auto_save_chatbot: boolean;
  default_account_id: string;
  currency: 'VND';
  timezone: 'Asia/Ho_Chi_Minh';
  spreadsheet_initialized: boolean;
}

export interface AuthUser {
  id: string;
  name: string;
  email: string;
}
