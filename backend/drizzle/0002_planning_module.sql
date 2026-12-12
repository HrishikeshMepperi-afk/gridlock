-- Migration 0002: Planning Module Extensions & Database-Level Invariants
-- Adds study_area to planning_projects, status + version + single-baseline partial unique index to scenarios,
-- and a PostgreSQL trigger preventing interventions on baseline scenarios.

ALTER TABLE planning_projects
  ADD COLUMN IF NOT EXISTS study_area VARCHAR(240) NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_planning_projects_status
  ON planning_projects (status);

ALTER TABLE scenarios
  ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'draft',
  ADD COLUMN IF NOT EXISTS version INTEGER NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_scenarios_status'
  ) THEN
    ALTER TABLE scenarios
      ADD CONSTRAINT chk_scenarios_status
      CHECK (status IN ('draft', 'ready', 'simulated', 'archived'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'chk_scenarios_version_positive'
  ) THEN
    ALTER TABLE scenarios
      ADD CONSTRAINT chk_scenarios_version_positive
      CHECK (version >= 1);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_scenarios_status
  ON scenarios (status);

-- Enforce at most ONE baseline scenario per planning project at the database level
CREATE UNIQUE INDEX IF NOT EXISTS uq_scenarios_one_baseline_per_project
  ON scenarios (project_id)
  WHERE is_baseline = TRUE;

CREATE INDEX IF NOT EXISTS idx_interventions_type
  ON interventions (type);

-- Database-level guard: baseline scenarios can NEVER contain proposed interventions
CREATE OR REPLACE FUNCTION gridlock_prevent_baseline_interventions()
RETURNS TRIGGER AS $$
DECLARE
  target_is_baseline BOOLEAN;
BEGIN
  SELECT is_baseline INTO target_is_baseline
  FROM scenarios
  WHERE id = NEW.scenario_id;

  IF target_is_baseline IS TRUE THEN
    RAISE EXCEPTION 'Baseline scenarios cannot contain proposed interventions (scenario_id=%)', NEW.scenario_id
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_prevent_baseline_interventions ON interventions;
CREATE TRIGGER trg_prevent_baseline_interventions
  BEFORE INSERT OR UPDATE OF scenario_id ON interventions
  FOR EACH ROW
  EXECUTE FUNCTION gridlock_prevent_baseline_interventions();
