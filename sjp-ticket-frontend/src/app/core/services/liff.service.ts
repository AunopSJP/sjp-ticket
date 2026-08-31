import { Injectable, signal } from '@angular/core';
import { z } from 'zod';
import { environment } from '../../../environments/environment';

const TOKEN_EXPIRY_SKEW_SECONDS = 30;
const idTokenClaimsSchema = z.object({
  exp: z.number().int(),
  sub: z.string().min(1),
  name: z.string().min(1).optional(),
  picture: z.string().url().optional(),
});

/** LIFF SDK โหลดผ่าน <script> ใน index.html จึงมีตัวแปร global ชื่อ `liff` - ประกาศ type หลวมๆ พอใช้ */
declare const liff: {
  init(config: { liffId: string }): Promise<void>;
  isInClient(): boolean;
  isLoggedIn(): boolean;
  login(config?: { redirectUri?: string }): void;
  logout(): void;
  getProfile(): Promise<{ userId: string; displayName: string; pictureUrl?: string }>;
  getDecodedIDToken(): { sub: string; name?: string; picture?: string; exp: number } | null;
  /** ID token (JWT) ของ session LINE ปัจจุบัน - ส่งให้ backend verify เอง แทนเชื่อ userId ที่ client อ้าง */
  getIDToken(): string | null;
};

export interface LiffProfile {
  userId: string;
  displayName: string;
  pictureUrl?: string;
}

export const LIFF_OPERATION_TIMEOUT_MS = 12_000;

export class LiffTimeoutError extends Error {
  constructor(operation: string) {
    super(`LINE ${operation} timed out after ${LIFF_OPERATION_TIMEOUT_MS}ms`);
    this.name = 'LiffTimeoutError';
  }
}

/**
 * ครอบ LIFF SDK ไว้ที่เดียว ใช้เฉพาะฝั่งผู้แจ้ง (แอดมิน login ด้วยอีเมล/รหัสผ่าน ไม่เกี่ยวกับ LIFF)
 * - หน้าฟอร์มแจ้งปัญหา: บังคับ login ทันที (forceLogin: true)
 * - line-login-gate: ไม่บังคับ รอผู้ใช้กดปุ่มเอง
 */
@Injectable({ providedIn: 'root' })
export class LiffService {
  readonly isReady = signal(false);
  readonly isLoggedIn = signal(false);
  readonly profile = signal<LiffProfile | null>(null);
  /** true เมื่อโหลด SDK ไม่สำเร็จ หรือยังไม่ได้ตั้งค่า LIFF ID - ฟอร์มยังใช้งานได้ปกติ แค่ไม่ auto-fill */
  readonly isUnavailable = signal(false);
  private hasRedirectedExpiredSession = false;

  async init(options: { forceLogin?: boolean } = {}): Promise<void> {
    const forceLogin = options.forceLogin ?? true;

    // LIFF SDK ควร init เพียงครั้งเดียวต่อ page lifecycle หลังหน้า login gate ตรวจ session ผ่านแล้ว
    // Angular navigate ไปหน้าฟอร์มโดยไม่ reload จึงต้องใช้ผลเดิม ไม่เรียก SDK ซ้ำจนสถานะแกว่งเป็น logged-out
    if (this.isReady()) {
      if (forceLogin && !this.isLoggedIn()) {
        liff.login({ redirectUri: this.loginRedirectUri });
      }
      return;
    }

    this.isUnavailable.set(false);

    if (!environment.liffId) {
      console.warn('[liff] ยังไม่ได้ตั้งค่า LIFF ID ใน environment.ts - ข้าม auto-fill จาก LINE');
      this.isUnavailable.set(true);
      return;
    }
    if (typeof liff === 'undefined') {
      console.warn('[liff] โหลด LIFF SDK ไม่สำเร็จ (ตรวจสอบ <script> ใน index.html) - ข้าม auto-fill จาก LINE');
      this.isUnavailable.set(true);
      return;
    }

    try {
      await this.withTimeout(liff.init({ liffId: environment.liffId }), 'initialization');
      this.isReady.set(true);

      if (!liff.isLoggedIn()) {
        if (forceLogin) {
          liff.login({ redirectUri: this.loginRedirectUri });
          return; // หน้าเว็บกำลังจะ redirect ออกไป - โค้ดหลังจากนี้จะไม่ทำงานต่อในรอบนี้
        }
        this.isLoggedIn.set(false);
        return;
      }

      this.isLoggedIn.set(true);
      // ID token พร้อมทันทีหลัง init และไม่ต้องรอ network request ของ profile API
      const tokenProfile = this.profileFromDecodedIdToken(liff.getDecodedIDToken());
      if (tokenProfile) this.profile.set(tokenProfile);
      try {
        if (tokenProfile) return;
        const p = await this.withTimeout(liff.getProfile(), 'profile retrieval');
        this.profile.set({ userId: p.userId, displayName: p.displayName, pictureUrl: p.pictureUrl });
      } catch (profileError) {
        // LINE WebView บางรุ่นเรียก profile endpoint ช้าหรือไม่สำเร็จ แต่ ID token
        // ยังมีข้อมูลที่ LINE ลงลายเซ็นไว้ จึงใช้เป็น fallback เพื่อไม่ให้ผู้ใช้ต้องกรอกชื่อเอง
        const tokenProfile = this.profileFromIdToken(liff.getIDToken());
        if (tokenProfile) {
          this.profile.set(tokenProfile);
        } else {
          console.warn('[liff] โหลด LINE profile และ ID token ไม่สำเร็จ:', profileError);
          this.profile.set(null);
        }
      }
    } catch (err) {
      console.error('[liff] liff.init() ล้มเหลว:', err);
      this.isUnavailable.set(true);
    }
  }

  private profileFromDecodedIdToken(claims: { sub: string; name?: string; picture?: string; exp: number } | null): LiffProfile | null {
    if (!claims || !claims.name || claims.exp <= Math.floor(Date.now() / 1000) + TOKEN_EXPIRY_SKEW_SECONDS) return null;
    return { userId: claims.sub, displayName: claims.name, pictureUrl: claims.picture };
  }

  private profileFromIdToken(token: string | null): LiffProfile | null {
    if (!token || this.isExpiredToken(token)) return null;

    const parts = token.split('.');
    if (parts.length !== 3) return null;

    try {
      const payload = parts[1].replace(/-/g, '+').replace(/_/g, '/');
      const claims = idTokenClaimsSchema.safeParse(JSON.parse(window.atob(payload)));
      if (!claims.success || !claims.data.name) return null;
      return {
        userId: claims.data.sub,
        displayName: claims.data.name,
        pictureUrl: claims.data.picture,
      };
    } catch {
      return null;
    }
  }

  private async withTimeout<T>(operation: Promise<T>, operationName: string): Promise<T> {
    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<never>((_, reject) => {
      timeoutId = setTimeout(
        () => reject(new LiffTimeoutError(operationName)),
        LIFF_OPERATION_TIMEOUT_MS,
      );
    });

    try {
      return await Promise.race([operation, timeout]);
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
    }
  }

  login(): void {
    if (typeof liff === 'undefined') return;
    // ห้ามใช้ window.location.href ตรงนี้ เพราะปุ่มอยู่ที่ /line-login
    // ไม่เช่นนั้น LINE จะพากลับมาหน้า gate หลังยืนยันสำเร็จและดูเหมือน login loop
    liff.login({ redirectUri: this.loginRedirectUri });
  }

  /** ออกจากระบบ LINE (เช่น ใช้เครื่องสาธารณะ/แชร์กันหลายคน แล้วอยากสลับเป็นอีกคน login ใหม่) */
  logout(): void {
    if (typeof liff === 'undefined') return;
    liff.logout();
    this.isLoggedIn.set(false);
    this.profile.set(null);
  }

  get isInClient(): boolean {
    return typeof liff !== 'undefined' && this.isReady() && liff.isInClient();
  }

  /** ID token ของ session ปัจจุบัน (null ถ้ายังไม่ login) - แนบไปกับทุก request ที่ต้องยืนยันตัวตนผู้แจ้ง
   *  แทนการส่ง admin_id ดิบ เพราะ backend verify ค่านี้กับ LINE server ก่อนเชื่อเสมอ */
  get idToken(): string | null {
    if (typeof liff === 'undefined' || !this.isLoggedIn()) return null;
    const token = liff.getIDToken();
    if (!token || this.isExpiredToken(token)) {
      this.expireSession();
      return null;
    }
    return token;
  }

  private isExpiredToken(token: string): boolean {
    const parts = token.split('.');
    if (parts.length !== 3) return true;

    try {
      const payload = window.atob(parts[1].replace(/-/g, '+').replace(/_/g, '/'));
      const claims = idTokenClaimsSchema.safeParse(JSON.parse(payload));
      return !claims.success || claims.data.exp <= Math.floor(Date.now() / 1000) + TOKEN_EXPIRY_SKEW_SECONDS;
    } catch {
      return true;
    }
  }

  private expireSession(): void {
    this.isLoggedIn.set(false);
    this.profile.set(null);
    if (typeof liff !== 'undefined') liff.logout();
    if (
      !this.hasRedirectedExpiredSession &&
      typeof window !== 'undefined' &&
      !window.location.pathname.startsWith('/line-login')
    ) {
      this.hasRedirectedExpiredSession = true;
      window.location.assign('/line-login');
    }
  }

  private get loginRedirectUri(): string {
    return `${window.location.origin}/`;
  }
}
