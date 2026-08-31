import { Component, OnDestroy, OnInit, inject, signal } from '@angular/core';
import { Router, ActivatedRoute } from '@angular/router';
import { LiffService } from '../../core/services/liff.service';
import { Icon } from '../../shared/icon/icon';

/**
 * flow: ticket-form เช็คว่ายังไม่ login LINE -> navigate มาหน้านี้ -> กดปุ่ม -> liff.login()
 * redirect ไป LINE OAuth -> กลับมาหน้านี้ -> ngOnInit เช็คซ้ำแล้วเด้งกลับ '/' ให้เอง
 */
@Component({
  selector: 'app-line-login-gate',
  standalone: true,
  imports: [Icon],
  templateUrl: './line-login-gate.html',
  styleUrl: './line-login-gate.css',
})
export class LineLoginGateComponent implements OnInit, OnDestroy {
  private readonly liffService = inject(LiffService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  isChecking = signal(true);
  loginError = signal<string | null>(null);
  private loginRedirectTimer: ReturnType<typeof setTimeout> | null = null;

  ngOnDestroy(): void {
    if (this.loginRedirectTimer) clearTimeout(this.loginRedirectTimer);
  }

  async ngOnInit(): Promise<void> {
    const params = this.route.snapshot.queryParamMap;
    const oauthError = params.get('error');
    const oauthErrorDescription = params.get('error_description');
    if (oauthError) {
      this.loginError.set(
        oauthErrorDescription || `เข้าสู่ระบบด้วย LINE ไม่สำเร็จ (${oauthError})`,
      );
      this.isChecking.set(false);
      return;
    }

    try {
      await this.liffService.init({ forceLogin: false });

      if (this.liffService.isUnavailable()) {
        this.loginError.set('ไม่สามารถเชื่อมต่อระบบ LINE ได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง');
        this.isChecking.set(false);
        return;
      }

      if (this.liffService.isLoggedIn()) {
        const navigated = await this.router.navigate(['/']);
        if (!navigated) {
          this.loginError.set('เข้าสู่ระบบ LINE สำเร็จ แต่ไม่สามารถเปิดหน้าระบบได้ กรุณาลองใหม่อีกครั้ง');
          this.isChecking.set(false);
        }
        return;
      }

      this.isChecking.set(false);
    } catch (err) {
      console.error('[line-login-gate] liffService.init() ล้มเหลว:', err);
      this.loginError.set('เกิดข้อผิดพลาดระหว่างตรวจสอบสิทธิ์เข้าใช้งาน กรุณาลองใหม่อีกครั้ง');
      this.isChecking.set(false);
    }
  }

  loginWithLine(): void {
    this.loginError.set(null);
    this.isChecking.set(true);
    try {
      this.liffService.login();
      this.loginRedirectTimer = setTimeout(() => {
        this.loginError.set('LINE ไม่ได้เปิดหน้าล็อกอิน กรุณาปิดหน้านี้แล้วเปิดลิงก์ผ่าน LINE อีกครั้ง');
        this.isChecking.set(false);
      }, 12_000);
    } catch (err) {
      console.error('[line-login-gate] loginWithLine() ล้มเหลว:', err);
      this.loginError.set('ไม่สามารถเปิดหน้าเข้าสู่ระบบ LINE ได้ กรุณาลองใหม่อีกครั้ง');
      this.isChecking.set(false);
    }
  }
}
