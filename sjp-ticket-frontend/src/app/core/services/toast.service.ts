import { Injectable, signal } from '@angular/core';

export interface ToastMessage {
  message: string;
  type: 'success' | 'error' | 'info';
}

const AUTO_DISMISS_MS = 4000;

/** toast ใช้ร่วมกันทั้งเว็บ (เดิม logic ฝังอยู่ใน ticket-form อย่างเดียว) */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly toast = signal<ToastMessage | null>(null);
  private timeoutId?: ReturnType<typeof setTimeout>;

  success(message: string): void {
    this.show(message, 'success');
  }

  error(message: string): void {
    this.show(message, 'error');
  }

  info(message: string): void {
    this.show(message, 'info');
  }

  dismiss(): void {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
      this.timeoutId = undefined;
    }
    this.toast.set(null);
  }

  private show(message: string, type: ToastMessage['type']): void {
    if (this.timeoutId) {
      clearTimeout(this.timeoutId);
    }
    this.toast.set({ message, type });
    this.timeoutId = setTimeout(() => {
      this.toast.set(null);
      this.timeoutId = undefined;
    }, AUTO_DISMISS_MS);
  }
}
