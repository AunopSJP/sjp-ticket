import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { vi } from 'vitest';

import { TicketFormComponent } from './ticket-form';

describe('TicketFormComponent', () => {
  let component: TicketFormComponent;
  let fixture: ComponentFixture<TicketFormComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [TicketFormComponent],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();

    fixture = TestBed.createComponent(TicketFormComponent);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });

  it('sends user chat on Enter without Shift', () => {
    const send = vi.spyOn(component, 'sendTicketChatMessage');
    const event = new KeyboardEvent('keydown', { key: 'Enter' });
    const preventDefault = vi.spyOn(event, 'preventDefault');

    component.onChatKeydown(event, 'ticket-1');

    expect(preventDefault).toHaveBeenCalled();
    expect(send).toHaveBeenCalledWith('ticket-1');
  });

  it('keeps Shift+Enter available for a new line in user chat', () => {
    const send = vi.spyOn(component, 'sendTicketChatMessage');
    const event = new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true });

    component.onChatKeydown(event, 'ticket-1');

    expect(event.defaultPrevented).toBeFalsy();
    expect(send).not.toHaveBeenCalled();
  });

  it('requires a location before submitting a ticket', () => {
    const location = component.ticketForm.get('location');
    expect(location?.invalid).toBe(true);
    location?.setValue('ห้องประชุมใหญ่');
    expect(location?.valid).toBe(true);
  });

  it('shows optional details and image upload fields without expanding', () => {
    const formText = fixture.nativeElement.textContent as string;

    expect(formText).toContain('รายละเอียดเพิ่มเติม หรือข้อความ Error ที่ปรากฏ');
    expect(formText).toContain('แนบรูปภาพประกอบ');
    expect(fixture.nativeElement.querySelector('.btn-toggle-more')).toBeNull();
  });
});
