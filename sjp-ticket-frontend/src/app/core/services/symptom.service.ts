import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { SymptomSuggestion } from '../models/ticket.model';

@Injectable({ providedIn: 'root' })
export class SymptomService {
  private readonly http = inject(HttpClient);

  listQualified(department_id: number): Observable<SymptomSuggestion[]> {
    return this.http.get<SymptomSuggestion[]>(
      `${environment.apiUrl}/departments/${department_id}/symptoms`,
    );
  }
}
