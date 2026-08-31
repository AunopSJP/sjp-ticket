import { HttpErrorResponse } from '@angular/common/http';
import { backendMessage } from './request-runner';

describe('backendMessage', () => {
  it('includes the server reference ID for support follow-up', () => {
    const error = new HttpErrorResponse({
      status: 500,
      error: { message: 'ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง', reference_id: 'ref-123' },
    });

    expect(backendMessage(error)).toBe(
      'ระบบขัดข้อง กรุณาลองใหม่อีกครั้ง (รหัสอ้างอิง: ref-123)',
    );
  });

  it('joins validation messages from NestJS', () => {
    const error = new HttpErrorResponse({
      status: 400,
      error: { message: ['field one is required', 'field two is invalid'] },
    });

    expect(backendMessage(error)).toBe('field one is required, field two is invalid');
  });
});
