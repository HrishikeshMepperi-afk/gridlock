import type { GeoJsonPoint, GeoJsonPolygon } from './network.js';
import type { Scenario } from './simulation.js';

export type UserRole =
  | 'planner'
  | 'traffic_engineer'
  | 'police_reviewer'
  | 'authority_approver'
  | 'consultant'
  | 'admin';

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  agency: string;
}

export interface CitySummary {
  id: string;
  slug: string;
  name: string;
  state: string;
  country: string;
  authorityLabel: string;
  availability: 'available' | 'sample';
  centerPoint: GeoJsonPoint;
  boundary?: GeoJsonPolygon | null;
  defaultZoom: number;
  mappedRoadSegments: number;
}

export type ProjectStatus = 'draft' | 'ready' | 'in_progress' | 'completed';

export type ReviewStage =
  | 'draft'
  | 'technical_review'
  | 'authority_review'
  | 'approved'
  | 'revision_requested';

export interface PlanningProject {
  id: string;
  code: string;
  name: string;
  description: string;
  interventionSummary: string;
  cityId: string;
  ownerId: string | null;
  locality: string;
  studyArea: string;
  authority: string;
  status: ProjectStatus;
  reviewStage: ReviewStage;
  tags: string[];
  baselineScenario?: Scenario;
  scenarios?: Scenario[];
  createdAt: string;
  updatedAt: string;
}

export type ReportFormat = 'json' | 'pdf' | 'geojson' | 'csv';
export type ReportStatus = 'generating' | 'completed' | 'failed';

export interface PlanningReport {
  id: string;
  projectId: string;
  assessmentId: string | null;
  generatedById: string | null;
  title: string;
  format: ReportFormat;
  status: ReportStatus;
  reportVersion: number;
  schemaVersion: string;
  mimeType: string;
  fileName: string | null;
  byteSize: number;
  summary: string;
  storageUrl: string | null;
  capexAssumptionVersion: string | null;
  generatedAt: string;
  createdAt: string;
  updatedAt: string;
}
