import {
  pgTable,
  uuid,
  varchar,
  text,
  boolean,
  integer,
  doublePrecision,
  jsonb,
  timestamp,
  index,
} from 'drizzle-orm/pg-core';
import { users } from './core.js';
import { planningProjects, scenarios } from './planning.js';
import type {
  AssessmentSummaryReport,
  CapexEstimate,
  HourlyTrafficPoint,
  JunctionImpact,
  NetworkImpactSummary,
  RoadImpact,
  SimulationAssumptionsMetadata,
  SimulationInput,
  TrafficMetrics,
} from '../../types/simulation.js';
import type { TrafficFlow } from '../../types/network.js';

export const simulations = pgTable(
  'simulations',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => planningProjects.id, { onDelete: 'cascade' }),
    scenarioId: uuid('scenario_id')
      .notNull()
      .references(() => scenarios.id, { onDelete: 'cascade' }),
    triggeredById: uuid('triggered_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    engineVersion: varchar('engine_version', { length: 80 })
      .notNull()
      .default('gridlock-bpr-v0.1'),
    status: varchar('status', { length: 32 }).notNull().default('queued'),
    progress: integer('progress').notNull().default(0),
    currentPhase: varchar('current_phase', { length: 200 }).notNull().default('Queued'),
    timeOfDayMinutes: integer('time_of_day_minutes').notNull().default(570),
    inputConfig: jsonb('input_config').$type<SimulationInput>(),
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    elapsedMs: integer('elapsed_ms'),
    errorMessage: text('error_message'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_simulations_project_id').on(table.projectId),
    index('idx_simulations_scenario_id').on(table.scenarioId),
    index('idx_simulations_status').on(table.status),
  ]
);

export const simulationResults = pgTable(
  'simulation_results',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    simulationId: uuid('simulation_id')
      .notNull()
      .references(() => simulations.id, { onDelete: 'cascade' }),
    scenarioId: uuid('scenario_id')
      .notNull()
      .references(() => scenarios.id, { onDelete: 'cascade' }),
    timeOfDayMinutes: integer('time_of_day_minutes').notNull().default(570),
    roadFlows: jsonb('road_flows').$type<Record<string, TrafficFlow>>().notNull(),
    aggregateMetrics: jsonb('aggregate_metrics').$type<TrafficMetrics>().notNull(),
    hourlySeries: jsonb('hourly_series').$type<HourlyTrafficPoint[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_simulation_results_simulation_id').on(table.simulationId),
    index('idx_simulation_results_scenario_id').on(table.scenarioId),
  ]
);

export const impactAssessments = pgTable(
  'impact_assessments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id').references(() => planningProjects.id, {
      onDelete: 'cascade',
    }),
    simulationId: uuid('simulation_id')
      .notNull()
      .references(() => simulations.id, { onDelete: 'cascade' }),
    scenarioId: uuid('scenario_id')
      .notNull()
      .references(() => scenarios.id, { onDelete: 'cascade' }),
    baselineScenarioId: uuid('baseline_scenario_id').references(() => scenarios.id, {
      onDelete: 'cascade',
    }),
    proposedScenarioId: uuid('proposed_scenario_id').references(() => scenarios.id, {
      onDelete: 'cascade',
    }),
    baselineSimulationId: uuid('baseline_simulation_id').references(() => simulations.id, {
      onDelete: 'cascade',
    }),
    proposedSimulationId: uuid('proposed_simulation_id').references(() => simulations.id, {
      onDelete: 'cascade',
    }),
    baselineResultId: uuid('baseline_result_id').references(() => simulationResults.id, {
      onDelete: 'cascade',
    }),
    proposedResultId: uuid('proposed_result_id').references(() => simulationResults.id, {
      onDelete: 'cascade',
    }),
    status: varchar('status', { length: 32 }).notNull().default('completed'),
    assessmentVersion: integer('assessment_version').notNull().default(1),
    simulationAssumptions: jsonb('simulation_assumptions')
      .$type<SimulationAssumptionsMetadata>()
      .notNull(),
    baselineMetrics: jsonb('baseline_metrics').$type<TrafficMetrics>().notNull(),
    modifiedMetrics: jsonb('modified_metrics').$type<TrafficMetrics>().notNull(),
    networkImpact: jsonb('network_impact').$type<NetworkImpactSummary>().notNull(),
    roadImpacts: jsonb('road_impacts').$type<RoadImpact[]>().notNull().default([]),
    junctionImpacts: jsonb('junction_impacts').$type<JunctionImpact[]>().notNull().default([]),
    capexEstimate: jsonb('capex_estimate').$type<CapexEstimate>().notNull(),
    summaryReport: jsonb('summary_report').$type<AssessmentSummaryReport>().notNull(),
    positiveFindings: jsonb('positive_findings').$type<string[]>().notNull().default([]),
    spilloverRisks: jsonb('spillover_risks').$type<string[]>().notNull().default([]),
    recommendedMitigations: jsonb('recommended_mitigations')
      .$type<string[]>()
      .notNull()
      .default([]),
    dataLimitations: jsonb('data_limitations').$type<string[]>().notNull().default([]),
    estimatedCapexInrCrore: doublePrecision('estimated_capex_inr_crore')
      .notNull()
      .default(0),
    assessedAt: timestamp('assessed_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_impact_assessments_project_id').on(table.projectId),
    index('idx_impact_assessments_simulation_id').on(table.simulationId),
    index('idx_impact_assessments_scenario_id').on(table.scenarioId),
    index('idx_impact_assessments_baseline_sim_id').on(table.baselineSimulationId),
    index('idx_impact_assessments_proposed_sim_id').on(table.proposedSimulationId),
  ]
);

export const planningReports = pgTable(
  'planning_reports',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => planningProjects.id, { onDelete: 'cascade' }),
    assessmentId: uuid('assessment_id').references(() => impactAssessments.id, {
      onDelete: 'set null',
    }),
    generatedById: uuid('generated_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    title: varchar('title', { length: 240 }).notNull(),
    format: varchar('format', { length: 24 }).notNull().default('json'),
    status: varchar('status', { length: 32 }).notNull().default('completed'),
    reportVersion: integer('report_version').notNull().default(1),
    schemaVersion: varchar('schema_version', { length: 32 }).notNull().default('1.0.0'),
    mimeType: varchar('mime_type', { length: 100 }).notNull().default('application/json'),
    fileName: varchar('file_name', { length: 255 }),
    byteSize: integer('byte_size').notNull().default(0),
    summary: text('summary').notNull().default(''),
    payload: jsonb('payload').$type<Record<string, unknown>>(),
    storagePath: text('storage_path'),
    storageUrl: text('storage_url'),
    capexAssumptionVersion: varchar('capex_assumption_version', { length: 48 }),
    generatedAt: timestamp('generated_at', { withTimezone: true }).defaultNow().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_planning_reports_project_id').on(table.projectId),
    index('idx_planning_reports_assessment_id').on(table.assessmentId),
    index('idx_planning_reports_status').on(table.status),
  ]
);

export const capexAssumptions = pgTable(
  'capex_assumptions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    version: varchar('version', { length: 48 }).notNull().unique(),
    currency: varchar('currency', { length: 8 }).notNull().default('INR'),
    description: text('description').notNull(),
    isDefault: boolean('is_default').notNull().default(false),
    unitCosts: jsonb('unit_costs').$type<Record<string, unknown>>().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index('idx_capex_assumptions_default').on(table.isDefault)]
);
