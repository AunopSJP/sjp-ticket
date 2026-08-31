export interface Debounced<A extends unknown[]> {
  (...args: A): void;
  cancel(): void;
}

/** ห่อฟังก์ชันให้ทำงานหลังไม่มีการเรียกซ้ำใน `ms` มิลลิวินาที - กันยิง request ทุกตัวอักษรที่พิมพ์ */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number): Debounced<A> {
  let handle: ReturnType<typeof setTimeout> | null = null;

  const debounced = ((...args: A) => {
    if (handle) {
      clearTimeout(handle);
    }
    handle = setTimeout(() => {
      handle = null;
      fn(...args);
    }, ms);
  }) as Debounced<A>;

  debounced.cancel = () => {
    if (handle) {
      clearTimeout(handle);
      handle = null;
    }
  };

  return debounced;
}
