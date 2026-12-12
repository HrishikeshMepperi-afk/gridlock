-- Gridlock Reporting & Impact Assessment Module Migration
-- Extends impact_assessments and planning_reports additively and adds capex_assumptions.

ALTER TABLE impact_assessments
  ADD COLUMN IF NOT EXISTS project_id UUID REFERENCES planning_projects(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS baseline_scenario_id UUID REFERENCES scenarios(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS proposed_scenario_id UUID REFERENCES scenarios(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS baseline_simulation_id UUID REFERENCES simulations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS proposed_simulation_id UUID REFERENCES simulations(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS baseline_result_id UUID REFERENCES simulation_results(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS proposed_result_id UUID REFERENCES simulation_results(id) ON DELETE CASCADE,
  ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS assessment_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS simulation_assumptions JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS network_impact JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS capex_estimate JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS summary_report JSONB NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS data_limitations JSONB NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS assessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_impact_assessments_project_id
  ON impact_assessments (project_id);
CREATE INDEX IF NOT EXISTS idx_impact_assessments_baseline_sim_id
  ON impact_assessments (baseline_simulation_id);
CREATE INDEX IF NOT EXISTS idx_impact_assessments_proposed_sim_id
  ON impact_assessments (proposed_simulation_id);
CREATE INDEX IF NOT EXISTS idx_impact_assessments_project_assessed
  ON impact_assessments (project_id, assessed_at DESC);

ALTER TABLE planning_reports
  ADD COLUMN IF NOT EXISTS status VARCHAR(32) NOT NULL DEFAULT 'completed',
  ADD COLUMN IF NOT EXISTS report_version INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS schema_version VARCHAR(32) NOT NULL DEFAULT '1.0.0',
  ADD COLUMN IF NOT EXISTS mime_type VARCHAR(100) NOT NULL DEFAULT 'application/json',
  ADD COLUMN IF NOT EXISTS file_name VARCHAR(255),
  ADD COLUMN IF NOT EXISTS byte_size INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS storage_path TEXT,
  ADD COLUMN IF NOT EXISTS capex_assumption_version VARCHAR(48),
  ADD COLUMN IF NOT EXISTS generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

CREATE INDEX IF NOT EXISTS idx_planning_reports_project_created
  ON planning_reports (project_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_planning_reports_status
  ON planning_reports (status);

CREATE TABLE IF NOT EXISTS capex_assumptions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  version VARCHAR(48) NOT NULL UNIQUE,
  currency VARCHAR(8) NOT NULL DEFAULT 'INR',
  description TEXT NOT NULL,
  is_default BOOLEAN NOT NULL DEFAULT FALSE,
  unit_costs JSONB NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_capex_assumptions_default
  ON capex_assumptions (is_default);
