import type { CongestionLevel, LevelOfService, RoadType } from '../types/traffic';
import type { ReviewStage } from '../types/project';

export function formatTimeOfDay(minutesFromMidnight: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(minutesFromMidnight)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function formatTimePeriodLabel(minutesFromMidnight: number): string {
  const hour = minutesFromMidnight / 60;
  if (hour >= 8 && hour < 11) return 'AM Peak (IST)';
  if (hour >= 11 && hour < 16.5) return 'Midday (IST)';
  if (hour >= 16.5 && hour < 20.5) return 'PM Peak (IST)';
  if (hour >= 20.5) return 'Evening (IST)';
  return 'Early AM (IST)';
}

export function formatIndianDate(date: Date): string {
  const months = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ];
  const dd = String(date.getDate()).padStart(2, '0');
  const mmm = months[date.getMonth()];
  const yyyy = date.getFullYear();
  return `${dd} ${mmm} ${yyyy}`;
}

export function formatIndianDateTimeIst(date: Date): string {
  const d = formatIndianDate(date);
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  return `${d}, ${hh}:${mm} IST`;
}

export function formatNumber(value: number, decimals = 0): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatInrCrore(crore: number): string {
  return `₹${crore.toFixed(1)} Cr`;
}

export function formatInrLakhs(lakhs: number): string {
  if (lakhs >= 100) {
    return `₹${(lakhs / 100).toFixed(2)} Cr`;
  }
  return `₹${Math.round(lakhs)} L`;
}

export function formatDelta(value: number, suffix = '%', decimals = 1): string {
  const sign = value > 0 ? '+' : '';
  return `${sign}${value.toFixed(decimals)}${suffix}`;
}

export function truncateLabel(text: string, maxLength = 30): string {
  const trimmed = text.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

export function formatRoadType(type: RoadType): string {
  switch (type) {
    case 'arterial':
      return 'Arterial Road';
    case 'ring_road':
      return 'Ring Road / ORR';
    case 'boulevard':
      return 'Major Corridor';
    case 'flyover':
      return 'Flyover / Elevated';
    case 'collector':
      return 'Collector Street';
    case 'transit_corridor':
      return 'Transit Corridor';
    case 'local':
      return 'Local Street';
  }
}

export function getThemeColor(token: string): string {
  if (typeof window === 'undefined') return '';
  return getComputedStyle(document.documentElement)
    .getPropertyValue(token)
    .trim();
}

export function getCongestionColor(level: CongestionLevel): string {
  switch (level) {
    case 'low':
      return getThemeColor('--color-flow-free');
    case 'medium':
      return getThemeColor('--color-flow-moderate');
    case 'high':
      return getThemeColor('--color-flow-congested');
    case 'severe':
      return getThemeColor('--color-flow-severe');
    case 'closed':
      return getThemeColor('--color-flow-closed');
  }
}

export function getCongestionLabel(level: CongestionLevel): string {
  switch (level) {
    case 'low':
      return 'Free flow';
    case 'medium':
      return 'Moderate';
    case 'high':
      return 'Heavy';
    case 'severe':
      return 'Gridlock';
    case 'closed':
      return 'Restricted';
  }
}

export function getCongestionLevel(score: number, isClosed = false): CongestionLevel {
  if (isClosed) return 'closed';
  if (score < 0.45) return 'low';
  if (score < 0.72) return 'medium';
  if (score < 0.9) return 'high';
  return 'severe';
}

export function getLevelOfService(vcRatio: number, isClosed = false): LevelOfService {
  if (isClosed) return 'A';
  if (vcRatio < 0.35) return 'A';
  if (vcRatio < 0.55) return 'B';
  if (vcRatio < 0.72) return 'C';
  if (vcRatio < 0.85) return 'D';
  if (vcRatio < 0.96) return 'E';
  return 'F';
}

export function formatReviewStage(stage: ReviewStage): {
  label: string;
  color: string;
} {
  switch (stage) {
    case 'draft':
      return { label: 'Draft', color: getThemeColor('--color-text-secondary') };
    case 'technical_review':
      return { label: 'Technical review', color: getThemeColor('--color-accent') };
    case 'authority_review':
      return { label: 'Authority review', color: getThemeColor('--color-flow-moderate') };
    case 'approved':
      return { label: 'Approved', color: getThemeColor('--color-flow-free') };
    case 'revision_requested':
      return { label: 'Revision requested', color: getThemeColor('--color-flow-congested') };
  }
}
