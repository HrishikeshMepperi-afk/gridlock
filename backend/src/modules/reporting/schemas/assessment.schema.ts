import { z } from 'zod';
import { paginationQuerySchema } from '../../../schemas/common.js';

export const projectIdParamSchema = z.object({
  projectId: z.string().uuid('projectId must be a valid UUID'),
});

export const assessmentIdParamSchema = z.object({
  assessmentId: z.string().uuid('assessmentId must be a valid UUID'),
});

const positiveNumber = z.number().positive().finite();

const customUnitCostsSchema = z
  .object({
    version: z.string().trim().min(2).max(48).optional(),
    description: z.string().trim().min(5).max(500).optional(),
    lowMultiplier: z.number().min(0.3).max(1.0).optional(),
    highMultiplier: z.number().min(1.0).max(2.5).optional(),
    annualOpexPctOfCapex: z.number().min(0).max(0.5).optional(),
    busLane: z
      .object({
        thermoplasticMarkingPerKmInr: positiveNumber.optional(),
        signageAndGantryPerKmInr: positiveNumber.optional(),
        laneSeparatorPerKmInr: positiveNumber.optional(),
        junctionModificationPerKmInr: positiveNumber.optional(),
        civilRehabilitationPerKmInr: positiveNumber.optional(),
      })
      .optional(),
    roadClosure: z
      .object({
        signageSetInr: positiveNumber.optional(),
        removableBarriersPerUnitInr: positiveNumber.optional(),
        defaultBarrierCount: z.number().int().min(1).max(200).optional(),
        accessModificationLumpSumInr: positiveNumber.optional(),
        trafficManagementPlanInr: positiveNumber.optional(),
      })
      .optional(),
    oneWayConversion: z
      .object({
        regulatorySignagePerKmInr: positiveNumber.optional(),
        laneMarkingPerKmInr: positiveNumber.optional(),
        junctionChannelizationPerKmInr: positiveNumber.optional(),
        trafficManagementLumpSumInr: positiveNumber.optional(),
      })
      .optional(),
    signalTiming: z
      .object({
        controllerUpgradeInr: positiveNumber.optional(),
        signalHeadHardwareInr: positiveNumber.optional(),
        tspTransponderHardwareInr: positiveNumber.optional(),
        installationAndConfigInr: positiveNumber.optional(),
        testingAndCommissioningInr: positiveNumber.optional(),
      })
      .optional(),
  })
  .optional();

export const generateAssessmentBodySchema = z
  .object({
    baselineScenarioId: z.string().uuid('baselineScenarioId must be a valid UUID'),
    proposedScenarioId: z.string().uuid('proposedScenarioId must be a valid UUID'),
    baselineSimulationId: z.string().uuid('baselineSimulationId must be a valid UUID'),
    proposedSimulationId: z.string().uuid('proposedSimulationId must be a valid UUID'),
    capexAssumptionVersion: z.string().trim().min(2).max(48).optional(),
    customUnitCosts: customUnitCostsSchema,
  })
  .refine((d) => d.baselineScenarioId !== d.proposedScenarioId, {
    message: 'baselineScenarioId and proposedScenarioId must refer to different scenarios',
    path: ['proposedScenarioId'],
  })
  .refine((d) => d.baselineSimulationId !== d.proposedSimulationId, {
    message:
      'baselineSimulationId and proposedSimulationId must refer to different simulation runs',
    path: ['proposedSimulationId'],
  });

export const listAssessmentsQuerySchema = paginationQuerySchema.extend({
  proposedScenarioId: z.string().uuid().optional(),
});

export type GenerateAssessmentBody = z.infer<typeof generateAssessmentBodySchema>;
export type ListAssessmentsQuery = z.infer<typeof listAssessmentsQuerySchema>;
