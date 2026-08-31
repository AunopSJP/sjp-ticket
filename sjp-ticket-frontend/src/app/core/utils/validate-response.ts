import { OperatorFunction, map } from 'rxjs';
import { ZodError, ZodTypeAny, z } from 'zod';

/**
 * Validate at the boundary: ก่อนหน้านี้ HttpClient.get<Ticket[]>(...) เป็นแค่ type assertion ที่
 * compile-time เท่านั้น ไม่มีการตรวจว่า response จริงจาก backend ตรงกับ shape ที่ประกาศไว้หรือไม่
 * operator นี้ parse response ด้วย Zod schema เดียวกับที่ backend ใช้ validate (SSOT จาก @it-ticket/shared)
 * ถ้า shape ไม่ตรง throw error ทันทีแทนที่จะปล่อยให้ข้อมูลผิดรูปหลุดเข้าไปใน component เงียบๆ
 */
export function validateResponse(schema: any): OperatorFunction<unknown, any> {
  return map((value) => {
    const result = schema.safeParse(value);
    if (!result.success) {
      // log เต็มลง console เสมอ (ไม่ใช่แค่ throw) เพราะ error ที่ subscriber เห็นมักถูกแปลงเป็น
      // ข้อความ generic (เช่น "โหลดรายการตั๋วงานไม่สำเร็จ") ทำให้ debug จาก UI อย่างเดียวไม่เห็นสาเหตุจริง
      // eslint-disable-next-line no-console
      console.error('[validateResponse] API response ไม่ตรงกับ schema:', result.error.issues, 'raw value:', value);
      throw new ResponseValidationError(result.error);
    }
    return result.data;
  });
}

export class ResponseValidationError extends Error {
  constructor(public readonly zodError: ZodError) {
    super(`API response ไม่ตรงกับ schema ที่คาดไว้: ${zodError.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ')}`);
    this.name = 'ResponseValidationError';
  }
}
