import { create } from 'zustand';
import type { ActivePage } from '../types/simulation';

export type MapBasemapStyle =
  | 'dark-osm'
  | 'light-osm'
  | 'original-osm'
  | 'tactical-grid';

const VALID_PAGES: ActivePage[] = [
  'command-centre',
  'network',
  'interventions',
  'projects',
  'impact',
  'collaborate',
  'settings',
];

function readPageFromHash(): ActivePage {
  if (typeof window === 'undefined') return 'command-centre';
  const raw = window.location.hash.replace(/^#\/?/, '') as ActivePage;
  return VALID_PAGES.includes(raw) ? raw : 'command-centre';
}

interface AppState {
  activePage: ActivePage;
  sidebarCollapsed: boolean;
  sidebarWidth: number;
  leftPanelOpen: boolean;
  rightPanelOpen: boolean;
  bottomPanelCollapsed: boolean;
  createModalOpen: boolean;
  projectsModalOpen: boolean;
  basemapStyle: MapBasemapStyle;
  enableWasmPreview: boolean;
  enableRealtimePreview: boolean;

  setActivePage: (page: ActivePage) => void;
  syncFromHash: () => void;
  toggleSidebar: () => void;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setSidebarWidth: (width: number) => void;
  setLeftPanelOpen: (open: boolean) => void;
  setRightPanelOpen: (open: boolean) => void;
  setBottomPanelCollapsed: (collapsed: boolean) => void;
  setCreateModalOpen: (open: boolean) => void;
  setProjectsModalOpen: (open: boolean) => void;
  setBasemapStyle: (style: MapBasemapStyle) => void;
  setEnableWasmPreview: (val: boolean) => void;
  setEnableRealtimePreview: (val: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  activePage: readPageFromHash(),
  sidebarCollapsed: false,
  sidebarWidth: 252,
  leftPanelOpen: true,
  rightPanelOpen: true,
  bottomPanelCollapsed: false,
  createModalOpen: false,
  projectsModalOpen: false,
  basemapStyle: 'dark-osm',
  enableWasmPreview: true,
  enableRealtimePreview: true,

  setActivePage: (page) => {
    if (typeof window !== 'undefined') {
      const nextHash = `#/${page}`;
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, '', nextHash);
      }
    }
    set({ activePage: page });
  },
  syncFromHash: () => set({ activePage: readPageFromHash() }),
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  setSidebarCollapsed: (collapsed) => set({ sidebarCollapsed: collapsed }),
  setSidebarWidth: (width) =>
    set({ sidebarWidth: Math.max(200, Math.min(380, Math.round(width))) }),
  setLeftPanelOpen: (open) => set({ leftPanelOpen: open }),
  setRightPanelOpen: (open) => set({ rightPanelOpen: open }),
  setBottomPanelCollapsed: (collapsed) => set({ bottomPanelCollapsed: collapsed }),
  setCreateModalOpen: (open) => set({ createModalOpen: open }),
  setProjectsModalOpen: (open) => set({ projectsModalOpen: open }),
  setBasemapStyle: (style) => set({ basemapStyle: style }),
  setEnableWasmPreview: (val) => set({ enableWasmPreview: val }),
  setEnableRealtimePreview: (val) => set({ enableRealtimePreview: val }),
}));
