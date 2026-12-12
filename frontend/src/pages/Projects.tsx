import React, { useMemo, useState } from 'react';
import { FolderKanban, MapPin, Plus, Search, Check } from 'lucide-react';
import { clsx } from 'clsx';
import { useAppStore } from '../store/useAppStore';
import { useProjectStore } from '../store/useProjectStore';
import { truncateLabel } from '../utils/formatters';
import { Button } from '../components/common/Button';
import { Badge } from '../components/common/Badge';

export const Projects: React.FC = () => {
  const projects = useProjectStore((s) => s.projects);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const selectProject = useProjectStore((s) => s.selectProject);
  const customRoadsByProject = useProjectStore((s) => s.customRoadsByProject);
  const setCreateModalOpen = useAppStore((s) => s.setCreateModalOpen);

  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return projects;
    return projects.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.cityName.toLowerCase().includes(q) ||
        p.authority.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q)
    );
  }, [projects, query]);

  return (
    <div className="p-panel space-y-4">
      <div className="flex items-center justify-between gap-gap">
        <div className="flex items-center gap-2 min-w-0">
          <FolderKanban className="w-4 h-4 text-text-secondary shrink-0" />
          <h3 className="font-heading text-xs font-semibold text-text-primary truncate">
            All Projects ({projects.length})
          </h3>
        </div>
        <Button
          variant="primary"
          size="xs"
          leftIcon={<Plus className="w-3.5 h-3.5" />}
          onClick={() => setCreateModalOpen(true)}
        >
          New
        </Button>
      </div>

      <div className="relative">
        <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-2.5" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filter by project or Indian city..."
          className="w-full h-8 pl-8 pr-2.5 bg-bg-main/80 border border-border-subtle rounded-control text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-white"
        />
      </div>

      <div className="space-y-2">
        {filtered.map((proj) => {
          const isActive = proj.id === activeProjectId;
          const customCount = (customRoadsByProject[proj.id] ?? []).length;
          const interventionCount =
            proj.scenarios.find((s) => s.id === proj.activeScenarioId)?.interventions
              .length ?? 0;

          return (
            <button
              key={proj.id}
              type="button"
              onClick={() => selectProject(proj.id)}
              className={clsx(
                'w-full p-3.5 rounded-control border text-left transition-colors cursor-pointer space-y-2',
                isActive
                  ? 'bg-white/10 border-border-strong'
                  : 'bg-bg-surface/80 border-border-subtle hover:border-border-strong'
              )}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 space-y-0.5">
                  <div
                    className="font-heading text-xs font-semibold text-text-primary truncate"
                    title={proj.name}
                  >
                    {truncateLabel(proj.name)}
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] text-text-secondary">
                    <MapPin className="w-3 h-3 shrink-0 text-text-muted" />
                    <span className="truncate">{proj.cityName}</span>
                    <span className="text-text-muted">·</span>
                    <span className="tabular-nums text-text-muted">{proj.code}</span>
                  </div>
                </div>

                {isActive ? (
                  <Badge tone="accent">
                    <Check className="w-3 h-3" /> Active
                  </Badge>
                ) : (
                  <Badge tone="neutral">{proj.lastModified}</Badge>
                )}
              </div>

              <div className="text-[11px] text-text-muted truncate" title={proj.authority}>
                {truncateLabel(proj.authority)}
              </div>

              <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-secondary tabular-nums">
                <span>{interventionCount} interventions</span>
                <span>{customCount} custom roads</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
