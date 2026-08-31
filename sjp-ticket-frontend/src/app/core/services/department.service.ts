import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { Department, departmentListSchema } from '../models/department.model';
import { validateResponse } from '../utils/validate-response';

@Injectable({ providedIn: 'root' })
export class DepartmentService {
  private readonly http = inject(HttpClient);

  // แผนกแทบไม่เปลี่ยน แต่หลายหน้าเรียก list() ตอนโหลดเหมือนกัน - shareReplay กัน request ซ้ำในเซสชันเดียว
  private cachedList$: Observable<Department[]> | null = null;

  list(): Observable<Department[]> {
    if (!this.cachedList$) {
      this.cachedList$ = this.http
        .get<unknown>(`${environment.apiUrl}/departments`)
        .pipe(validateResponse(departmentListSchema), shareReplay({ bufferSize: 1, refCount: false })) as Observable<Department[]>;
    }
    return this.cachedList$;
  }
}
