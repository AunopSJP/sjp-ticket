/** ความยาว/ความสูงแท่ง bar เป็น % เทียบกับค่าสูงสุดในกลุ่ม (กันหารด้วย 0 ด้วยการเช็ค max ก่อนเรียก)
 *  floorPercent = ค่าต่ำสุดที่ยอมให้แท่งเหลือ เพื่อให้ยังมองเห็นแท่งได้แม้ค่าน้อยมาก/เป็น 0 */
export function barPercent(value: number, max: number, floorPercent: number): number {
  return Math.max(floorPercent, Math.round((value / max) * 100));
}
