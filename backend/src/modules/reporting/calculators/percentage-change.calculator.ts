import type {
  MetricChangeInterpretation,
  MetricComparison,
  MetricDirection,
} from '../../../types/simulation.js';

export function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

export function roundTo(value: number, decimals = 2): number {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

export function computeAbsoluteChange(
  baseline: number | null | undefined,
  proposed: number | null | undefined,
  decimals = 2
): number | null {
  if (!isFiniteNumber(baseline) || !isFiniteNumber(proposed)) {
    return null;
  }
  return roundTo(proposed - baseline, decimals);
}

/**
 * Computes ((proposed - baseline) / |baseline|) * 100 safely.
 * Returns null when baseline is zero, null, undefined, or non-finite.
 */
export function computePercentageChange(
  baseline: number | null | undefined,
  proposed: number | null | undefined,
  decimals = 2
): number | null {
  if (!isFiniteNumber(baseline) || !isFiniteNumber(proposed)) {
    return null;
  }
  if (baseline === 0) {
    return null;
  }
  return roundTo(((proposed - baseline) / Math.abs(baseline)) * 100, decimals);
}

export function interpretMetricChange(
  direction: MetricDirection,
  baseline: number | null | undefined,
  proposed: number | null | undefined,
  percentageChange: number | null,
  negligiblePctThreshold = 1.0,
  negligibleAbsThreshold = 0.01
): MetricChangeInterpretation {
  if (!isFiniteNumber(baseline) || !isFiniteNumber(proposed)) {
    return 'unavailable';
  }

  const diff = proposed - baseline;
  if (Math.abs(diff) <= negligibleAbsThreshold) {
    return 'negligible';
  }

  if (percentageChange !== null && Math.abs(percentageChange) < negligiblePctThreshold) {
    return 'negligible';
  }

  if (direction === 'context_dependent') {
    return 'neutral';
  }

  if (direction === 'lower_is_better') {
    return diff < 0 ? 'improvement' : 'deterioration';
  }

  // higher_is_better
  return diff > 0 ? 'improvement' : 'deterioration';
}

export interface BuildMetricComparisonParams {
  key: string;
  label: string;
  unit: string;
  direction: MetricDirection;
  baselineValue: number | null | undefined;
  proposedValue: number | null | undefined;
  decimals?: number;
  negligiblePctThreshold?: number;
  negligibleAbsThreshold?: number;
  note?: string;
}

export function buildMetricComparison(
  params: BuildMetricComparisonParams
): MetricComparison {
  const decimals = params.decimals ?? 2;
  const baselineValue = isFiniteNumber(params.baselineValue)
    ? roundTo(params.baselineValue, decimals)
    : null;
  const proposedValue = isFiniteNumber(params.proposedValue)
    ? roundTo(params.proposedValue, decimals)
    : null;
  const absoluteChange = computeAbsoluteChange(baselineValue, proposedValue, decimals);
  const percentageChange = computePercentageChange(baselineValue, proposedValue, 2);
  const interpretation = interpretMetricChange(
    params.direction,
    baselineValue,
    proposedValue,
    percentageChange,
    params.negligiblePctThreshold ?? 1.0,
    params.negligibleAbsThreshold ?? 0.01
  );

  let note = params.note;
  if (baselineValue === 0 && proposedValue !== null && proposedValue !== 0 && !note) {
    note = 'Percentage change unavailable because baseline value is 0.';
  }

  return {
    key: params.key,
    label: params.label,
    unit: params.unit,
    direction: params.direction,
    baselineValue,
    proposedValue,
    absoluteChange,
    percentageChange,
    interpretation,
    ...(note ? { note } : {}),
  };
}
