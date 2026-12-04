/**
 * tests/changeRequest.spec.ts
 * ---------------------------
 * Change Request table tests (8 test cases in 2 scenarios).
 *
 * Same ApiService, different table name - no changes to the service needed.
 *
 * Change Requests are governed by the Change Management state model and
 * business rules. Our records stay in the "New" state (-5), where updating
 * and deleting are allowed for an admin/itil user. We deliberately do NOT
 * move them through Assess/Authorize/Implement, which would need approvals.
 */
import { test, expect } from '@playwright/test';
import { ApiService, Payload } from '../services/apiService';
import { generateChangeRequest, withUniqueShortDescription } from '../utils/testDataGenerator';
import changeData from '../test-data/changeRequest.json';

const TABLE = changeData.table; // 'change_request'
const SYS_ID_PATTERN = /^[0-9a-f]{32}$/;
const CANCELED_STATE = '4';

let createdIds: string[] = [];

test.beforeEach(() => {
  createdIds = [];
});

test.afterEach(async ({ request }) => {
  const api = new ApiService(request);
  for (const sysId of createdIds) {
    const response = await api.delete(TABLE, sysId);
    if ([204, 404].includes(response.status())) continue;

    // Fallback cleanup: if an ACL / business rule blocks DELETE (403), cancel the
    // change instead so it does not stay open. It still exists, tagged [PW-API].
    const cancel = await api.patch(TABLE, sysId, {
      state: CANCELED_STATE,
      work_notes: 'Canceled by Playwright cleanup - DELETE was not permitted.',
    });
    expect.soft(cancel.status(), `Cleanup of ${TABLE}/${sysId} (delete + cancel failed)`).toBe(200);
  }
});

/** Arrange helper: create a change request, assert it worked, register it for cleanup. */
async function createChangeRequest(api: ApiService, payload: Payload) {
  const response = await api.post(TABLE, payload);
  expect(response.status(), `POST failed: ${await response.text()}`).toBe(201);
  const record = (await response.json()).result;
  createdIds.push(record.sys_id);
  return record;
}

// =============================================================================
// Scenario 1: Change Request CRUD (independent tests - each arranges its own data)
// =============================================================================
test.describe('Scenario 1: Change Request CRUD', () => {
  test('TC01 - Create a Change Request using POST', async ({ request }) => {
    const api = new ApiService(request);
    const payload = withUniqueShortDescription(changeData.positive.create);

    const response = await api.post(TABLE, payload);

    expect(response.status()).toBe(201);
    const record = (await response.json()).result;
    createdIds.push(record.sys_id);

    expect(record.sys_id).toMatch(SYS_ID_PATTERN);
    expect(record.number).toMatch(/^CHG\d+$/);
    expect(record.short_description).toBe(payload.short_description);
    expect(record.description).toBe(payload.description);
    expect(record.type).toBe(payload.type);
    expect(record.priority).toBe(payload.priority);
    expect(record.state).toBe(changeData.expected.newState); // -5 = New
  });

  test('TC02 - Retrieve the Change Request using GET and sys_id', async ({ request }) => {
    const api = new ApiService(request);
    const created = await createChangeRequest(api, withUniqueShortDescription(changeData.positive.create));

    const response = await api.get(TABLE, created.sys_id);

    expect(response.status()).toBe(200);
    const record = (await response.json()).result;
    expect(record.sys_id).toBe(created.sys_id);
    expect(record.number).toBe(created.number);
    expect(record.short_description).toBe(created.short_description);
    expect(record.type).toBe(created.type);
  });

  test('TC03 - Update the Change Request using PUT', async ({ request }) => {
    const api = new ApiService(request);
    const created = await createChangeRequest(api, withUniqueShortDescription(changeData.positive.create));
    const update = changeData.positive.update;

    const response = await api.put(TABLE, created.sys_id, update);

    expect(response.status()).toBe(200);
    const updated = (await response.json()).result;
    expect(updated.sys_id).toBe(created.sys_id);
    expect(updated.short_description).toBe(update.short_description);
    expect(updated.priority).toBe(update.priority);
    // Unchanged fields stay the same; state is still New.
    expect(updated.description).toBe(created.description);
    expect(updated.state).toBe(changeData.expected.newState);

    const reread = (await (await api.get(TABLE, created.sys_id)).json()).result;
    expect(reread.short_description).toBe(update.short_description);
  });

  test('TC04 - Delete the Change Request using DELETE', async ({ request }) => {
    const api = new ApiService(request);
    const created = await createChangeRequest(api, withUniqueShortDescription(changeData.positive.create));

    const response = await api.delete(TABLE, created.sys_id);

    expect(response.status()).toBe(204);

    const getAfterDelete = await api.get(TABLE, created.sys_id);
    expect(getAfterDelete.status()).toBe(changeData.expected.notFoundStatus);
  });
});

// =============================================================================
// Scenario 2: Change Request Query and Validation
// =============================================================================
test.describe('Scenario 2: Change Request Query and Validation', () => {
  test('TC01 - Retrieve Change Requests using a query filter', async ({ request }) => {
    const api = new ApiService(request);
    const created = await createChangeRequest(api, withUniqueShortDescription(changeData.positive.create));

    const response = await api.get(TABLE, undefined, {
      sysparm_query: `short_description=${created.short_description}^type=normal^state=-5`,
      sysparm_fields: changeData.positive.queryFields,
      sysparm_limit: 10,
    });

    expect(response.status()).toBe(200);
    expect(response.headers()['x-total-count']).toBe('1');

    const results = (await response.json()).result;
    expect(results).toHaveLength(1);
    expect(results[0].sys_id).toBe(created.sys_id);
    for (const row of results) {
      expect(row.type).toBe('normal');
      expect(row.state).toBe(changeData.expected.newState);
    }
    expect(Object.keys(results[0]).sort()).toEqual(changeData.positive.queryFields.split(',').sort());
  });

  test('TC02 - Retrieve a Change Request using an invalid sys_id', async ({ request }) => {
    const api = new ApiService(request);

    const response = await api.get(TABLE, changeData.negative.invalidSysId);

    expect(response.status()).toBe(changeData.expected.notFoundStatus);
    const body = await response.json();
    expect(body.status).toBe('failure');
    expect(body.error.message).toBe(changeData.expected.notFoundMessage);
  });

  test('TC03 - Create a Change Request using Faker-generated data', async ({ request }) => {
    const api = new ApiService(request);
    const payload = generateChangeRequest();

    const response = await api.post(TABLE, payload);

    expect(response.status()).toBe(201);
    const record = (await response.json()).result;
    createdIds.push(record.sys_id);

    expect(record.sys_id).toMatch(SYS_ID_PATTERN);
    for (const [field, value] of Object.entries(payload)) {
      expect(record[field], `field "${field}"`).toBe(value);
    }
  });

  test('TC04 - Submit an incomplete Change Request', async ({ request }) => {
    const api = new ApiService(request);

    const response = await api.post(TABLE, changeData.negative.incomplete);
    const status = response.status();
    const body = await response.json();

    test.info().annotations.push({
      type: 'instance-behaviour',
      description: `POST of an incomplete change returned HTTP ${status}`,
    });

    if (status === 201) {
      // Default PDI behaviour: accepted as a "New" normal change with defaults.
      // The missing fields are only enforced later, when the change model
      // tries to move it to Assess/Authorize - not at creation time.
      createdIds.push(body.result.sys_id);
      expect(body.result.short_description).toBe('');
      expect(body.result.state).toBe(changeData.expected.newState);
      expect(body.result.type).toBe(changeData.expected.defaultType);
    } else {
      expect([400, 403]).toContain(status);
      expect(body.status).toBe('failure');
      expect(body.error.message).toBeTruthy();
    }
  });
});
