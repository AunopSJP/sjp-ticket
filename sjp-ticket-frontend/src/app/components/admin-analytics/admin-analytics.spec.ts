import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';

import { DashboardService } from '../../core/services/dashboard.service';
import { ToastService } from '../../core/services/toast.service';
import { AdminAnalyticsComponent } from './admin-analytics';

describe('AdminAnalyticsComponent', () => {
  let component: AdminAnalyticsComponent;
  let fixture: ComponentFixture<AdminAnalyticsComponent>;
  let dashboard: {
    analytics: ReturnType<typeof vi.fn>;
    trend: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    dashboard = {
      analytics: vi.fn().mockReturnValue(
        of({
          avg_response_minutes: 75,
          avg_resolution_minutes: 180,
          response_sample_size: 2,
          resolution_sample_size: 1,
        }),
      ),
      trend: vi.fn().mockReturnValue(of([{ date: '2026-08-04', count: 3 }])),
    };

    await TestBed.configureTestingModule({
      imports: [AdminAnalyticsComponent],
      providers: [
        { provide: DashboardService, useValue: dashboard },
        { provide: ToastService, useValue: { error: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminAnalyticsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('loads a 30-day analytics window on startup', () => {
    expect(component.rangeDays()).toBe(30);
    expect(dashboard.analytics).toHaveBeenCalledOnce();
    expect(dashboard.trend).toHaveBeenCalledOnce();
    expect(component.trend()).toHaveLength(30);
    expect(component.totalTickets()).toBe(3);
    expect(component.peakDay()).toEqual({ date: '2026-08-04', count: 3 });
  });

  it('reloads data when the range changes', () => {
    component.selectRange(7);

    expect(component.rangeDays()).toBe(7);
    expect(dashboard.analytics).toHaveBeenCalledTimes(2);
    expect(dashboard.trend).toHaveBeenCalledTimes(2);
    expect(component.trend()).toHaveLength(7);
  });

  it('formats durations for empty, minute, and hour values', () => {
    expect(component.formatDuration(null)).toBe('ยังไม่มีข้อมูล');
    expect(component.formatDuration(45)).toBe('45 นาที');
    expect(component.formatDuration(60)).toBe('1 ชม.');
    expect(component.formatDuration(75)).toBe('1 ชม. 15 นาที');
  });
});
