/**
 * services/apiService.ts
 * ----------------------
 * A small, reusable wrapper around the ServiceNow Table API:
 *
 *     /api/now/table/{tableName}             -> collection (GET list, POST)
 *     /api/now/table/{tableName}/{sys_id}    -> single record (GET, PUT, PATCH, DELETE)
 *
 * The class knows HOW to talk HTTP to ServiceNow. It knows nothing about
 * incidents, change requests or assertions - that is the tests' job.
 *
 * Every public method returns Playwright's APIResponse, so the test decides
 * what to check (status, headers, body).
 */
import { APIRequestContext, APIResponse } from '@playwright/test';

/** Query parameters such as sysparm_query, sysparm_limit, sysparm_fields. */
export type QueryParams = Record<string, string | number | boolean>;

/** A JSON request body: { short_description: '...', urgency: '2', ... } */
export type Payload = Record<string, unknown>;

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export class ApiService {
  private static readonly TABLE_API = '/api/now/table';

  /**
   * @param request Playwright's APIRequestContext (the `request` fixture).
   *                It already carries baseURL + auth headers from playwright.config.ts.
   */
  constructor(private readonly request: APIRequestContext) {}

  /** GET a list (no sysId) or a single record (with sysId). */
  async get(table: string, sysId?: string, params?: QueryParams): Promise<APIResponse> {
    return this.send('GET', table, { sysId, params });
  }

  /** POST - create a new record. */
  async post(table: string, payload: Payload, params?: QueryParams): Promise<APIResponse> {
    return this.send('POST', table, { payload, params });
  }

  /** PUT - update a record (ServiceNow treats PUT like PATCH: only sent fields change). */
  async put(table: string, sysId: string, payload: Payload, params?: QueryParams): Promise<APIResponse> {
    return this.send('PUT', table, { sysId, payload, params });
  }

  /** PATCH - partially update a record. */
  async patch(table: string, sysId: string, payload: Payload, params?: QueryParams): Promise<APIResponse> {
    return this.send('PATCH', table, { sysId, payload, params });
  }

  /** DELETE - remove a record. ServiceNow returns 204 No Content on success. */
  async delete(table: string, sysId: string): Promise<APIResponse> {
    return this.send('DELETE', table, { sysId });
  }

  // ---------------------------------------------------------------------------
  // The only place that actually sends a request. All five methods above
  // delegate here, so URL building and request options are never duplicated.
  // ---------------------------------------------------------------------------
  private async send(
    method: HttpMethod,
    table: string,
    options: { sysId?: string; payload?: Payload; params?: QueryParams } = {}
  ): Promise<APIResponse> {
    const url = this.buildUrl(table, options.sysId);

    return this.request.fetch(url, {
      method,
      data: options.payload,
      params: options.params,
    });
  }

  /** '/api/now/table/incident' or '/api/now/table/incident/<sys_id>' */
  private buildUrl(table: string, sysId?: string): string {
    const base = `${ApiService.TABLE_API}/${encodeURIComponent(table)}`;
    return sysId ? `${base}/${encodeURIComponent(sysId)}` : base;
  }
}
