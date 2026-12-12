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
  uniqueIndex,
} from 'drizzle-orm/pg-core';
import { sql } from 'drizzle-orm';
import { cities, intersections, roads, users } from './core.js';
import type { InterventionConfig } from '../../types/simulation.js';

export const planningProjects = pgTable(
  'planning_projects',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    code: varchar('code', { length: 48 }).notNull().unique(),
    name: varchar('name', { length: 240 }).notNull(),
    description: text('description').notNull().default(''),
    interventionSummary: varchar('intervention_summary', { length: 280 })
      .notNull()
      .default(''),
    cityId: uuid('city_id')
      .notNull()
      .references(() => cities.id, { onDelete: 'restrict' }),
    ownerId: uuid('owner_id').references(() => users.id, { onDelete: 'set null' }),
    locality: varchar('locality', { length: 180 }).notNull(),
    studyArea: varchar('study_area', { length: 240 }).notNull().default(''),
    authority: varchar('authority', { length: 220 }).notNull(),
    status: varchar('status', { length: 32 }).notNull().default('draft'),
    reviewStage: varchar('review_stage', { length: 40 }).notNull().default('draft'),
    tags: jsonb('tags').$type<string[]>().notNull().default([]),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_planning_projects_city_id').on(table.cityId),
    index('idx_planning_projects_status').on(table.status),
    index('idx_planning_projects_review_stage').on(table.reviewStage),
  ]
);

export const scenarios = pgTable(
  'scenarios',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    projectId: uuid('project_id')
      .notNull()
      .references(() => planningProjects.id, { onDelete: 'cascade' }),
    name: varchar('name', { length: 200 }).notNull(),
    description: text('description').notNull().default(''),
    isBaseline: boolean('is_baseline').notNull().default(false),
    isActive: boolean('is_active').notNull().default(false),
    status: varchar('status', { length: 32 }).notNull().default('draft'),
    version: integer('version').notNull().default(1),
    createdById: uuid('created_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_scenarios_project_id').on(table.projectId),
    index('idx_scenarios_status').on(table.status),
    uniqueIndex('uq_scenarios_one_baseline_per_project')
      .on(table.projectId)
      .where(sql`${table.isBaseline} = true`),
  ]
);

export const interventions = pgTable(
  'interventions',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    scenarioId: uuid('scenario_id')
      .notNull()
      .references(() => scenarios.id, { onDelete: 'cascade' }),
    targetType: varchar('target_type', { length: 24 }).notNull(), // 'road' | 'intersection'
    roadId: uuid('road_id').references(() => roads.id, { onDelete: 'set null' }),
    intersectionId: uuid('intersection_id').references(() => intersections.id, {
      onDelete: 'set null',
    }),
    targetName: varchar('target_name', { length: 240 }).notNull(),
    type: varchar('type', { length: 48 }).notNull(),
    label: varchar('label', { length: 180 }).notNull(),
    summary: text('summary').notNull().default(''),
    enabled: boolean('enabled').notNull().default(true),
    estimatedCostInrLakhs: doublePrecision('estimated_cost_inr_lakhs')
      .notNull()
      .default(0),
    config: jsonb('config').$type<InterventionConfig>().notNull(),
    createdById: uuid('created_by_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    index('idx_interventions_scenario_id').on(table.scenarioId),
    index('idx_interventions_type').on(table.type),
    index('idx_interventions_road_id').on(table.roadId),
    index('idx_interventions_intersection_id').on(table.intersectionId),
  ]
);
