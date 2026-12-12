import { create } from 'zustand';
import { INITIAL_PROJECTS } from '../data/mockProjects';
import { CITY_NETWORKS, DEFAULT_MAP_LAYERS } from '../data/cities';
import { collaborationClient } from '../services/collaborationClient';
import { formatIndianDate, formatIndianDateTimeIst } from '../utils/formatters';
import {
  buildCurvedRoadCoordinates,
  computePolylineLengthMeters,
} from '../utils/roadCurve';
import type { PlanningProject, ReviewComment, ReviewStage } from '../types/project';
import type {
  CityNetwork,
  Intervention,
  ScenarioViewMode,
  SimulationRunState,
} from '../types/simulation';
import type {
  Coordinate,
  Intersection,
  MapLayer,
  MapLayerId,
  Road,
  RoadType,
} from '../types/traffic';

export interface SelectedTarget {
  type: 'road' | 'intersection';
  id: string;
}

export interface CreateProjectInput {
  name: string;
  cityId: string;
  authority?: string;
  description: string;
  scenarioName: string;
  tags: string[];
}

export interface RoadDrawState {
  active: boolean;
  anchors: Coordinate[];
  bendMidpoints: Record<number, Coordinate>;
  smoothness: number;
  roadName: string;
  roadType: RoadType;
  lanes: number;
  baseVolumeVph: number;
  hasBusRoute: boolean;
  addEndSignals: boolean;
}

const DEFAULT_ROAD_DRAW: RoadDrawState = {
  active: false,
  anchors: [],
  bendMidpoints: {},
  smoothness: 0.5,
  roadName: '',
  roadType: 'arterial',
  lanes: 4,
  baseVolumeVph: 2800,
  hasBusRoute: true,
  addEndSignals: true,
};

interface ProjectStoreState {
  projects: PlanningProject[];
  activeProjectId: string;
  customNetworks: Record<string, CityNetwork>;
  customRoadsByProject: Record<string, Road[]>;
  customIntersectionsByProject: Record<string, Intersection[]>;
  removedRoadIdsByProject: Record<string, string[]>;
  roadDraw: RoadDrawState;
  selectedTarget: SelectedTarget | null;
  layers: MapLayer[];
  viewMode: ScenarioViewMode;
  runState: SimulationRunState;

  selectProject: (projectId: string) => void;
  registerCityNetwork: (network: CityNetwork) => void;
  createProject: (input: CreateProjectInput) => PlanningProject;
  setActiveScenario: (scenarioId: string) => void;
  selectTarget: (target: SelectedTarget | null) => void;
  toggleLayer: (layerId: MapLayerId) => void;
  setLayerVisibility: (layerId: MapLayerId, visible: boolean) => void;
  setViewMode: (mode: ScenarioViewMode) => void;

  // Manual Curved Road Drawing
  startRoadDraw: () => void;
  cancelRoadDraw: () => void;
  addRoadAnchor: (coord: Coordinate) => void;
  updateRoadAnchor: (index: number, coord: Coordinate) => void;
  updateRoadBendMidpoint: (segmentIndex: number, coord: Coordinate) => void;
  undoRoadAnchor: () => void;
  clearRoadDraft: () => void;
  setRoadDrawOptions: (partial: Partial<RoadDrawState>) => void;
  commitCustomRoad: () => Road | null;
  removeCustomRoad: (roadId: string) => void;
  removeRoadFromProject: (roadId: string) => void;
  restoreRemovedRoads: () => void;

  // Interventions CRUD
  addIntervention: (
    item: Omit<Intervention, 'id' | 'createdAt' | 'createdBy'>
  ) => void;
  removeIntervention: (id: string) => void;
  toggleIntervention: (id: string) => void;
  clearInterventions: () => void;

  // Collaborative Planning actions
  setReviewStage: (stage: ReviewStage) => void;
  addReviewComment: (input: {
    targetType: 'road' | 'intersection' | 'scenario';
    targetId?: string;
    targetName: string;
    authorName: string;
    authorAgency: string;
    body: string;
  }) => void;
  toggleCommentResolved: (commentId: string) => void;
  toggleChecklistItem: (itemId: string) => void;

  // Simulation runtime controls
  setRunState: (partial: Partial<SimulationRunState>) => void;
  setTimeOfDay: (minutes: number) => void;
  resetSimulationRun: () => void;
}

const DEFAULT_RUN_STATE: SimulationRunState = {
  status: 'idle',
  progress: 0,
  currentPhase: 'Ready to evaluate scenario',
  timeOfDayMinutes: 570, // 09:30 AM IST Peak
  lastRunAt: '11 Dec 2026, 17:15 IST',
  elapsedMs: 0,
};

export const useProjectStore = create<ProjectStoreState>((set, get) => ({
  projects: INITIAL_PROJECTS,
  activeProjectId: INITIAL_PROJECTS[0].id,
  customNetworks: {},
  customRoadsByProject: {},
  customIntersectionsByProject: {},
  removedRoadIdsByProject: {},
  roadDraw: DEFAULT_ROAD_DRAW,
  selectedTarget: { type: 'road', id: 'hyd-hitec-main' },
  layers: DEFAULT_MAP_LAYERS,
  viewMode: 'modified',
  runState: DEFAULT_RUN_STATE,

  registerCityNetwork: (network) =>
    set((state) => ({
      customNetworks: {
        ...state.customNetworks,
        [network.cityId]: network,
      },
    })),

  selectProject: (projectId) => {
    const proj = get().projects.find((p) => p.id === projectId);
    if (!proj) return;
    const net = resolveProjectNetwork(
      proj,
      get().customNetworks,
      get().customRoadsByProject,
      get().customIntersectionsByProject,
      get().removedRoadIdsByProject
    );
    const defaultRoad = net.roads[0];
    set({
      activeProjectId: projectId,
      roadDraw: DEFAULT_ROAD_DRAW,
      selectedTarget: defaultRoad ? { type: 'road', id: defaultRoad.id } : null,
      viewMode: 'modified',
      runState: {
        ...DEFAULT_RUN_STATE,
        status: proj.status === 'completed' ? 'completed' : 'idle',
        progress: proj.status === 'completed' ? 100 : 0,
        currentPhase:
          proj.status === 'completed'
            ? 'Equilibrium converged — impact report ready'
            : 'Ready to evaluate scenario',
      },
    });
  },

  createProject: (input) => {
    const network =
      get().customNetworks[input.cityId] ??
      CITY_NETWORKS[input.cityId] ??
      CITY_NETWORKS['hyderabad-hitec'];
    const id = `proj-${Date.now()}`;
    const baseId = `scen-base-${Date.now()}`;
    const modId = `scen-mod-${Date.now()}`;
    const now = new Date();
    const formattedDate = formatIndianDate(now);
    const cityPrefix = network.cityName.slice(0, 3).toUpperCase();

    const newProj: PlanningProject = {
      id,
      code: `${cityPrefix}-2026-${String(get().projects.length + 15).padStart(3, '0')}`,
      name: input.name.trim(),
      description:
        input.description.trim() ||
        `Urban traffic intervention assessment for ${network.cityName}.`,
      interventionSummary:
        input.description.trim() ||
        'Corridor intervention and junction impact evaluation',
      cityId: network.cityId,
      cityName: network.cityName,
      locality: `${network.roads[0]?.locality ?? network.cityName}, ${network.cityName}`,
      regionLabel: `${network.cityName} Core Network`,
      authority: input.authority?.trim() || network.authorityLabel,
      owner: 'Arjun Sharma',
      ownerRole: 'Mobility Planner',
      lastModified: formattedDate,
      status: 'draft',
      reviewStage: 'draft',
      activeScenarioId: modId,
      tags: input.tags.length > 0 ? input.tags : ['Bus Priority', network.cityName],
      collaborators: [
        {
          id: 'col-self',
          name: 'Arjun Sharma',
          initials: 'AS',
          role: 'Lead Planner',
          agency: 'Municipal Planning Cell',
          color: '#38BDF8',
          online: true,
        },
      ],
      checklist: [
        {
          id: `chk-${Date.now()}-1`,
          label: 'Baseline IRC-106 PCU flows verified against field counts',
          agency: 'Planning Cell',
          completed: false,
        },
        {
          id: `chk-${Date.now()}-2`,
          label: 'Spillover impact on adjacent corridors reviewed by Traffic Police',
          agency: 'Traffic Police',
          completed: false,
        },
      ],
      comments: [],
      scenarios: [
        {
          id: baseId,
          name: 'Observed Baseline',
          description: `Baseline weekday traffic state for ${network.cityName}.`,
          isBaseline: true,
          interventions: [],
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
        {
          id: modId,
          name: input.scenarioName.trim() || 'Scenario A: Proposed Intervention',
          description: 'Editable working scenario.',
          isBaseline: false,
          interventions: [],
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
        },
      ],
    };

    set((state) => ({
      projects: [newProj, ...state.projects],
      activeProjectId: newProj.id,
      selectedTarget: network.roads[0] ? { type: 'road', id: network.roads[0].id } : null,
      viewMode: 'modified',
      runState: {
        ...DEFAULT_RUN_STATE,
        status: 'idle',
        progress: 0,
        lastRunAt: null,
      },
    }));

    return newProj;
  },

  setActiveScenario: (scenarioId) =>
    set((state) => ({
      projects: state.projects.map((p) =>
        p.id === state.activeProjectId ? { ...p, activeScenarioId: scenarioId } : p
      ),
    })),

  selectTarget: (target) => set({ selectedTarget: target }),

  toggleLayer: (layerId) =>
    set((state) => ({
      layers: state.layers.map((layer) =>
        layer.id === layerId ? { ...layer, visible: !layer.visible } : layer
      ),
    })),

  setLayerVisibility: (layerId, visible) =>
    set((state) => ({
      layers: state.layers.map((layer) =>
        layer.id === layerId ? { ...layer, visible } : layer
      ),
    })),

  setViewMode: (mode) => set({ viewMode: mode }),

  startRoadDraw: () =>
    set((state) => ({
      roadDraw: {
        ...DEFAULT_ROAD_DRAW,
        active: true,
        roadName: `Custom Corridor #${(state.customRoadsByProject[state.activeProjectId]?.length ?? 0) + 1}`,
      },
    })),

  cancelRoadDraw: () => set({ roadDraw: DEFAULT_ROAD_DRAW }),

  addRoadAnchor: (coord) =>
    set((state) => ({
      roadDraw: {
        ...state.roadDraw,
        anchors: [...state.roadDraw.anchors, coord],
      },
    })),

  updateRoadAnchor: (index, coord) =>
    set((state) => {
      const nextAnchors = state.roadDraw.anchors.map((pt, i) => (i === index ? coord : pt));
      return {
        roadDraw: {
          ...state.roadDraw,
          anchors: nextAnchors,
        },
      };
    }),

  updateRoadBendMidpoint: (segmentIndex, coord) =>
    set((state) => ({
      roadDraw: {
        ...state.roadDraw,
        bendMidpoints: {
          ...state.roadDraw.bendMidpoints,
          [segmentIndex]: coord,
        },
      },
    })),

  undoRoadAnchor: () =>
    set((state) => {
      const nextAnchors = state.roadDraw.anchors.slice(0, -1);
      const nextBends: Record<number, Coordinate> = {};
      for (const [k, v] of Object.entries(state.roadDraw.bendMidpoints)) {
        const idx = Number(k);
        if (idx < nextAnchors.length - 1) nextBends[idx] = v;
      }
      return {
        roadDraw: {
          ...state.roadDraw,
          anchors: nextAnchors,
          bendMidpoints: nextBends,
        },
      };
    }),

  clearRoadDraft: () =>
    set((state) => ({
      roadDraw: {
        ...state.roadDraw,
        anchors: [],
        bendMidpoints: {},
      },
    })),

  setRoadDrawOptions: (partial) =>
    set((state) => ({
      roadDraw: {
        ...state.roadDraw,
        ...partial,
      },
    })),

  commitCustomRoad: () => {
    const state = get();
    const { roadDraw, activeProjectId, customRoadsByProject, customIntersectionsByProject } = state;
    if (roadDraw.anchors.length < 2) return null;

    const coords = buildCurvedRoadCoordinates(
      roadDraw.anchors,
      roadDraw.bendMidpoints,
      roadDraw.smoothness
    );
    if (coords.length < 2) return null;

    const activeProj = getActiveProject(state);
    const baseNet =
      state.customNetworks[activeProj.cityId] ??
      CITY_NETWORKS[activeProj.cityId] ??
      CITY_NETWORKS['hyderabad-hitec'];

    const existingCustom = customRoadsByProject[activeProjectId] ?? [];
    const roadId = `custom-road-${Date.now()}`;
    const lengthMeters = computePolylineLengthMeters(coords);
    const lanes = Math.max(2, Math.min(8, roadDraw.lanes));
    const speedLimitMap: Record<RoadType, number> = {
      arterial: 50,
      ring_road: 65,
      boulevard: 50,
      flyover: 60,
      collector: 40,
      transit_corridor: 45,
      local: 30,
    };
    const speedLimit = speedLimitMap[roadDraw.roadType] ?? 45;
    const capacityApprox = lanes * 950;
    const vc = roadDraw.baseVolumeVph / Math.max(1, capacityApprox);
    const baseCongestionScore = Math.max(0.2, Math.min(0.96, vc * 0.85));
    const baseSpeedKmh = Math.max(
      11,
      Math.round((speedLimit / (1 + 0.85 * Math.pow(vc, 2.2))) * 10) / 10
    );

    const newRoad: Road = {
      id: roadId,
      osmWayId: `custom/${roadId}`,
      name:
        roadDraw.roadName.trim() ||
        `Custom Corridor #${existingCustom.length + 1}`,
      locality: baseNet.cityName,
      district: baseNet.state,
      roadType: roadDraw.roadType,
      lanes,
      carriagewayWidthM: Math.round(lanes * 3.5),
      footpathWidthM: 2.0,
      speedLimitKmh: speedLimit,
      lengthMeters,
      coordinates: coords,
      baseVolumeVph: roadDraw.baseVolumeVph,
      baseSpeedKmh,
      baseCongestionScore,
      baseComposition: {
        twoWheelerPct: 45,
        carPct: 28,
        autoRickshawPct: 14,
        busPct: roadDraw.hasBusRoute ? 9 : 4,
        truckPct: 4,
        cyclistPph: 145,
        pedestrianPph: 2200,
      },
      hasBusRoute: roadDraw.hasBusRoute,
      busRouteIds: roadDraw.hasBusRoute ? ['CUSTOM-EXP'] : [],
      busRidershipDaily: roadDraw.hasBusRoute ? 8500 : 0,
      spilloverRoadIds: [],
    };

    const newIntersections: Intersection[] = roadDraw.addEndSignals
      ? [
          {
            id: `${roadId}-jct-start`,
            osmNodeId: `custom/${roadId}-start`,
            name: `${newRoad.name} Start`,
            locality: baseNet.cityName,
            junctionType: 'signalized',
            coordinates: coords[0],
            connectedRoadIds: [roadId],
            hasTrafficSignal: true,
            signalTiming: {
              cycleLengthSec: 95,
              greenSplitPercent: 52,
              transitSignalPriority: false,
              pedestrianPhaseSec: 15,
            },
            pedestrianVolumePph: 1100,
            hasPedestrianCrossing: true,
            avgDelaySec: 28,
            queueLengthVehicles: 18,
            queueLengthMeters: 62,
          },
          {
            id: `${roadId}-jct-end`,
            osmNodeId: `custom/${roadId}-end`,
            name: `${newRoad.name} End`,
            locality: baseNet.cityName,
            junctionType: 'signalized',
            coordinates: coords[coords.length - 1],
            connectedRoadIds: [roadId],
            hasTrafficSignal: true,
            signalTiming: {
              cycleLengthSec: 95,
              greenSplitPercent: 52,
              transitSignalPriority: false,
              pedestrianPhaseSec: 15,
            },
            pedestrianVolumePph: 1100,
            hasPedestrianCrossing: true,
            avgDelaySec: 28,
            queueLengthVehicles: 18,
            queueLengthMeters: 62,
          },
        ]
      : [];

    set({
      customRoadsByProject: {
        ...customRoadsByProject,
        [activeProjectId]: [...existingCustom, newRoad],
      },
      customIntersectionsByProject: {
        ...customIntersectionsByProject,
        [activeProjectId]: [
          ...(customIntersectionsByProject[activeProjectId] ?? []),
          ...newIntersections,
        ],
      },
      roadDraw: DEFAULT_ROAD_DRAW,
      selectedTarget: { type: 'road', id: roadId },
      runState: {
        ...state.runState,
        status: 'completed',
        progress: 100,
        currentPhase: 'Custom road added — live traffic simulated',
      },
    });

    return newRoad;
  },

  removeCustomRoad: (roadId) => get().removeRoadFromProject(roadId),

  removeRoadFromProject: (roadId) =>
    set((state) => {
      const pid = state.activeProjectId;
      const isCustom = (state.customRoadsByProject[pid] ?? []).some(
        (r) => r.id === roadId
      );
      const nextCustomRoads = isCustom
        ? (state.customRoadsByProject[pid] ?? []).filter((r) => r.id !== roadId)
        : state.customRoadsByProject[pid] ?? [];
      const nextCustomInts = isCustom
        ? (state.customIntersectionsByProject[pid] ?? []).filter(
            (i) => !i.connectedRoadIds.includes(roadId)
          )
        : state.customIntersectionsByProject[pid] ?? [];
      const existingRemoved = state.removedRoadIdsByProject[pid] ?? [];
      const nextRemoved =
        isCustom || existingRemoved.includes(roadId)
          ? existingRemoved
          : [...existingRemoved, roadId];

      const activeProj = getActiveProject(state);
      const updatedCustomRoadsByProj = {
        ...state.customRoadsByProject,
        [pid]: nextCustomRoads,
      };
      const updatedCustomIntsByProj = {
        ...state.customIntersectionsByProject,
        [pid]: nextCustomInts,
      };
      const updatedRemovedByProj = {
        ...state.removedRoadIdsByProject,
        [pid]: nextRemoved,
      };

      const nextNetwork = resolveProjectNetwork(
        activeProj,
        state.customNetworks,
        updatedCustomRoadsByProj,
        updatedCustomIntsByProj,
        updatedRemovedByProj
      );

      const nextSelected =
        state.selectedTarget?.type === 'road' && state.selectedTarget.id === roadId
          ? nextNetwork.roads[0]
            ? ({ type: 'road', id: nextNetwork.roads[0].id } as const)
            : null
          : state.selectedTarget;

      return {
        customRoadsByProject: updatedCustomRoadsByProj,
        customIntersectionsByProject: updatedCustomIntsByProj,
        removedRoadIdsByProject: updatedRemovedByProj,
        selectedTarget: nextSelected,
      };
    }),

  restoreRemovedRoads: () =>
    set((state) => {
      const pid = state.activeProjectId;
      return {
        removedRoadIdsByProject: {
          ...state.removedRoadIdsByProject,
          [pid]: [],
        },
      };
    }),

  addIntervention: (input) => {
    const { activeProjectId } = get();
    const newItem: Intervention = {
      ...input,
      id: `int-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: new Date().toISOString(),
      createdBy: 'Arjun Sharma',
    };

    collaborationClient.broadcastIntervention(activeProjectId, newItem);

    set((state) => ({
      viewMode: 'modified',
      projects: state.projects.map((proj) => {
        if (proj.id !== state.activeProjectId) return proj;
        const targetScenarioId =
          proj.scenarios.find((sc) => sc.id === proj.activeScenarioId && !sc.isBaseline)?.id ??
          proj.scenarios.find((sc) => !sc.isBaseline)?.id ??
          proj.activeScenarioId;

        return {
          ...proj,
          activeScenarioId: targetScenarioId,
          lastModified: formatIndianDate(new Date()),
          status: proj.status === 'completed' ? 'ready' : proj.status,
          scenarios: proj.scenarios.map((sc) => {
            if (sc.id !== targetScenarioId) return sc;
            const filtered = sc.interventions.filter(
              (m) => !(m.targetId === newItem.targetId && m.type === newItem.type)
            );
            return {
              ...sc,
              updatedAt: new Date().toISOString(),
              interventions: [newItem, ...filtered],
            };
          }),
        };
      }),
      runState: {
        ...state.runState,
        status: 'idle',
        progress: 0,
        currentPhase: 'Interventions updated — run simulation to evaluate',
      },
    }));
  },

  removeIntervention: (id) =>
    set((state) => ({
      projects: state.projects.map((proj) => {
        if (proj.id !== state.activeProjectId) return proj;
        return {
          ...proj,
          lastModified: formatIndianDate(new Date()),
          scenarios: proj.scenarios.map((sc) =>
            sc.id === proj.activeScenarioId
              ? {
                  ...sc,
                  interventions: sc.interventions.filter((m) => m.id !== id),
                }
              : sc
          ),
        };
      }),
    })),

  toggleIntervention: (id) =>
    set((state) => ({
      projects: state.projects.map((proj) => {
        if (proj.id !== state.activeProjectId) return proj;
        return {
          ...proj,
          lastModified: formatIndianDate(new Date()),
          scenarios: proj.scenarios.map((sc) =>
            sc.id === proj.activeScenarioId
              ? {
                  ...sc,
                  interventions: sc.interventions.map((m) =>
                    m.id === id ? { ...m, enabled: !m.enabled } : m
                  ),
                }
              : sc
          ),
        };
      }),
    })),

  clearInterventions: () =>
    set((state) => ({
      projects: state.projects.map((proj) => {
        if (proj.id !== state.activeProjectId) return proj;
        return {
          ...proj,
          scenarios: proj.scenarios.map((sc) =>
            sc.id === proj.activeScenarioId && !sc.isBaseline
              ? { ...sc, interventions: [] }
              : sc
          ),
        };
      }),
    })),

  setReviewStage: (stage) =>
    set((state) => ({
      projects: state.projects.map((proj) =>
        proj.id === state.activeProjectId
          ? {
              ...proj,
              reviewStage: stage,
              status:
                stage === 'approved'
                  ? 'completed'
                  : stage === 'draft'
                    ? 'draft'
                    : 'in_progress',
              lastModified: formatIndianDate(new Date()),
            }
          : proj
      ),
    })),

  addReviewComment: (input) => {
    const { activeProjectId } = get();
    const comment: ReviewComment = {
      id: `cmt-${Date.now()}`,
      projectId: activeProjectId,
      targetType: input.targetType,
      targetId: input.targetId,
      targetName: input.targetName,
      authorName: input.authorName,
      authorAgency: input.authorAgency,
      body: input.body.trim(),
      resolved: false,
      createdAt: formatIndianDateTimeIst(new Date()),
    };

    collaborationClient.broadcastComment(activeProjectId, comment);

    set((state) => ({
      projects: state.projects.map((proj) =>
        proj.id === activeProjectId
          ? {
              ...proj,
              lastModified: formatIndianDate(new Date()),
              comments: [comment, ...proj.comments],
            }
          : proj
      ),
    }));
  },

  toggleCommentResolved: (commentId) =>
    set((state) => ({
      projects: state.projects.map((proj) =>
        proj.id === state.activeProjectId
          ? {
              ...proj,
              comments: proj.comments.map((c) =>
                c.id === commentId ? { ...c, resolved: !c.resolved } : c
              ),
            }
          : proj
      ),
    })),

  toggleChecklistItem: (itemId) =>
    set((state) => ({
      projects: state.projects.map((proj) =>
        proj.id === state.activeProjectId
          ? {
              ...proj,
              checklist: proj.checklist.map((item) =>
                item.id === itemId ? { ...item, completed: !item.completed } : item
              ),
            }
          : proj
      ),
    })),

  setRunState: (partial) =>
    set((state) => ({
      runState: { ...state.runState, ...partial },
    })),

  setTimeOfDay: (minutes) =>
    set((state) => ({
      runState: {
        ...state.runState,
        timeOfDayMinutes: Math.max(360, Math.min(1320, Math.round(minutes))),
      },
    })),

  resetSimulationRun: () =>
    set((state) => ({
      runState: {
        ...state.runState,
        status: 'idle',
        progress: 0,
        currentPhase: 'Ready to evaluate scenario',
        timeOfDayMinutes: 570,
      },
    })),
}));

export function getActiveProject(state: ProjectStoreState): PlanningProject {
  return (
    state.projects.find((p) => p.id === state.activeProjectId) ?? state.projects[0]
  );
}

export function getActiveInterventions(project: PlanningProject): Intervention[] {
  const sc =
    project.scenarios.find((s) => s.id === project.activeScenarioId) ??
    project.scenarios.find((s) => !s.isBaseline) ??
    project.scenarios[0];
  return sc?.interventions ?? [];
}

export function resolveProjectNetwork(
  project: PlanningProject,
  customNetworks: Record<string, CityNetwork>,
  customRoadsByProject: Record<string, Road[]>,
  customIntersectionsByProject: Record<string, Intersection[]>,
  removedRoadIdsByProject: Record<string, string[]> = {}
): CityNetwork {
  const base =
    customNetworks[project.cityId] ??
    CITY_NETWORKS[project.cityId] ??
    CITY_NETWORKS['hyderabad-hitec'];
  const extraRoads = customRoadsByProject[project.id] ?? [];
  const extraInts = customIntersectionsByProject[project.id] ?? [];
  const removedIds = new Set(removedRoadIdsByProject[project.id] ?? []);

  const roads = [...base.roads, ...extraRoads].filter((r) => !removedIds.has(r.id));
  const intersections = [...base.intersections, ...extraInts];

  if (extraRoads.length === 0 && extraInts.length === 0 && removedIds.size === 0) {
    return base;
  }
  return {
    ...base,
    roads,
    intersections,
  };
}
