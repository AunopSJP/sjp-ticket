import { CommonModule } from '@angular/common';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { forkJoin } from 'rxjs';
import {
  DashboardAnalytics,
  DashboardService,
  TrendPoint,
} from '../../core/services/dashboard.service';
import { ToastService } from '../../core/services/toast.service';
import { Icon } from '../../shared/icon/icon';

type RangeDays = 7 | 30 | 90;

@Component({
  selector: 'app-admin-analytics',
  standalone: true,
  imports: [CommonModule, Icon],
  templateUrl: './admin-analytics.html',
  styleUrl: './admin-analytics.css',
})
export class AdminAnalyticsComponent implements OnInit {
  private readonly dashboard = inject(DashboardService);
  private readonly toast = inject(ToastService);

  readonly rangeDays = signal<RangeDays>(30);
  readonly isLoading = signal(false);
  readonly analytics = signal<DashboardAnalytics | null>(null);
  readonly trend = signal<TrendPoint[]>([]);

  readonly totalTickets = computed(() => this.trend().reduce((sum, point) => sum + point.count, 0));
  readonly peakCount = computed(() => Math.max(1, ...this.trend().map((point) => point.count)));
  readonly peakDay = computed(() => {
    const rows = this.trend();
    return rows.length ? rows.reduce((peak, row) => (row.count > peak.count ? row : peak)) : null;
  });

  ngOnInit(): void {
    this.load();
  }

  selectRange(days: RangeDays): void {
    if (days === this.rangeDays()) return;
    this.rangeDays.set(days);
    this.load();
  }

  formatDuration(minutes: number | null): string {
    if (minutes == null) return 'ยังไม่มีข้อมูล';
    if (minutes < 60) return `${minutes} นาที`;
    const hours = Math.floor(minutes / 60);
    const remainder = minutes % 60;
    return remainder ? `${hours} ชม. ${remainder} นาที` : `${hours} ชม.`;
  }

  barHeight(count: number): number {
    return count === 0 ? 4 : Math.max(12, Math.round((count / this.peakCount()) * 100));
  }

  exportCsv(): void {
    const metric = this.analytics();
    const rows = [
      ['date', 'ticket_count'],
      ...this.trend().map((point) => [point.date, String(point.count)]),
      [],
      ['metric', 'value'],
      ['avg_response_minutes', String(metric?.avg_response_minutes ?? '')],
      ['avg_resolution_minutes', String(metric?.avg_resolution_minutes ?? '')],
      ['response_sample_size', String(metric?.response_sample_size ?? 0)],
      ['resolution_sample_size', String(metric?.resolution_sample_size ?? 0)],
    ];
    const csv = rows.map((row) => row.join(',')).join('\r\n');
    const url = URL.createObjectURL(new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `it-ticket-analytics-${this.rangeDays()}d.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private load(): void {
    const to = new Date();
    const from = new Date(to);
    from.setDate(to.getDate() - this.rangeDays() + 1);
    const fromIso = this.dateParam(from, false);
    const toIso = this.dateParam(to, true);

    this.isLoading.set(true);
    forkJoin({
      analytics: this.dashboard.analytics(fromIso, toIso),
      trend: this.dashboard.trend(fromIso, toIso),
    }).subscribe({
      next: ({ analytics, trend }) => {
        this.analytics.set(analytics);
        this.trend.set(this.fillMissingDates(trend, from, to));
        this.isLoading.set(false);
      },
      error: () => {
        this.isLoading.set(false);
        this.toast.error('โหลดข้อมูลวิเคราะห์ไม่สำเร็จ กรุณาลองใหม่');
      },
    });
  }

  private dateParam(date: Date, endOfDay: boolean): string {
    const value = new Date(date);
    value.setHours(endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0, endOfDay ? 999 : 0);
    return value.toISOString();
  }

  private fillMissingDates(rows: TrendPoint[], from: Date, to: Date): TrendPoint[] {
    const byDate = new Map(rows.map((row) => [row.date, row.count]));
    const result: TrendPoint[] = [];
    const cursor = new Date(from);
    cursor.setHours(12, 0, 0, 0);
    const last = new Date(to);
    last.setHours(12, 0, 0, 0);
    while (cursor <= last) {
      const date = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}-${String(cursor.getDate()).padStart(2, '0')}`;
      result.push({ date, count: byDate.get(date) ?? 0 });
      cursor.setDate(cursor.getDate() + 1);
    }
    return result;
  }
}
