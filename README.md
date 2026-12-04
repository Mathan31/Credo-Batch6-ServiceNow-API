# ServiceNow API Automation Framework (Playwright + TypeScript)

A small, classroom-friendly framework for testing the **ServiceNow Table API** (`/api/now/table/{tableName}`) with **Playwright Test**. It covers the `incident` and `change_request` tables: 16 test cases with CRUD, queries, negative tests, Faker data, JSON data and HTML reporting.

---

## 1. Project structure

```
ServiceNow-API-Framework/
├── tests/
│   ├── incident.spec.ts          # 8 incident tests (2 scenarios)
│   └── changeRequest.spec.ts     # 8 change request tests (2 scenarios)
├── services/
│   └── apiService.ts             # Reusable HTTP wrapper: GET/POST/PUT/PATCH/DELETE
├── utils/
│   └── testDataGenerator.ts      # Faker-based payload generators
├── test-data/
│   ├── incident.json             # Static positive + negative incident data
│   └── changeRequest.json        # Static positive + negative change data
├── config/
│   └── config.ts                 # Reads .env, exposes URL + credentials
├── .env                          # YOUR secrets (git-ignored)
├── .env.example                  # Template committed to git
├── .gitignore
├── playwright.config.ts
├── package.json
└── tsconfig.json
```

## 2. Request flow

```
Test file (incident.spec.ts)          "create an incident with this payload"
      ↓  api.post('incident', payload)
API Service (apiService.ts)           builds /api/now/table/incident, picks the method
      ↓  request.fetch(url, { method, data, params })
Playwright APIRequestContext          adds baseURL + Basic Auth + JSON headers (playwright.config.ts)
      ↓  HTTPS
ServiceNow REST API                   authenticates, checks ACLs
      ↓
ServiceNow table (incident)           business rules run, record inserted
      ↓
Response (APIResponse)                201 + { "result": { "sys_id": "...", ... } }
      ↓
Assertions (expect)                   status, sys_id, fields, errors
```

---

## 3. Installation

Prerequisites: Node.js 18+ (tested on Node 24), and a ServiceNow instance. A free Personal Developer Instance (PDI) from developer.servicenow.com works.

```bash
cd ServiceNow-API-Framework
npm install                       # installs @playwright/test, @faker-js/faker, dotenv, typescript
cp .env.example .env              # Windows PowerShell: Copy-Item .env.example .env
# edit .env with your instance URL, username, password
```

No `npx playwright install` is needed: API tests do not use browsers.

To recreate the project from scratch:

```bash
npm init -y
npm install -D @playwright/test @faker-js/faker dotenv typescript @types/node
```

## 4. Execution

| Command | What it does |
|---|---|
| `npm test` | Run all 16 tests |
| `npm run test:incident` | Incident tests only |
| `npm run test:change` | Change Request tests only |
| `npx playwright test -g "TC03"` | Tests whose title contains "TC03" |
| `npx playwright test -g "Scenario 1: Incident"` | One scenario |
| `npx playwright test --workers=1` | Run one test at a time (easier to follow in class) |
| `npm run test:list` | List tests without running them |
| `npm run report` | Open the HTML report (`playwright-report/index.html`) |
| `npm run typecheck` | TypeScript compile check |

---

## 5. File-by-file walkthrough

For each file: **why it exists → what the code does → how it connects → how to extend it.**

### 5.1 `package.json`
- **Why:** Declares dependencies and the npm scripts students run.
- **Code:** Only five dev dependencies. Scripts wrap `playwright test` so nobody has to remember the flags.
- **Connects to:** Everything. `npm test` starts Playwright, which reads `playwright.config.ts`.
- **Extend:** Add a script per tag, e.g. `"test:smoke": "playwright test --grep @smoke"`.

### 5.2 `tsconfig.json`
- **Why:** Tells TypeScript (and your editor) how to check the code.
- **Code:** `strict` catches mistakes early. `resolveJsonModule` + `esModuleInterop` allow `import incidentData from '../test-data/incident.json'`, which gives you typed JSON with autocomplete.
- **Connects to:** Used by `npm run typecheck` and VS Code. Playwright compiles TS itself, so tests still run if typecheck fails. Run typecheck anyway.

### 5.3 `.env`, `.env.example`, `.gitignore`
- **Why:** Credentials must never be in source code.
- `.env` holds real values and is listed in `.gitignore`. `.env.example` is the committed template that shows which variables exist.
- **Extend:** Keep one file per environment (`.env.qa`, `.env.uat`) and change the path in `config.ts` based on `process.env.TEST_ENV`.

### 5.4 `config/config.ts`
- **Why:** The only file that reads environment variables.
- **Code:** `dotenv.config()` loads `.env`. `requireEnv()` throws a readable error if a variable is missing ("fail fast"). `basicAuthHeader()` builds `Basic base64(user:password)`.
- **Connects to:** `playwright.config.ts` imports it to set `baseURL` and the `Authorization` header.
- **Extend:** Add `SN_API_VERSION`, a default `sysparm_limit`, or OAuth settings here.

### 5.5 `playwright.config.ts`
- **Why:** Configures the test runner once for every test.
- **Code:**
  - `use.baseURL` + `use.extraHTTPHeaders`: the built-in `request` fixture gets these, so every call is authenticated and JSON without repeating it.
  - `fullyParallel: true`: allowed because every test is independent.
  - `retries`: 1 on CI, 0 locally, so real failures are not hidden while you develop.
  - `reporter`: `list` for the console, `html` for the report.
  - No `projects`/browsers. This is API-only.
- **Extend:** Add `projects` for different environments, or a `globalSetup` that checks the instance is awake.

### 5.6 `services/apiService.ts`
- **Why:** One reusable class that knows how to call the Table API, so tests never build URLs or call `fetch` themselves.
- **Code:**
  - The constructor receives Playwright's `APIRequestContext` (the `request` fixture).
  - `get / post / put / patch / delete` are one-liners. They all call the private `send()` method, the **only** place a request is sent.
  - `buildUrl(table, sysId?)` returns `/api/now/table/{table}` or `/api/now/table/{table}/{sys_id}`.
  - Query parameters (`sysparm_query`, `sysparm_fields`, `sysparm_limit`) are passed as an object. Playwright URL-encodes them.
  - Methods return `APIResponse`, and **the test decides what to assert**.
- **Connects to:** Every spec file: `const api = new ApiService(request);`.
- **Extend:** Use any table without changing the class: `api.get('problem')`, `api.post('sc_task', {...})`. To call a different API (e.g. `/api/now/attachment`), add one method that reuses `send()`'s pattern.

### 5.7 `utils/testDataGenerator.ts`
- **Why:** Separates *creating test data* from *sending requests* and *asserting*.
- **Code:** `generateIncident()` and `generateChangeRequest()` return random but valid payloads. All short descriptions start with `[PW-API]`, so framework records are recognisable on the instance. `withUniqueShortDescription()` appends a random tag to a JSON payload, so parallel tests never collide and queries find exactly one record.
- **Extend:** Add `generateProblem()`, or accept overrides: `generateIncident({ urgency: '1' })`.

### 5.8 `test-data/incident.json` and `test-data/changeRequest.json`
- **Why:** Known, readable, reviewable data. A manual tester can change a payload without touching TypeScript.
- **Structure:** `positive.create`, `positive.update`, `positive.queryFields`, `negative.*`, `expected.*` (status codes, messages and default states the tests compare against).
- **Extend:** Add more negative payloads (e.g. an invalid choice value) and a test that loops over them.

### 5.9 `tests/incident.spec.ts` and `tests/changeRequest.spec.ts`
- **Why:** The actual checks.
- **Code pattern (every test):** **Arrange** (create the data it needs) → **Act** (one API call) → **Assert**.
- **Cleanup:** every created `sys_id` is pushed to `createdIds`, and `afterEach` deletes them **even when the test fails**. Only records the test created are deleted.
- **Extend:** Copy a spec, change `TABLE` and the JSON file, and you have tests for a new table.

---

## 6. SOLID principles in this framework

| Principle | How it shows up here |
|---|---|
| **S – Single Responsibility** | `config.ts` = configuration, `apiService.ts` = HTTP, `testDataGenerator.ts` + JSON = data, spec files = assertions. Each file has one reason to change. |
| **O – Open/Closed** | `ApiService` takes the table name as a parameter. Adding `problem` or `sc_task` tests needs **no change** to the service: it is open for extension (new tables) and closed for modification. |
| **L – Liskov Substitution** | **Intentionally not used.** LSP is about subclasses being safe replacements for their parent. We have no inheritance: an `IncidentService extends ApiService` would add a layer without adding behaviour. If you later need table-specific behaviour, prefer a small function that *uses* `ApiService` (composition). |
| **I – Interface Segregation** | No interfaces are declared "just in case". The only types are the tiny `Payload` and `QueryParams`. Tests depend on the five methods they actually call. |
| **D – Dependency Inversion** | Tests depend on `ApiService`, not on raw HTTP code. `ApiService` receives its `APIRequestContext` through the constructor (simple constructor injection), so it does not create connections itself. Auth and base URL can change in config without touching the service or tests. |

---

## 7. The 16 test cases

### Why are the CRUD tests independent?
A "lifecycle chain" (TC01 creates → TC02 reads TC01's record → … ) is tempting, but:
- if TC01 fails, TC02–TC04 also fail, which hides the real cause;
- you cannot run TC03 on its own (`-g TC03`);
- it forces serial execution (`test.describe.serial`), so it is slower and retries restart the whole chain.

So each CRUD test **creates its own record** in the Arrange step. This costs one extra POST per test and buys reliability. If you want to *demonstrate* the full lifecycle in class, write one test that does POST → GET → PUT → DELETE using `test.step()`. Do not chain separate tests.

### Incident (`tests/incident.spec.ts`)

| ID | Test | Key assertions |
|---|---|---|
| S1-TC01 | Create via POST | 201; `sys_id` is 32 hex chars; `number` = `INC…`; fields echo the payload; `state` = `1` (New) |
| S1-TC02 | GET by `sys_id` | 200; same `sys_id`, `number`, `short_description` |
| S1-TC03 | Update via PUT | 200; new `short_description`, `urgency`, `impact`; **`priority` recalculated to 1** by business rule; unsent fields unchanged; re-GET proves it was saved |
| S1-TC04 | DELETE | 204 with empty body; a later GET returns 404 |
| S2-TC01 | Query filter | `sysparm_query=short_description=<unique>^active=true` returns exactly 1 row; `X-Total-Count: 1`; every row matches the filter; only `sysparm_fields` columns returned |
| S2-TC02 | Invalid `sys_id` | 404; `status: "failure"`; `error.message: "No Record found"` |
| S2-TC03 | Faker data | 201; every generated field stored exactly as sent |
| S2-TC04 | Missing mandatory fields | Validates **this instance's** behaviour (see below); annotated in HTML report |

### Change Request (`tests/changeRequest.spec.ts`)

| ID | Test | Key assertions |
|---|---|---|
| S1-TC01 | Create via POST | 201; `number` = `CHG…`; `type` = normal; `state` = `-5` (New) |
| S1-TC02 | GET by `sys_id` | 200; identity fields match |
| S1-TC03 | Update via PUT | 200; `short_description` + `priority` updated; state still New; re-GET confirms |
| S1-TC04 | DELETE | 204; GET afterwards = 404 |
| S2-TC01 | Query filter | `short_description=<unique>^type=normal^state=-5` returns 1 row with only requested fields |
| S2-TC02 | Invalid `sys_id` | 404 + `"No Record found"` |
| S2-TC03 | Faker data | 201; all generated fields stored |
| S2-TC04 | Incomplete change | Validates instance behaviour (see below) |

### Observed instance behaviour for the negative POSTs
Checked against `dev487787` on 2026-11-30:

- `POST /incident` **without `short_description`** → **201 Created**, `short_description: ""`, `state: "1"`.
- `POST /change_request` **with only a description** → **201 Created**, `state: "-5"`, `type: "normal"`.
- Unknown field names (e.g. `"not_a_field"`) are **silently ignored**. Still 201.

**Why:** "Mandatory" on a ServiceNow form is a *UI* rule (dictionary/UI policy). The Table API does not enforce it. It is enforced only if the admin creates a **Data Policy** with "Apply to SOAP/REST" enabled, or a business rule that aborts the insert. For Change Requests, required plans and schedule are checked when the change **moves state** (New → Assess), not when it is created.

So TC04 is written to **accept either outcome**: 201 (record created, then cleaned up) or 400/403 (an error body is asserted). The actual status is written to the HTML report as an `instance-behaviour` annotation. **Class exercise:** create a Data Policy on `incident.short_description` with *Apply to SOAP/REST* ticked and watch TC04 take the other branch.

---

## 8. Cleanup strategy

- Every created `sys_id` → `createdIds` → deleted in `afterEach` (204, or 404 if the test already deleted it).
- Only IDs the test itself created are deleted. There are no "delete everything matching X" queries.
- **Change Requests:** an admin can delete a change in New state. If an ACL or business rule blocks DELETE (403), cleanup falls back to **PATCH `state = 4` (Canceled)** with a work note. The record stays, but it is closed and tagged `[PW-API]`.
- If a run is killed mid-way, leftovers are easy to find in ServiceNow with the filter `Short description starts with [PW-API]`.

---

## 9. Common ServiceNow API issues

| Symptom | Cause |
|---|---|
| HTML page instead of JSON / requests time out | PDI is **hibernating**. Log in to developer.servicenow.com and wake it. |
| `401 Unauthorized` | Wrong user/password, or the password contains characters your shell or `.env` mangles (wrap it in quotes). |
| `403 Forbidden` | The user lacks roles (`itil`, `rest_api_explorer`), or an ACL blocks the table or operation. |
| 201 but field is empty | Wrong field name (silently ignored) or invalid choice value. Check the dictionary. |
| Field values are numbers in UI, strings in API | Table API returns **strings** (`"1"`, `"true"`). Compare with strings. |
| Display values vs raw values | Default is raw values (`state: "1"`). Add `sysparm_display_value=true` to get `"New"`. Reference fields are then objects. |
| `PUT` didn't clear other fields | Correct: ServiceNow treats PUT like PATCH. Only sent fields change. |
| Query returns everything | Typo in field name inside `sysparm_query`. Invalid conditions are ignored. Always assert the filter on returned rows. |
| `404 No Record found` for an existing record | ACL hides it from this user, or it's in a different domain/scope. |
| `429 Too Many Requests` | Rate limit rules. Reduce `workers`. |

## 10. Troubleshooting guide

1. **`Missing environment variable "SN_BASE_URL"`**: `.env` doesn't exist or is in the wrong folder. It must sit next to `package.json`.
2. **Everything fails quickly**: open `SN_BASE_URL` in a browser. If it shows the hibernation page, wake the instance.
3. **Test it outside Playwright**:
   `curl -u "admin:<password>" -H "Accept: application/json" "https://<instance>.service-now.com/api/now/table/incident?sysparm_limit=1"`
4. **See the full request/response**: open the HTML report (`npm run report`). Failing assertions print the response text (`POST failed: …`).
5. **Debug one test**: `npx playwright test -g "TC03" --workers=1 --debug`.
6. **Tests interfere with each other**: make sure each test creates its own data and uses `withUniqueShortDescription()` / Faker.
7. **TypeScript errors on JSON import**: `resolveJsonModule` and `esModuleInterop` must be `true` in `tsconfig.json`.
8. **Leftover records**: filter `[PW-API]` in the list view, and check the `afterEach` cleanup ran (it doesn't if the process is killed).
