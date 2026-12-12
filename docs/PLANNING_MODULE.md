# Gridlock — Planning Module (`Projects, Scenarios & Interventions`)

Owned by **Developer 3 (Projects, Scenarios & Interventions)** inside `backend/src/modules/planning/`.

---

## 1. Module Architecture

Strict four-layer separation (`routes -> controllers -> services -> repositories`) with dedicated Zod schemas, validators, and decoupled ports for other workstreams:

```text
backend/src/modules/planning/
├── planning.routes.ts               # Module entry exports & simulation provider contract
├── networkReference.port.ts         # Port isolating planning from Dev 2 (Network module)
├── simulationPayload.service.ts     # Read-only provider consumed by Dev 4 (Simulation engine)
├── dbErrors.ts                      # PostgreSQL constraint -> AppError translator
├── projects/
│   ├── projects.routes.ts
│   ├── projects.controller.ts
│   ├── projects.service.ts          # Atomic project + baseline transaction
│   └── projects.repository.ts
├── scenarios/
│   ├── scenarios.routes.ts
│   ├── scenarios.controller.ts
│   ├── scenarios.service.ts         # Baseline & archive guards, versioning, project scoping
│   └── scenarios.repository.ts
├── interventions/
│   ├── interventions.routes.ts
│   ├── interventions.controller.ts
│   ├── interventions.service.ts     # Config validation, network ref check, version bump
│   └── interventions.repository.ts
├── schemas/
│   ├── project.schema.ts
│   ├── scenario.schema.ts
│   └── intervention.schema.ts
├── validators/
│   ├── project.validator.ts
│   ├── scenario.validator.ts
│   └── intervention.validator.ts
└── types/
    └── planning.types.ts
```

---

## 2. Database Models & Integrity Constraints

Defined in `backend/src/db/schema/planning.ts` and migrated via `backend/drizzle/0002_planning_module.sql`:

| Table | Key Columns | Constraints & Indexes |
|---|---|---|
| `planning_projects` | `id (UUID)`, `code (unique)`, `name`, `description`, `city_id (FK -> cities)`, `owner_id (FK -> users)`, `locality`, `study_area`, `authority`, `status`, `review_stage`, `tags (JSONB)`, `created_at`, `updated_at` | `ON DELETE RESTRICT` on `cities`; indexes on `city_id`, `status`, `review_stage`. |
| `scenarios` | `id (UUID)`, `project_id (FK -> planning_projects)`, `name`, `description`, `is_baseline`, `is_active`, `status (draft\|ready\|simulated\|archived)`, `version (int >= 1)`, `created_by_id`, `created_at`, `updated_at` | `ON DELETE CASCADE` from project; **partial unique index `uq_scenarios_one_baseline_per_project ON scenarios (project_id) WHERE is_baseline = TRUE`** guarantees at most one baseline per project at DB level. |
| `interventions` | `id (UUID)`, `scenario_id (FK -> scenarios)`, `target_type (road\|intersection)`, `road_id (FK -> roads)`, `intersection_id (FK -> intersections)`, `target_name`, `type`, `label`, `summary`, `enabled`, `estimated_cost_inr_lakhs`, `config (JSONB)`, `created_at`, `updated_at` | `ON DELETE CASCADE` from scenario; **PostgreSQL trigger `trg_prevent_baseline_interventions`** blocks any insert/update attaching an intervention to a baseline scenario even via direct SQL. |

---

## 3. Automatic Baseline Scenario & Atomic Rollback

When `POST /api/v1/projects` is called:
1. `ProjectsService.createProject()` validates that `cityId` exists via `INetworkReferencePort`.
2. Inside a **single PostgreSQL transaction** (`db.transaction`), it inserts the `planning_projects` row and immediately inserts one `scenarios` row with `isBaseline = true`, `status = 'ready'`, `version = 1`, and zero interventions.
3. If baseline creation fails for any reason, PostgreSQL rolls back the entire transaction so no project can ever exist without its baseline scenario.
4. Attempting to create a manual baseline scenario is blocked at three layers: Zod schema (`isBaseline: z.literal(false)`), service logic, and the PostgreSQL partial unique index.

---

## 4. Scenario Versioning Approach

Every scenario starts at `version = 1`. To guarantee simulation reproducibility for Workstream 4:
- Any metadata update (`PATCH /api/v1/scenarios/:scenarioId`) atomically increments `version = version + 1`.
- Any intervention create, update, or delete (`POST`, `PATCH`, `DELETE`) executes in a DB transaction that mutates `interventions` **and** increments `scenarios.version = version + 1` together.
- `SimulationInput` includes `scenarioVersion`, allowing `simulations` and `simulation_results` to bind results to the exact scenario revision simulated.

---

## 5. Business Rules

- **Baseline Protection**: Baseline scenarios cannot be deleted (`409 CONFLICT`), archived (`409 CONFLICT`), or assigned proposed interventions (`409 CONFLICT` + DB trigger).
- **Archived Lock**: Once a proposed scenario has `status = 'archived'`, all metadata edits and intervention creates/updates/deletes are rejected (`409 CONFLICT`).
- **Project Scoping**: Accessing a scenario via `/api/v1/projects/:projectId/scenarios/:scenarioId` or passing a mismatched `projectId` when creating an intervention is rejected (`404` / `409`).
- **Intervention Type Validation**: Discriminated Zod union validates exact required fields for `bus_lane`, `road_closure`, `one_way_conversion`, and `signal_timing`. Referenced `roadId` / `intersectionId` are checked against `INetworkReferencePort` within the project's city.

---

## 6. Implemented API Endpoints (`/api/v1`)

### Projects
- `POST /api/v1/projects` — Create project + automatic baseline scenario (`201`)
- `GET /api/v1/projects?cityId=&status=&reviewStage=&search=&limit=&offset=` — Paginated list (`200`)
- `GET /api/v1/projects/:projectId` — Retrieve project with baseline & scenarios (`200`)
- `PATCH /api/v1/projects/:projectId` — Update project metadata/status (`200`)
- `DELETE /api/v1/projects/:projectId` — Delete project and cascade scenarios/interventions (`200`)

### Scenarios
- `POST /api/v1/projects/:projectId/scenarios` — Create proposed scenario (`201`)
- `GET /api/v1/projects/:projectId/scenarios?status=&isBaseline=&limit=&offset=` — List project scenarios (`200`)
- `GET /api/v1/projects/:projectId/scenarios/:scenarioId` — Project-scoped scenario retrieval (`200`)
- `GET /api/v1/projects/:projectId/baseline` — Retrieve project baseline scenario (`200`)
- `GET /api/v1/scenarios/:scenarioId` — Retrieve scenario with its interventions (`200`)
- `PATCH /api/v1/scenarios/:scenarioId` — Update scenario & bump version (`200`)
- `DELETE /api/v1/scenarios/:scenarioId` — Delete proposed scenario (`200`; `409` on baseline)
- `GET /api/v1/scenarios/:scenarioId/simulation-input?timeOfDayMinutes=570` — Structured simulation package (`200`)

### Interventions
- `POST /api/v1/scenarios/:scenarioId/interventions` — Add intervention & bump scenario version (`201`)
- `GET /api/v1/scenarios/:scenarioId/interventions?type=&enabled=&limit=&offset=` — List scenario interventions (`200`)
- `GET /api/v1/interventions/:interventionId` — Retrieve single intervention (`200`)
- `PATCH /api/v1/interventions/:interventionId` — Update intervention & bump scenario version (`200`)
- `DELETE /api/v1/interventions/:interventionId` — Delete intervention & bump scenario version (`200`)

### Request / Response Examples

**Create Project (`POST /api/v1/projects`)**
```json
{
  "name": "Hyderabad — HITEC City Bus Priority",
  "description": "Dedicated TGSRTC bus lanes and Cyber Towers signal retiming",
  "cityId": "11111111-1111-4111-8111-111111111101",
  "studyArea": "HITEC City – Madhapur – Gachibowli",
  "locality": "Madhapur, Hyderabad",
  "authority": "GHMC · HMDA · Hyderabad Traffic Police",
  "tags": ["Bus Priority", "Signal TSP"]
}
```

**Add Bus Lane Intervention (`POST /api/v1/scenarios/:scenarioId/interventions`)**
```json
{
  "type": "bus_lane",
  "label": "TGSRTC 24h Bus Priority Lane",
  "estimatedCostInrLakhs": 185,
  "config": {
    "roadId": "33333333-3333-4333-8333-333333333333",
    "direction": "bidirectional",
    "lanesAffected": 1,
    "laneAllocation": "dedicated_24h",
    "enabled": true
  }
}
```

**Add Signal Timing Intervention (`POST /api/v1/scenarios/:scenarioId/interventions`)**
```json
{
  "type": "signal_timing",
  "label": "Cyber Towers Signal Retiming",
  "estimatedCostInrLakhs": 52,
  "config": {
    "intersectionId": "44444444-4444-4444-8444-444444444444",
    "phases": [
      {
        "phaseName": "HITEC Main Through",
        "approachIds": ["north", "south"],
        "greenDurationSec": 50,
        "yellowDurationSec": 4,
        "redDurationSec": 41
      }
    ],
    "greenDurationSec": 50,
    "yellowDurationSec": 4,
    "redDurationSec": 41,
    "transitSignalPriority": true
  }
}
```

---

## 7. Consuming Scenario Data from the Simulation Engine (Developer 4)

Import `planningSimulationProvider` (or the `IPlanningSimulationProvider` interface) directly from `backend/src/modules/planning/planning.routes.ts` — **do not query `planning_projects`, `scenarios`, or `interventions` directly**:

```ts
import { planningSimulationProvider } from '../planning/planning.routes.js';

const pkg = await planningSimulationProvider.getSimulationPackage(scenarioId, 570);
// pkg.project                   -> { id, code, name, cityId, locality, studyArea, authority }
// pkg.scenario                  -> { id, name, isBaseline, status, version, updatedAt }
// pkg.baselineScenarioId        -> UUID of the project's baseline scenario
// pkg.referencedRoadIds         -> Deduplicated road UUIDs touched by enabled interventions
// pkg.referencedIntersectionIds -> Deduplicated intersection UUIDs touched by enabled interventions
// pkg.simulationInput           -> Typed SimulationInput ready for the solver (with scenarioVersion)
```
