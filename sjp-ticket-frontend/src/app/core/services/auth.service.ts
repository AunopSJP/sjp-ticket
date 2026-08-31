import { Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AdminUser, AuthResponse } from '../models/user.model';

const TOKEN_KEY = 'it-ticket-token';
const USER_KEY = 'it-ticket-user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  /** null = ยังไม่ login (โหมดพนักงานทั่วไป) - มีค่า = login เป็นแอดมินอยู่ */
  readonly currentUser = signal<AdminUser | null>(this.readStoredUser());

  constructor(
    private readonly http: HttpClient,
    private readonly router: Router,
  ) {}

  get isLoggedIn(): boolean {
    return this.currentUser() !== null;
  }

  get token(): string | null {
    try {
      return localStorage.getItem(TOKEN_KEY);
    } catch {
      return null;
    }
  }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http
      .post<AuthResponse>(`${environment.apiUrl}/auth/login`, { email, password })
      .pipe(tap((res) => this.persistSession(res)));
  }

  logout(): void {
    try {
      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);
    } catch {
      // ไม่ต้องทำอะไรต่อถ้า localStorage ใช้ไม่ได้ อย่างน้อย signal ก็ถูกเคลียร์ด้านล่างแล้ว
    }
    this.currentUser.set(null);
    this.router.navigate(['/admin/login']);
  }

  private persistSession(res: AuthResponse): void {
    try {
      localStorage.setItem(TOKEN_KEY, res.access_token);
      localStorage.setItem(USER_KEY, JSON.stringify(res.user));
    } catch {
      // ยังทำงานต่อได้ในรอบนี้แม้ persist ไม่สำเร็จ แค่จะไม่จำ session ข้าม reload
    }
    this.currentUser.set(res.user);
  }

  private readStoredUser(): AdminUser | null {
    try {
      const raw = localStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as AdminUser) : null;
    } catch {
      return null;
    }
  }
}
