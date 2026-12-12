import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  LayoutGrid,
  MapPin,
  SlidersHorizontal,
  FolderKanban,
  TrendingUp,
  MessageSquare,
  Play,
  Pause,
  Plus,
  RotateCcw,
  Settings,
  ChevronUp,
  ChevronDown,
  PanelLeftClose,
  PanelLeftOpen,
  AlertCircle,
} from 'lucide-react';
import { clsx } from 'clsx';
import { useAppStore } from '../../store/useAppStore';
import { getActiveProject, useProjectStore } from '../../store/useProjectStore';
import { useSimulationRunner } from '../../hooks/useSimulationRunner';
import { useComputedAssessment } from '../../hooks/useComputedAssessment';
import { truncateLabel } from '../../utils/formatters';
import type { ActivePage } from '../../types/simulation';

export const COLLAPSED_SIDEBAR_WIDTH = 64;
const SIDEBAR_EASE = [0.22, 1, 0.36, 1] as const;

interface SidebarNavItem {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  page?: ActivePage;
  onClick?: () => void;
  active?: boolean;
  badge?: string | number;
  alertIndicator?: boolean;
}

interface SidebarGroup {
  id: 'overview' | 'metrics' | 'workspace';
  title: string;
  items: SidebarNavItem[];
}

export const AppSidebar: React.FC = () => {
  const activePage = useAppStore((s) => s.activePage);
  const setActivePage = useAppStore((s) => s.setActivePage);
  const sidebarCollapsed = useAppStore((s) => s.sidebarCollapsed);
  const toggleSidebar = useAppStore((s) => s.toggleSidebar);
  const sidebarWidth = useAppStore((s) => s.sidebarWidth);
  const setSidebarWidth = useAppStore((s) => s.setSidebarWidth);
  const rightPanelOpen = useAppStore((s) => s.rightPanelOpen);
  const setRightPanelOpen = useAppStore((s) => s.setRightPanelOpen);
  const setCreateModalOpen = useAppStore((s) => s.setCreateModalOpen);
  const projectsModalOpen = useAppStore((s) => s.projectsModalOpen);
  const setProjectsModalOpen = useAppStore((s) => s.setProjectsModalOpen);

  const projects = useProjectStore((s) => s.projects);
  const activeProject = useProjectStore(getActiveProject);
  const runStatus = useProjectStore((s) => s.runState.status);
  const { startSimulation, pauseSimulation, resetSimulation } = useSimulationRunner();
  const { interventions, assessment } = useComputedAssessment();

  const isRunning = runStatus === 'running';
  const [openGroups, setOpenGroups] = useState<Record<string, boolean>>({
    overview: true,
    metrics: true,
    workspace: true,
  });
  const [isResizing, setIsResizing] = useState(false);
  const dragStartRef = useRef<{ x: number; width: number } | null>(null);

  useEffect(() => {
    if (!isResizing) return;

    const handlePointerMove = (e: PointerEvent) => {
      if (!dragStartRef.current) return;
      const delta = e.clientX - dragStartRef.current.x;
      setSidebarWidth(dragStartRef.current.width + delta);
    };

    const handlePointerUp = () => {
      setIsResizing(false);
      dragStartRef.current = null;
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [isResizing, setSidebarWidth]);

  const handleResizeStart = (e: React.PointerEvent<HTMLDivElement>) => {
    if (sidebarCollapsed) return;
    e.preventDefault();
    dragStartRef.current = { x: e.clientX, width: sidebarWidth };
    setIsResizing(true);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  };

  const handleSelectNav = (page: ActivePage) => {
    setActivePage(page);
    if (!rightPanelOpen) {
      setRightPanelOpen(true);
    }
  };

  const toggleGroup = (id: string) => {
    setOpenGroups((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const severeCount = Object.values(assessment.modifiedFlows).filter(
    (f) => f.congestionLevel === 'severe' || f.congestionLevel === 'high'
  ).length;
  const activeInterventionsCount = interventions.filter((i) => i.enabled).length;
  const openCommentsCount = activeProject.comments.filter((c) => !c.resolved).length;

  const groups: SidebarGroup[] = [
    {
      id: 'overview',
      title: 'Navigation',
      items: [
        {
          key: 'command-centre',
          label: 'Overview',
          icon: LayoutGrid,
          page: 'command-centre',
          active: activePage === 'command-centre',
        },
        {
          key: 'network',
          label: 'Live map',
          icon: MapPin,
          page: 'network',
          active: activePage === 'network',
          alertIndicator: severeCount > 0,
        },
        {
          key: 'interventions',
          label: 'Interventions',
          icon: SlidersHorizontal,
          page: 'interventions',
          active: activePage === 'interventions',
          badge: activeInterventionsCount > 0 ? activeInterventionsCount : undefined,
        },
        {
          key: 'projects',
          label: 'Projects',
          icon: FolderKanban,
          active: projectsModalOpen,
          badge: projects.length > 0 ? projects.length : undefined,
          onClick: () => setProjectsModalOpen(true),
        },
      ],
    },
    {
      id: 'metrics',
      title: 'Metrics',
      items: [
        {
          key: 'impact',
          label: 'Impact & Forecasts',
          icon: TrendingUp,
          page: 'impact',
          active: activePage === 'impact',
        },
        {
          key: 'collaborate',
          label: 'Agency review',
          icon: MessageSquare,
          page: 'collaborate',
          active: activePage === 'collaborate',
          badge: openCommentsCount > 0 ? openCommentsCount : undefined,
        },
        {
          key: 'run-sim',
          label: isRunning ? 'Pause simulation' : 'Run simulation',
          icon: isRunning ? Pause : Play,
          active: isRunning,
          onClick: isRunning ? pauseSimulation : startSimulation,
        },
      ],
    },
    {
      id: 'workspace',
      title: 'Workspace',
      items: [
        {
          key: 'reset-sim',
          label: 'Reset scenario',
          icon: RotateCcw,
          onClick: resetSimulation,
        },
        {
          key: 'settings',
          label: 'Settings',
          icon: Settings,
          page: 'settings',
          active: activePage === 'settings',
        },
      ],
    },
  ];

  const effectiveWidth = sidebarCollapsed ? COLLAPSED_SIDEBAR_WIDTH : sidebarWidth;
  const initials = activeProject.authority
    .split(/[\s/]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || 'GL';

  return (
    <motion.aside
      aria-label="Primary navigation sidebar"
      initial={false}
      animate={{ width: effectiveWidth }}
      transition={{ duration: isResizing ? 0 : 0.34, ease: SIDEBAR_EASE }}
      className="fixed top-0 left-0 bottom-0 z-30 bg-bg-surface/95 backdrop-blur-xl border-r border-border-subtle flex flex-col select-none overflow-x-hidden"
    >
      {/* Top Brand Header */}
      <div
        className={clsx(
          'flex items-center shrink-0 border-b border-border-subtle',
          sidebarCollapsed
            ? 'flex-col gap-1.5 py-3 px-2'
            : 'justify-between px-4 py-3.5'
        )}
      >
        <AnimatePresence initial={false}>
          {!sidebarCollapsed && (
            <motion.button
              key="brand-logo"
              type="button"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.22, ease: SIDEBAR_EASE }}
              onClick={() => handleSelectNav('command-centre')}
              aria-label="Gridlock"
              className="flex items-center gap-3 min-w-0 cursor-pointer group focus:outline-none"
            >
              <span className="w-8 h-8 rounded-lg bg-white text-black flex items-center justify-center shrink-0 shadow-sm group-hover:bg-neutral-200 transition-colors">
                <svg viewBox="0 0 24 24" className="w-4 h-4" fill="none">
                  <circle cx="8" cy="8" r="2.1" fill="currentColor" />
                  <circle cx="16" cy="8" r="2.1" fill="currentColor" fillOpacity="0.45" />
                  <circle cx="8" cy="16" r="2.1" fill="currentColor" fillOpacity="0.45" />
                  <circle cx="16" cy="16" r="2.1" fill="currentColor" />
                </svg>
              </span>
              <span className="font-heading text-[17px] font-semibold text-text-primary tracking-tight truncate">
                Gridlock
              </span>
            </motion.button>
          )}
        </AnimatePresence>

        <div
          className={clsx(
            'flex items-center gap-1 shrink-0',
            sidebarCollapsed && 'flex-col-reverse gap-1.5'
          )}
        >
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            aria-label="Create project"
            title="Create project"
            className={clsx(
              'rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover transition-colors cursor-pointer shrink-0',
              sidebarCollapsed ? 'w-10 h-9' : 'w-7 h-7'
            )}
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={toggleSidebar}
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={clsx(
              'rounded-control flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover transition-colors cursor-pointer shrink-0',
              sidebarCollapsed ? 'w-10 h-10 text-text-primary' : 'w-7 h-7'
            )}
          >
            {sidebarCollapsed ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>
      </div>

      {/* Scrollable Navigation Groups */}
      <nav
        className={clsx(
          'flex-1 min-h-0 overflow-y-auto py-3',
          sidebarCollapsed ? 'px-2 space-y-2' : 'px-3 space-y-5'
        )}
      >
        {groups.map((group, groupIdx) => {
          const isGroupOpen = sidebarCollapsed ? true : openGroups[group.id];
          return (
            <div key={group.id} className="space-y-1">
              {sidebarCollapsed ? (
                groupIdx > 0 && <div className="mx-auto w-6 h-px bg-border-subtle my-2" />
              ) : (
                <button
                  type="button"
                  onClick={() => toggleGroup(group.id)}
                  className="w-full px-2.5 py-1 flex items-center gap-1.5 text-[11px] font-medium text-text-muted hover:text-text-secondary transition-colors cursor-pointer"
                >
                  <span className="font-heading tracking-wide">{group.title}</span>
                  {isGroupOpen ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
              )}

              <AnimatePresence initial={false}>
                {isGroupOpen && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.24, ease: SIDEBAR_EASE }}
                    className="space-y-0.5 overflow-hidden"
                  >
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const handleClick = () => {
                        if (item.onClick) {
                          item.onClick();
                        } else if (item.page) {
                          handleSelectNav(item.page);
                        }
                      };

                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={handleClick}
                          aria-label={item.label}
                          className={clsx(
                            'relative group w-full flex items-center rounded-control transition-colors cursor-pointer focus:outline-none focus-visible:ring-1 focus-visible:ring-white',
                            sidebarCollapsed
                              ? 'justify-center h-10 px-0'
                              : 'justify-between px-2.5 py-2 gap-2.5',
                            item.active
                              ? 'bg-white/12 text-text-primary border border-white/15'
                              : 'text-text-secondary hover:text-text-primary hover:bg-bg-glass-hover border border-transparent'
                          )}
                        >
                          <span
                            className={clsx(
                              'flex items-center min-w-0',
                              sidebarCollapsed ? 'justify-center' : 'gap-2.5'
                            )}
                          >
                            <Icon
                              className={clsx(
                                'w-4 h-4 shrink-0',
                                item.active ? 'text-text-primary' : 'text-text-secondary group-hover:text-text-primary'
                              )}
                            />
                            {!sidebarCollapsed && (
                              <motion.span
                                initial={{ opacity: 0, x: -6 }}
                                animate={{ opacity: 1, x: 0 }}
                                transition={{ duration: 0.2, ease: SIDEBAR_EASE }}
                                className="text-[13px] font-medium truncate"
                              >
                                {item.label}
                              </motion.span>
                            )}
                          </span>

                          {!sidebarCollapsed && item.badge !== undefined && (
                            <span className="px-1.5 py-0.5 min-w-[20px] text-center rounded-md bg-white text-black text-[10px] font-semibold tabular-nums leading-none">
                              {item.badge}
                            </span>
                          )}

                          {!sidebarCollapsed && item.badge === undefined && item.alertIndicator && (
                            <AlertCircle className="w-3.5 h-3.5 text-text-secondary shrink-0" />
                          )}

                          {sidebarCollapsed && (
                            <span
                              role="tooltip"
                              className="pointer-events-none fixed left-[72px] px-2.5 py-1 text-xs font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 glass-tooltip z-50"
                            >
                              {item.label}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          );
        })}
      </nav>

      {/* Bottom Authority / Planner Footer */}
      <div className="shrink-0 border-t border-border-subtle p-2.5">
        <button
          type="button"
          onClick={() => handleSelectNav('settings')}
          aria-label="Workspace profile and settings"
          className={clsx(
            'relative group w-full flex items-center rounded-control hover:bg-bg-glass-hover transition-colors cursor-pointer',
            sidebarCollapsed ? 'justify-center h-10 p-0' : 'justify-between px-2 py-1.5 gap-2.5'
          )}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <span className="w-8 h-8 rounded-lg bg-bg-elevated border border-border-subtle flex items-center justify-center shrink-0 font-heading text-xs font-semibold text-text-primary">
              {initials}
            </span>
            {!sidebarCollapsed && (
              <span className="min-w-0 text-left">
                <span className="block font-heading text-xs font-semibold text-text-primary truncate">
                  {truncateLabel(activeProject.authority)}
                </span>
                <span className="block text-[11px] text-text-muted truncate">
                  {activeProject.cityName} · {activeProject.code}
                </span>
              </span>
            )}
          </span>
          {!sidebarCollapsed && (
            <ChevronDown className="w-3.5 h-3.5 text-text-muted shrink-0" />
          )}

          {sidebarCollapsed && (
            <span
              role="tooltip"
              className="pointer-events-none fixed left-[72px] px-2.5 py-1 text-xs font-medium whitespace-nowrap opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all duration-150 glass-tooltip z-50"
            >
              {activeProject.authority} · {activeProject.cityName}
            </span>
          )}
        </button>
      </div>

      {/* Right Edge Resize Handle */}
      {!sidebarCollapsed && (
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Resize left sidebar"
          onPointerDown={handleResizeStart}
          onDoubleClick={() => setSidebarWidth(252)}
          title="Drag to resize sidebar (double-click to reset)"
          className={clsx(
            'absolute top-0 right-0 bottom-0 w-1.5 cursor-col-resize z-40 transition-colors',
            isResizing ? 'bg-white/35' : 'hover:bg-white/20'
          )}
        />
      )}
    </motion.aside>
  );
};
