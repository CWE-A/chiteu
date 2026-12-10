export interface Env {
  APP_TIMEZONE: string;
  DEFAULT_USER_ID: string;
  DEFAULT_USER_NAME: string;
  DEFAULT_USER_EMAIL: string;

  APP_PASSCODE: string;
  JWT_SECRET: string;

  GOOGLE_SPREADSHEET_ID: string;
  GOOGLE_SERVICE_ACCOUNT_EMAIL: string;
  GOOGLE_PRIVATE_KEY: string;

  GEMINI_API_KEY: string;
  GEMINI_MODEL?: string;
  CORS_ORIGIN?: string;
}

export class AppError extends Error {
  code: string;
  status: number;
  details?: unknown;

  constructor(
    message: string,
    code = 'INTERNAL_ERROR',
    status = 500,
    details?: unknown
  ) {
    super(message);
    this.code = code;
    this.status = status;
    this.details = details;
  }
}
