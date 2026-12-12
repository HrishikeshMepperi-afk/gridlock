import { describe, it, expect } from 'vitest';
import {
  validateCreateIntervention,
  validateInterventionConfigForType,
} from '../src/modules/planning/validators/intervention.validator.js';
import { validateCreateScenario } from '../src/modules/planning/validators/scenario.validator.js';
import { validateUpdateProject } from '../src/modules/planning/validators/project.validator.js';
import { ValidationError } from '../src/utils/errors.js';

const ROAD_UUID = '11111111-1111-4111-8111-111111111111';
const INTERSECTION_UUID = '22222222-2222-4222-8222-222222222222';

describe('Planning Module Zod Validators (Unit)', () => {
  it('validates all four supported Indian intervention types cleanly', () => {
    const busLane = validateCreateIntervention({
      type: 'bus_lane',
      label: 'HITEC City Dedicated Bus Lane',
      config: {
        roadId: ROAD_UUID,
        direction: 'bidirectional',
        lanesAffected: 1,
        laneAllocation: 'dedicated_24h',
        enabled: true,
      },
    });
    expect(busLane.type).toBe('bus_lane');

    const closure = validateCreateIntervention({
      type: 'road_closure',
      label: 'Pedestrian Plaza Trial',
      config: {
        roadId: ROAD_UUID,
        closureStatus: 'pedestrian_only',
        reason: 'Weekend pedestrianization near metro station',
      },
    });
    expect(closure.type).toBe('road_closure');

    const oneWay = validateCreateIntervention({
      type: 'one_way_conversion',
      label: 'Madhapur Feeder One-Way',
      config: {
        roadId: ROAD_UUID,
        newDirection: 'eastbound',
        previousDirection: 'bidirectional',
      },
    });
    expect(oneWay.type).toBe('one_way_conversion');

    const signal = validateCreateIntervention({
      type: 'signal_timing',
      label: 'Cyber Towers Signal Retiming',
      config: {
        intersectionId: INTERSECTION_UUID,
        phases: [
          {
            phaseName: 'HITEC Main Through',
            approachIds: ['north', 'south'],
            greenDurationSec: 45,
            yellowDurationSec: 4,
            redDurationSec: 46,
          },
        ],
        greenDurationSec: 45,
        yellowDurationSec: 4,
        redDurationSec: 46,
        transitSignalPriority: true,
      },
    });
    expect(signal.type).toBe('signal_timing');
  });

  it('rejects unsupported intervention types and malformed configs', () => {
    expect(() =>
      validateCreateIntervention({
        type: 'teleport_portal',
        label: 'Invalid',
        config: {},
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateCreateIntervention({
        type: 'bus_lane',
        label: 'Invalid Lanes',
        config: {
          roadId: ROAD_UUID,
          direction: 'inbound',
          lanesAffected: 0,
          laneAllocation: 'curbside',
          enabled: true,
        },
      })
    ).toThrow(ValidationError);

    expect(() =>
      validateInterventionConfigForType('signal_timing', {
        intersectionId: INTERSECTION_UUID,
        phases: [],
        greenDurationSec: 40,
        yellowDurationSec: 3,
        redDurationSec: 40,
      })
    ).toThrow(ValidationError);
  });

  it('rejects manual baseline creation via scenario creation DTO', () => {
    expect(() =>
      validateCreateScenario({
        name: 'Duplicate Baseline Attempt',
        isBaseline: true,
      })
    ).toThrow(ValidationError);
  });

  it('rejects empty project update payloads', () => {
    expect(() => validateUpdateProject({})).toThrow(ValidationError);
  });
});
