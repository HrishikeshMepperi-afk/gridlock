export interface SolverLink {
  id: string;
  fromNode: string;
  toNode: string;
  lengthMeters: number;
  freeFlowSpeedKmh: number;
  capacityPcuPerHour: number;
  bprAlpha?: number;
  bprBeta?: number;
  closed?: boolean;
}

export interface OdDemand {
  origin: string;
  destination: string;
  pcuPerHour: number;
}

export interface SolverNetworkInput {
  links: SolverLink[];
  demands: OdDemand[];
  maxIterations?: number;
  convergenceTolerance?: number;
}

export interface SolverLinkResult {
  linkId: string;
  flowPcuPerHour: number;
  capacityPcuPerHour: number;
  vcRatio: number;
  freeFlowTimeMin: number;
  travelTimeMin: number;
  delayMin: number;
  speedKmh: number;
}

export interface SolverOutput {
  links: Record<string, SolverLinkResult>;
  iterations: number;
  relativeGap: number;
  converged: boolean;
  avgTravelTimeMin: number;
  totalDelayPcuMin: number;
  totalFlowPcuHr: number;
}
