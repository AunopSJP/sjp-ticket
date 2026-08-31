export interface PublicAppConfig {
  appName: string;
  apiUrl: string;
  filesUrl: string;
  lineLiffId: string;
}

declare global {
  interface Window {
    __IT_TICKET_PUBLIC_CONFIG__?: Partial<PublicAppConfig>;
  }
}

const config = window.__IT_TICKET_PUBLIC_CONFIG__ ?? {};

export const publicConfig: Readonly<PublicAppConfig> = Object.freeze({
  // Generic fallbacks keep unit tests and a plain Angular dev build usable.
  // Environment-specific identity such as the LIFF ID intentionally has no fallback.
  appName: config.appName?.trim() || 'IT Ticket System',
  apiUrl: config.apiUrl?.trim() || '/api',
  filesUrl: config.filesUrl?.trim() || '',
  lineLiffId: config.lineLiffId?.trim() || '',
});
