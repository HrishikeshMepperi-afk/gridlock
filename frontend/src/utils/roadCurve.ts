import type { Coordinate } from '../types/traffic';

/**
 * Computes the quadratic Bezier curve evaluated at t=0..1 where `midHandle`
 * is the exact point on the curve at t=0.5 (if provided).
 */
function sampleQuadraticThroughMidpoint(
  p0: Coordinate,
  p1: Coordinate,
  midPoint: Coordinate,
  steps = 16
): Coordinate[] {
  // For Q(0.5) = 0.25*p0 + 0.5*C + 0.25*p1 = midPoint  =>  C = 2*midPoint - 0.5*(p0 + p1)
  const cx = 2 * midPoint[0] - 0.5 * (p0[0] + p1[0]);
  const cy = 2 * midPoint[1] - 0.5 * (p0[1] + p1[1]);

  const pts: Coordinate[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const inv = 1 - t;
    pts.push([
      inv * inv * p0[0] + 2 * inv * t * cx + t * t * p1[0],
      inv * inv * p0[1] + 2 * inv * t * cy + t * t * p1[1],
    ]);
  }
  return pts;
}

/**
 * Evaluates a Catmull-Rom segment between p1 and p2 given neighbors p0 and p3.
 */
function sampleCatmullRomSegment(
  p0: Coordinate,
  p1: Coordinate,
  p2: Coordinate,
  p3: Coordinate,
  tension = 0.5,
  steps = 16
): Coordinate[] {
  const pts: Coordinate[] = [];
  for (let s = 0; s <= steps; s++) {
    const t = s / steps;
    const t2 = t * t;
    const t3 = t2 * t;

    const m1x = tension * (p2[0] - p0[0]);
    const m1y = tension * (p2[1] - p0[1]);
    const m2x = tension * (p3[0] - p1[0]);
    const m2y = tension * (p3[1] - p1[1]);

    const h00 = 2 * t3 - 3 * t2 + 1;
    const h10 = t3 - 2 * t2 + t;
    const h01 = -2 * t3 + 3 * t2;
    const h11 = t3 - t2;

    pts.push([
      h00 * p1[0] + h10 * m1x + h01 * p2[0] + h11 * m2x,
      h00 * p1[1] + h10 * m1y + h01 * p2[1] + h11 * m2y,
    ]);
  }
  return pts;
}

/**
 * Builds the smooth polyline coordinates for a manually drawn road given:
 * - `anchors`: user-placed vertices [lng, lat]
 * - `bendMidpoints`: optional per-segment dragged handle position (index i = segment i -> i+1)
 * - `smoothness`: 0 = straight segments (unless segment has a dragged bend), 0.5 = smooth road curve
 */
export function buildCurvedRoadCoordinates(
  anchors: Coordinate[],
  bendMidpoints: Record<number, Coordinate>,
  smoothness = 0.5
): Coordinate[] {
  if (anchors.length === 0) return [];
  if (anchors.length === 1) return [anchors[0]];

  const result: Coordinate[] = [];
  const segCount = anchors.length - 1;

  for (let i = 0; i < segCount; i++) {
    const a = anchors[i];
    const b = anchors[i + 1];
    const customMid = bendMidpoints[i];

    let segPts: Coordinate[];
    if (customMid) {
      segPts = sampleQuadraticThroughMidpoint(a, b, customMid, 16);
    } else if (smoothness > 0.02 && anchors.length >= 3) {
      const prev = anchors[Math.max(0, i - 1)];
      const next = anchors[Math.min(anchors.length - 1, i + 2)];
      segPts = sampleCatmullRomSegment(prev, a, b, next, smoothness, 16);
    } else {
      segPts = [a, b];
    }

    if (i > 0) {
      segPts = segPts.slice(1);
    }
    result.push(...segPts);
  }

  return result;
}

/**
 * Computes the current midpoint [lng, lat] lying right on each segment's curve
 * so the draggable bend handle visually sits on the road segment.
 */
export function getSegmentMidpoints(
  anchors: Coordinate[],
  bendMidpoints: Record<number, Coordinate>,
  smoothness = 0.5
): Coordinate[] {
  if (anchors.length < 2) return [];
  const mids: Coordinate[] = [];

  for (let i = 0; i < anchors.length - 1; i++) {
    const customMid = bendMidpoints[i];
    if (customMid) {
      mids.push(customMid);
      continue;
    }

    const a = anchors[i];
    const b = anchors[i + 1];
    if (smoothness > 0.02 && anchors.length >= 3) {
      const prev = anchors[Math.max(0, i - 1)];
      const next = anchors[Math.min(anchors.length - 1, i + 2)];
      const pts = sampleCatmullRomSegment(prev, a, b, next, smoothness, 2);
      mids.push(pts[1]);
    } else {
      mids.push([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
    }
  }

  return mids;
}

export function computePolylineLengthMeters(coords: Coordinate[]): number {
  if (coords.length < 2) return 0;
  const R = 6371000;
  let total = 0;

  for (let i = 0; i < coords.length - 1; i++) {
    const [lon1, lat1] = coords[i];
    const [lon2, lat2] = coords[i + 1];
    const phi1 = (lat1 * Math.PI) / 180;
    const phi2 = (lat2 * Math.PI) / 180;
    const dPhi = ((lat2 - lat1) * Math.PI) / 180;
    const dLambda = ((lon2 - lon1) * Math.PI) / 180;
    const a =
      Math.sin(dPhi / 2) * Math.sin(dPhi / 2) +
      Math.cos(phi1) * Math.cos(phi2) * Math.sin(dLambda / 2) * Math.sin(dLambda / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    total += R * c;
  }

  return Math.max(80, Math.round(total));
}
