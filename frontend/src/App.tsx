import React, { Suspense, lazy, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  PanelRightClose,
  PanelRightOpen,
  Plus,
  Minus,
  Maximize2,
  Box,
  Route,
  Layers,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useAppStore, type MapBasemapStyle } from './store/useAppStore';
import { useProjectStore } from './store/useProjectStore';
import { useComputedAssessment } from './hooks/useComputedAssessment';
import { AppSidebar, COLLAPSED_SIDEBAR_WIDTH } from './components/layout/AppSidebar';
import { MapView } from './components/map/MapView';
import type { MapControlActions } from './components/map/MapControls';
import { CreateProjectModal } from './components/interventions/CreateProjectModal';
import { ProjectsModal } from './components/interventions/ProjectsModal';
import { CommandCentre } from './pages/CommandCentre';
import { Projects } from './pages/Projects';
import { ImpactAssessment } from './pages/ImpactAssessment';
import { CollaborativePlanning } from './pages/CollaborativePlanning';
import { Settings } from './pages/Settings';
import type { ActivePage } from './types/simulation';

const NetworkIntelligence = lazy(() =>
  import('./pages/NetworkIntelligence').then((m) => ({
    default: m.NetworkIntelligence,
  }))
);
const InterventionDesigner = lazy(() =>
  import('./pages/InterventionDesigner').then((m) => ({
    default: m.InterventionDesigner,
  }))
);

const SIDEBAR_EASE = [0.22, 1, 0.36, 1] as const;

const MAP_STYLE_OPTIONS: { id: MapBasemapStyle; label: string; swatch: string }[] = [
  { id: 'dark-osm', label: 'Dark', swatch: '#09090b' },
  { id: 'light-osm', label: 'Light', swatch: '#f4f4f5' },
  { id: 'original-osm', label: 'Original', swatch: '#c8facc' },
  { id: 'tactical-grid', label: 'Tactical', swatch: '#18181b' },
];

const PANEL_TITLES: Record<ActivePage, string> = {
  'command-centre': 'Overview',
  network: 'Live Map & Layers',
  interventions: 'Interventions',
  projects: 'Projects',
  impact: 'Impact & Forecasts',
  collaborate: 'Agency Review',
  settings: 'Settings',
};

const PanelFallback: React.FC = () => (
  <div className="p-panel text-xs text-text-secondary">Loading...</div>
);

class PanelErrorBoundary extends React.Component<
  { resetKey: string; children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { resetKey: string; children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false, message: '' });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-panel space-y-2 text-xs">
          <div className="font-heading font-semibold text-text-primary">
            Unable to render panel
          </div>
          <p className="text-text-secondary">{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

export const App: React.FC = () => {
  const activePage = useAppStore((s) => s.activePage);
  const syncFromHash = useAppStore((s) => s.syncFromHash);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const sidebarWidth = useAppStore((s) => s.sidebarWidth);
  const rightPanelOpen = useAppStore((s) => s.rightPanelOpen);
  const setRightPanelOpen = useAppStore((s) => s.setRightPanelOpen);
  const setActivePage = useAppStore((s) => s.setActivePage);
  const basemapStyle = useAppStore((s) => s.basemapStyle);
  const setBasemapStyle = useAppStore((s) => s.setBasemapStyle);
  const [mapStyleMenuOpen, setMapStyleMenuOpen] = useState(false);

  const layers = useProjectStore((s) => s.layers);
  const selectedTarget = useProjectStore((s) => s.selectedTarget);
  const selectTarget = useProjectStore((s) => s.selectTarget);
  const viewMode = useProjectStore((s) => s.viewMode);
  const runState = useProjectStore((s) => s.runState);
  const roadDrawActive = useProjectStore((s) => s.roadDraw.active);
  const startRoadDraw = useProjectStore((s) => s.startRoadDraw);
  const cancelRoadDraw = useProjectStore((s) => s.cancelRoadDraw);

  const { network, assessment } = useComputedAssessment();
  const [mapControls, setMapControls] = useState<MapControlActions | null>(null);

  const activeFlows =
    viewMode === 'baseline' ? assessment.baselineFlows : assessment.modifiedFlows;

  const leftOffset = (sidebarCollapsed ? COLLAPSED_SIDEBAR_WIDTH : sidebarWidth) + 16;

  useEffect(() => {
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, [syncFromHash]);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-bg-main text-text-primary">
      {/* Full-screen base map */}
      <main className="absolute inset-0 z-0">
        <MapView
          network={network}
          roadStates={activeFlows}
          layers={layers}
          selectedTarget={selectedTarget}
          onSelectTarget={selectTarget}
          viewMode={viewMode}
          isSimulating={runState.status === 'running'}
          onControlsReady={setMapControls}
        />
      </main>

      {/* Left: Docked, resizable, collapsible sidebar */}
      <AppSidebar />

      {/* Bottom-left floating map camera & style controls */}
      {mapControls && (
        <motion.div
          initial={false}
          animate={{ left: leftOffset }}
          transition={{ duration: 0.34, ease: SIDEBAR_EASE }}
          className="fixed bottom-4 z-20 glass-panel p-1 flex items-center gap-0.5"
          aria-label="Map controls"
        >
          <button
            type="button"
            onClick={mapControls.zoomIn}
            aria-label="Zoom in"
            title="Zoom in"
            className="w-8 h-8 rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={mapControls.zoomOut}
            aria-label="Zoom out"
            title="Zoom out"
            className="w-8 h-8 rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover transition-colors cursor-pointer"
          >
            <Minus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={mapControls.fitNetwork}
            aria-label="Fit network"
            title="Fit network"
            className="w-8 h-8 rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover transition-colors cursor-pointer"
          >
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          {!mapControls.isFallback && (
            <button
              type="button"
              onClick={mapControls.toggle3D}
              aria-label={mapControls.is3D ? '2D view' : '3D view'}
              title={mapControls.is3D ? 'Switch to 2D view' : 'Switch to 3D view'}
              className={clsx(
                'w-8 h-8 rounded-control flex items-center justify-center transition-colors cursor-pointer',
                mapControls.is3D
                  ? 'bg-white/15 text-text-primary'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover'
              )}
            >
              <Box className="w-3.5 h-3.5" />
            </button>
          )}
          <div className="w-px h-5 bg-border-subtle mx-0.5" />
          <div className="relative">
            <button
              type="button"
              onClick={() => setMapStyleMenuOpen((v) => !v)}
              aria-label="Map layer theme"
              title="Switch map theme (Dark, Light, Original, Tactical)"
              className={clsx(
                'h-8 px-2.5 rounded-control flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer',
                mapStyleMenuOpen
                  ? 'bg-white/15 text-text-primary'
                  : 'text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover'
              )}
            >
              <Layers className="w-3.5 h-3.5" />
              <span>
                {MAP_STYLE_OPTIONS.find((o) => o.id === basemapStyle)?.label ?? 'Dark'}
              </span>
            </button>

            <AnimatePresence>
              {mapStyleMenuOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 6, scale: 0.96 }}
                  transition={{ duration: 0.18, ease: SIDEBAR_EASE }}
                  className="absolute bottom-full left-0 mb-2 w-36 glass-panel p-1.5 space-y-0.5 shadow-2xl"
                >
                  {MAP_STYLE_OPTIONS.map((opt) => {
                    const active = basemapStyle === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setBasemapStyle(opt.id);
                          setMapStyleMenuOpen(false);
                        }}
                        className={clsx(
                          'w-full px-2.5 py-1.5 rounded-control flex items-center gap-2 text-xs transition-colors cursor-pointer',
                          active
                            ? 'bg-white text-black font-medium'
                            : 'text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover'
                        )}
                      >
                        <span
                          className="w-3 h-3 rounded-full border border-white/25 shrink-0"
                          style={{ backgroundColor: opt.swatch }}
                        />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
          <div className="w-px h-5 bg-border-subtle mx-0.5" />
          <button
            type="button"
            onClick={() => {
              if (roadDrawActive) {
                cancelRoadDraw();
              } else {
                startRoadDraw();
                setActivePage('interventions');
                setRightPanelOpen(true);
              }
            }}
            aria-label={roadDrawActive ? 'Stop drawing road' : 'Draw custom road'}
            title={roadDrawActive ? 'Stop drawing road' : 'Draw custom curved road'}
            className={clsx(
              'h-8 px-2.5 rounded-control flex items-center gap-1.5 text-xs font-medium transition-colors cursor-pointer',
              roadDrawActive
                ? 'bg-white text-black'
                : 'text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover'
            )}
          >
            <Route className="w-3.5 h-3.5" />
            <span>{roadDrawActive ? 'Drawing' : 'Draw Road'}</span>
          </button>
        </motion.div>
      )}

      {/* Right: Docked, collapsible metrics panel with smooth slide animation */}
      <AnimatePresence initial={false}>
        {rightPanelOpen ? (
          <motion.aside
            key="right-metrics-panel"
            aria-label="Metrics and controls panel"
            initial={{ x: '100%', opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: '100%', opacity: 0 }}
            transition={{ duration: 0.34, ease: SIDEBAR_EASE }}
            className="fixed top-0 right-0 bottom-0 w-[360px] max-w-[calc(100vw-72px)] z-20 bg-bg-surface/95 backdrop-blur-xl border-l border-border-subtle flex flex-col overflow-hidden shadow-2xl"
          >
            <header className="px-panel py-3 border-b border-border-subtle flex items-center justify-between gap-gap shrink-0">
              <h2 className="font-heading text-sm font-semibold text-text-primary tracking-tight truncate">
                {PANEL_TITLES[activePage]}
              </h2>

              <button
                type="button"
                onClick={() => setRightPanelOpen(false)}
                aria-label="Collapse metrics panel"
                title="Collapse panel"
                className="w-7 h-7 rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover transition-colors cursor-pointer shrink-0"
              >
                <PanelRightClose className="w-4 h-4" />
              </button>
            </header>

            <div className="flex-1 min-h-0 overflow-y-auto">
              <PanelErrorBoundary resetKey={activePage}>
                {activePage === 'command-centre' && <CommandCentre />}
                {activePage === 'network' && (
                  <Suspense fallback={<PanelFallback />}>
                    <NetworkIntelligence />
                  </Suspense>
                )}
                {activePage === 'interventions' && (
                  <Suspense fallback={<PanelFallback />}>
                    <InterventionDesigner />
                  </Suspense>
                )}
                {activePage === 'projects' && <Projects />}
                {activePage === 'impact' && <ImpactAssessment />}
                {activePage === 'collaborate' && <CollaborativePlanning />}
                {activePage === 'settings' && <Settings />}
              </PanelErrorBoundary>
            </div>
          </motion.aside>
        ) : (
          <motion.button
            key="right-metrics-expand"
            type="button"
            onClick={() => setRightPanelOpen(true)}
            aria-label="Expand metrics panel"
            title="Expand panel"
            initial={{ x: 24, opacity: 0, scale: 0.92 }}
            animate={{ x: 0, opacity: 1, scale: 1 }}
            exit={{ x: 24, opacity: 0, scale: 0.92 }}
            transition={{ duration: 0.24, ease: SIDEBAR_EASE }}
            className="fixed top-3 right-3 z-20 w-9 h-9 rounded-control bg-bg-surface/95 backdrop-blur-xl border border-border-subtle hover:border-border-strong flex items-center justify-center text-text-secondary hover:text-text-primary transition-colors cursor-pointer shadow-xl"
          >
            <PanelRightOpen className="w-4 h-4" />
          </motion.button>
        )}
      </AnimatePresence>

      <CreateProjectModal />
      <ProjectsModal />
    </div>
  );
};

export default App;
