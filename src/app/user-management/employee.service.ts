import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';
import { API_BASE_URL } from '../auth/auth.service';
import { ApiMutationResult, extractSuccessMessage } from '../services/api-response';
import {
  CreateEmployeeRequest,
  Employee,
  parseEmployee,
  parseEmployeeList,
  UpdateEmployeeRequest,
} from './employee.models';

export const EMPLOYEES_API_URL = `${API_BASE_URL}/users`;

@Injectable({ providedIn: 'root' })
export class EmployeeService {
  private readonly http = inject(HttpClient);

  getEmployees(): Observable<Employee[]> {
    return this.http
      .get<unknown>(EMPLOYEES_API_URL)
      .pipe(map(parseEmployeeList));
  }

  getEmployee(id: Employee['id']): Observable<Employee> {
    return this.http
      .get<unknown>(`${EMPLOYEES_API_URL}/${encodeURIComponent(String(id))}`)
      .pipe(map(parseEmployee));
  }

  createEmployee(request: CreateEmployeeRequest): Observable<ApiMutationResult> {
    return this.http
      .post<unknown>(EMPLOYEES_API_URL, request)
      .pipe(map((response) => ({ message: extractSuccessMessage(response) })));
  }

  updateEmployee(
    id: Employee['id'],
    request: UpdateEmployeeRequest,
  ): Observable<ApiMutationResult> {
    return this.http
      .put<unknown>(
        `${EMPLOYEES_API_URL}/${encodeURIComponent(String(id))}`,
        request,
      )
      .pipe(map((response) => ({ message: extractSuccessMessage(response) })));
  }

  setEmployeeActive(
    id: Employee['id'],
    active: boolean,
  ): Observable<ApiMutationResult> {
    const params = new HttpParams().set('active', active);
    return this.http
      .patch<unknown>(
        `${EMPLOYEES_API_URL}/${encodeURIComponent(String(id))}/status`,
        null,
        { params },
      )
      .pipe(map((response) => ({ message: extractSuccessMessage(response) })));
  }
}
