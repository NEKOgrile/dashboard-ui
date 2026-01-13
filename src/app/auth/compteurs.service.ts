import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface Stats {
  en_cours: number;
  terminees: number;
  total: number;
  periode?: string;
}

export interface Compteur {
  num_fiche: string;
  tag?: string | null;
  tsDebut?: string | null;
  tsFin?: string | null;

  // ✅ AJOUTER CES CHAMPS
  equipe?: string | null;
  sct?: string | null;
  prio?: string | null;
}


@Injectable({
  providedIn: 'root',
})
export class CompteursService {
  private baseUrl = `${environment.apiUrl}/compteurs`;

  constructor(private http: HttpClient) {}

  private getAuthHeaders(): HttpHeaders {
    const token = localStorage.getItem('access_token');

    return new HttpHeaders(
      token
        ? { Authorization: `Bearer ${token}` }
        : {}
    );
  }

  getStatsRange(start: string, end: string): Observable<Stats> {
  return this.http.get<Stats>(`${this.baseUrl}/stats/range`, {
    headers: this.getAuthHeaders(),
    params: { date_debut: start, date_fin: end },
  });
}


  getStats(): Observable<Stats> {
    return this.http.get<Stats>(`${this.baseUrl}/stats`, {
      headers: this.getAuthHeaders(),
    });
  }

  getStatsSemaine(): Observable<Stats> {
    return this.http.get<Stats>(`${this.baseUrl}/stats/semaine`, {
      headers: this.getAuthHeaders(),
    });
  }

  getUniques(): Observable<Compteur[]> {
    return this.http.get<Compteur[]>(`${this.baseUrl}/uniques`, {
      headers: this.getAuthHeaders(),
    });
  }

  getTags(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/tags`, {
      headers: this.getAuthHeaders(),
    });
  }

  getPeriodes(): Observable<string[]> {
    return this.http.get<string[]>(`${this.baseUrl}/periodes`, {
      headers: this.getAuthHeaders(),
    });
  }

  // --- Analytics endpoints (new)
  getPriorities(years?: string): Observable<any[]> {
    const url = `${this.baseUrl}/analytics/priorities`;
    return this.http.get<any[]>(url, { headers: this.getAuthHeaders(), params: years ? { years } : {} });
  }

  getStates(years?: string): Observable<any[]> {
    const url = `${this.baseUrl}/analytics/states`;
    return this.http.get<any[]>(url, { headers: this.getAuthHeaders(), params: years ? { years } : {} });
  }

  getPredictibility(field = 'datePrev', years?: string): Observable<any> {
    const url = `${this.baseUrl}/analytics/predictibility`;
    return this.http.get<any>(url, { headers: this.getAuthHeaders(), params: { field, ...(years ? { years } : {}) } });
  }

  getMonthly(years?: string): Observable<any[]> {
    const url = `${this.baseUrl}/analytics/monthly`;
    return this.http.get<any[]>(url, { headers: this.getAuthHeaders(), params: years ? { years } : {} });
  }
}
