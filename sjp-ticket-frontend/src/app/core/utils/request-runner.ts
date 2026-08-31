import { HttpErrorResponse } from '@angular/common/http';
import { WritableSignal } from '@angular/core';
import { Observable } from 'rxjs';
import { ToastService } from '../services/toast.service';

/**
 * รวม pattern ที่ซ้ำแทบทุก component: loading.set(true) -> subscribe -> loading.set(false)
 * -> toast success/error
 *
 * ตัวอย่าง:
 *   runRequest(this.toast, this.isAssigning, this.ticketService.assign(this.ticket_id), {
 *     onSuccess: (ticket) => this.ticket.set(ticket),
 *     successMessage: 'รับเคสนี้ไปดูแลเรียบร้อยแล้ว',
 *     errorMessage: 'รับเคสไม่สำเร็จ',
 *   });
 */
export interface RequestRunnerOptions<T> {
  /** เรียกหลัง request สำเร็จ ก่อนโชว์ toast (ใช้ set signal ผลลัพธ์ / เคลียร์ฟอร์ม ฯลฯ) */
  onSuccess?: (value: T) => void;
  /** ข้อความ toast ตอนสำเร็จ - ไม่ระบุ = ไม่โชว์ toast สำเร็จ (เช่นตอน silent-load ข้อมูล) */
  successMessage?: string | ((value: T) => string);
  /** ข้อความ toast ตอน error (fallback ถ้า backend ไม่ได้ส่ง message มา) - ไม่ระบุ = ไม่โชว์ toast error */
  errorMessage?: string | ((err: HttpErrorResponse) => string);
  /** เรียกหลัง request error เพิ่มเติม (เช่น set loadError flag) */
  onError?: (err: HttpErrorResponse) => void;
}

/** ดึงข้อความ error จาก backend (NestJS ปกติส่งมาเป็น { message: string }) ถ้ามี */
export function backendMessage(err: HttpErrorResponse): string | undefined {
  const body = err?.error as { message?: string | string[]; reference_id?: string } | undefined;
  if (!body?.message) return undefined;
  const message = Array.isArray(body.message) ? body.message.join(', ') : body.message;
  return body.reference_id ? `${message} (รหัสอ้างอิง: ${body.reference_id})` : message;
}

/**
 * รองรับทั้ง WritableSignal<boolean> และ setter function (กรณี state ไม่ใช่ boolean ตรงๆ
 * เช่น processingId: admin_id | null) - เช็คจาก "มีเมธอด .set ไหม" แทน typeof
 * เพราะ WritableSignal เองก็เป็น function ในเชิง runtime ด้วย
 */
export type LoadingHandle = WritableSignal<boolean> | ((isLoading: boolean) => void);

function isWritableSignal(handle: LoadingHandle): handle is WritableSignal<boolean> {
  return typeof (handle as WritableSignal<boolean>).set === 'function';
}

function setLoading(handle: LoadingHandle, value: boolean): void {
  if (isWritableSignal(handle)) {
    handle.set(value);
  } else {
    handle(value);
  }
}

export function runRequest<T>(
  toast: ToastService,
  loading: LoadingHandle,
  source$: Observable<T>,
  options: RequestRunnerOptions<T> = {},
): void {
  setLoading(loading, true);
  source$.subscribe({
    next: (value) => {
      setLoading(loading, false);
      options.onSuccess?.(value);
      if (options.successMessage) {
        const msg =
          typeof options.successMessage === 'function'
            ? options.successMessage(value)
            : options.successMessage;
        toast.success(msg);
      }
    },
    error: (err: HttpErrorResponse) => {
      setLoading(loading, false);
      options.onError?.(err);
      if (options.errorMessage) {
        const fallback =
          typeof options.errorMessage === 'function' ? options.errorMessage(err) : options.errorMessage;
        toast.error(backendMessage(err) || fallback);
      }
    },
  });
}
