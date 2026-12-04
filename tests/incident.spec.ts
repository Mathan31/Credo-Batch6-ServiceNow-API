/**
 * tests/incident.spec.ts
 * ----------------------
 * Incident table tests (8 test cases in 2 scenarios).
 *
 * Design rules used in this file:
 *  1. Every test is INDEPENDENT: it creates the data it needs (Arrange),
 *     performs one operation (Act) and checks the result (Assert).
 *     No test relies on another test having run first.
 *  2. Every record a test creates is registered in `createdIds` and deleted
 *     in afterEach - even if the test fails half-way.
 *  3. Payloads come from test-data/incident.json or from Faker - never
 *     hard-coded here.
 */
import { test, expect } from '@playwright/test';
import { ApiService, Payload } from '../services/apiService';
import { generateIncident, withUniqueShortDescription } from '../utils/testDataGenerator';
import incidentData from '../test-data/incident.json';

const TABLE = incidentData.table; // 'incident'
const SYS_ID_PATTERN = /^[0-9a-f]{32}$/;

// sys_ids created by the CURRENT test. A worker runs one test at a time,
// so a module-level list reset in beforeEach is safe even with parallel workers.
let createdIds: string[] = [];

test.beforeEach(() => {
  createdIds = [];
});

test.afterEach(async ({ request }) => {
  const api = new ApiService(request);
  for (const sysId of createdIds) {
    const response = await api.delete(TABLE, sysId);
    // 204 = deleted now, 404 = already gone. Anything else needs attention.
    expect.soft([204, 404], `Cleanup of ${TABLE}/${sysId}`).toContain(response.status());
  }
});

/** Arrange helper: create an incident, assert it worked, register it for cleanup. */
async function createIncident(api: ApiService, payload: Payload) {
  const response = await api.post(TABLE, payload);
  expect(response.status(), `POST failed: ${await response.text()}`).toBe(201);
  const record = (await response.json()).result;
  createdIds.push(record.sys_id);
  return record;
}

// =============================================================================
// Scenario 1: Incident CRUD
// Each test arranges its own record, so they can run in any order or alone:
//   npx playwright test -g "TC03"
// =============================================================================
test.describe('Scenario 1: Incident CRUD', () => {
  test('TC01 - Create an Incident using POST', async ({ request }) => {
    const api = new ApiService(request);
    const payload = withUniqueShortDescription(incidentData.positive.create);

    const response = await api.post(TABLE, payload);

    expect(response.status()).toBe(201);
    const record = (await response.json()).result;
    createdIds.push(record.sys_id); // register for cleanup immediately

    expect(record.sys_id).toMatch(SYS_ID_PATTERN);
    expect(record.number).toMatch(/^INC\d+$/);
    expect(record.short_description).toBe(payload.short_description);
    expect(record.description).toBe(payload.description);
    expect(record.urgency).toBe(payload.urgency);
    expect(record.impact).toBe(payload.impact);
    expect(record.category).toBe(payload.category);
    expect(record.state).toBe(incidentData.expected.newState); // 1 = New
  });

  test('TC02 - Retrieve the created Incident using GET and sys_id', async ({ request }) => {
    const api = new ApiService(request);
    const created = await createIncident(api, withUniqueShortDescription(incidentData.positive.create));

    const response = await api.get(TABLE, created.sys_id);

    expect(response.status()).toBe(200);
    const record = (await response.json()).result;
    expect(record.sys_id).toBe(created.sys_id);
    expect(record.number).toBe(created.number);
    expect(record.short_description).toBe(created.short_description);
  });

  test('TC03 - Update the Incident using PUT', async ({ request }) => {
    const api = new ApiService(request);
    const created = await createIncident(api, withUniqueShortDescription(incidentData.positive.create));
    const update = incidentData.positive.update;

    const response = await api.put(TABLE, created.sys_id, update);

    expect(response.status()).toBe(200);
    const updated = (await response.json()).result;
    expect(updated.sys_id).toBe(created.sys_id);
    expect(updated.short_description).toBe(update.short_description);
    expect(updated.urgency).toBe(update.urgency);
    expect(updated.impact).toBe(update.impact);
    // Business rule: priority is CALCULATED from urgency + impact (1 + 1 = 1 Critical).
    expect(updated.priority).toBe('1');
    // Fields we did not send must be unchanged.
    expect(updated.description).toBe(created.description);

    // Confirm the change was persisted, not just echoed back.
    const reread = (await (await api.get(TABLE, created.sys_id)).json()).result;
    expect(reread.short_description).toBe(update.short_description);
  });

  test('TC04 - Delete the Incident using DELETE', async ({ request }) => {
    const api = new ApiService(request);
    const created = await createIncident(api, withUniqueShortDescription(incidentData.positive.create));

    const response = await api.delete(TABLE, created.sys_id);

    expect(response.status()).toBe(204); // No Content
    expect(await response.text()).toBe('');

    // The record must really be gone.
    const getAfterDelete = await api.get(TABLE, created.sys_id);
    expect(getAfterDelete.status()).toBe(incidentData.expected.notFoundStatus);
  });
});

// =============================================================================
// Scenario 2: Incident Query and Validation
// =============================================================================
test.describe('Scenario 2: Incident Query and Validation', () => {
  test('TC01 - Retrieve incidents using a query filter', async ({ request }) => {
    const api = new ApiService(request);
    // Create a record we KNOW exists, so the query result is predictable.
    const created = await createIncident(api, withUniqueShortDescription(incidentData.positive.create));

    const response = await api.get(TABLE, undefined, {
      sysparm_query: `short_description=${created.short_description}^active=true`,
      sysparm_fields: incidentData.positive.queryFields,
      sysparm_limit: 10,
    });

    expect(response.status()).toBe(200);
    expect(response.headers()['x-total-count']).toBe('1');

    const results = (await response.json()).result;
    expect(Array.isArray(results)).toBe(true);
    expect(results).toHaveLength(1);
    expect(results[0].sys_id).toBe(created.sys_id);

    // Every returned row must match the filter...
    for (const row of results) {
      expect(row.short_description).toBe(created.short_description);
      expect(row.active).toBe('true');
    }
    // ...and only the requested fields come back (sysparm_fields).
    expect(Object.keys(results[0]).sort()).toEqual(incidentData.positive.queryFields.split(',').sort());
  });

  test('TC02 - Retrieve an Incident using an invalid sys_id', async ({ request }) => {
    const api = new ApiService(request);

    const response = await api.get(TABLE, incidentData.negative.invalidSysId);

    expect(response.status()).toBe(incidentData.expected.notFoundStatus);
    const body = await response.json();
    expect(body.status).toBe('failure');
    expect(body.error.message).toBe(incidentData.expected.notFoundMessage);
    expect(body.result).toBeUndefined();
  });

  test('TC03 - Create an Incident using Faker-generated data', async ({ request }) => {
    const api = new ApiService(request);
    const payload = generateIncident();

    const response = await api.post(TABLE, payload);

    expect(response.status()).toBe(201);
    const record = (await response.json()).result;
    createdIds.push(record.sys_id);

    expect(record.sys_id).toMatch(SYS_ID_PATTERN);
    // Every generated field must have been stored exactly as sent.
    for (const [field, value] of Object.entries(payload)) {
      expect(record[field], `field "${field}"`).toBe(value);
    }
  });

  test('TC04 - Submit an Incident with missing mandatory fields', async ({ request }) => {
    const api = new ApiService(request);

    const response = await api.post(TABLE, incidentData.negative.missingMandatoryFields);
    const status = response.status();
    const body = await response.json();

    // IMPORTANT: "mandatory" on the incident FORM is a UI rule. The Table API does
    // not enforce it unless the instance has a Data Policy / business rule that
    // applies to web services. So we validate whatever this instance is
    // configured to do, and record it in the HTML report.
    test.info().annotations.push({
      type: 'instance-behaviour',
      description: `POST without short_description returned HTTP ${status}`,
    });

    if (status === 201) {
      // Default PDI behaviour: the record IS created with an empty short_description.
      createdIds.push(body.result.sys_id);
      expect(body.result.sys_id).toMatch(SYS_ID_PATTERN);
      expect(body.result.short_description).toBe('');
      expect(body.result.state).toBe(incidentData.expected.newState);
    } else {
      // Hardened instance: a Data Policy / business rule rejected the request.
      expect([400, 403]).toContain(status);
      expect(body.status).toBe('failure');
      expect(body.error.message).toBeTruthy();
    }
  });
});
