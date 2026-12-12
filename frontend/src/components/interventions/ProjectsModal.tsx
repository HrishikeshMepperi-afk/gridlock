import React, { useMemo, useState } from 'react';
import { Check, MapPin, Plus, Search } from 'lucide-react';
import { clsx } from 'clsx';
import { Modal } from '../common/Modal';
import { Button } from '../common/Button';
import { Badge } from '../common/Badge';
import { useAppStore } from '../../store/useAppStore';
import { useProjectStore } from '../../store/useProjectStore';
import { truncateLabel } from '../../utils/formatters';

export const ProjectsModal: React.FC = () => {
  const open = useAppStore((s) => s.projectsModalOpen);
  const setOpen = useAppStore((s) => s.setProjectsModalOpen);
  const setCreateModalOpen = useAppStore((s) => s.setCreateModalOpen);

  const projects = useProjectStore((s) => s.projects);
  const activeProjectId = useProjectStore((s) => s.activeProjectId);
  const selectProject = useProjectStore((s) => s.selectProject);
  const customRoadsByProject = useProjectStore((s) => s.customRoadsByProject);
  const removedRoadIdsByProject = useProjectStore(
    (s) => s.removedRoadIdsByProject
  );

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

  const handleSelect = (projectId: string) => {
    selectProject(projectId);
    setOpen(false);
  };

  const handleOpenCreate = () => {
    setOpen(false);
    setCreateModalOpen(true);
  };

  return (
    <Modal
      open={open}
      onClose={() => setOpen(false)}
      title="Projects"
      subtitle="Select an active city planning project or create a new one."
      maxWidthClass="max-w-xl"
      footer={
        <>
          <Button variant="ghost" size="sm" onClick={() => setOpen(false)}>
            Close
          </Button>
          <Button
            variant="primary"
            size="sm"
            leftIcon={<Plus className="w-3.5 h-3.5" />}
            onClick={handleOpenCreate}
          >
            New Project
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-text-muted absolute left-3 top-2.5" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search projects by name, Indian city, or authority..."
            className="w-full h-9 pl-8 pr-3 bg-bg-main border border-border-subtle rounded-control text-xs text-text-primary placeholder-text-muted focus:outline-none focus:border-white"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-[52vh] overflow-y-auto pr-0.5">
          {filtered.map((proj) => {
            const isActive = proj.id === activeProjectId;
            const customCount = (customRoadsByProject[proj.id] ?? []).length;
            const removedCount = (removedRoadIdsByProject[proj.id] ?? []).length;
            const interventionCount =
              proj.scenarios.find((s) => s.id === proj.activeScenarioId)
                ?.interventions.length ?? 0;

            return (
              <button
                key={proj.id}
                type="button"
                onClick={() => handleSelect(proj.id)}
                className={clsx(
                  'p-3.5 rounded-control border text-left transition-colors cursor-pointer space-y-2',
                  isActive
                    ? 'bg-white/12 border-white'
                    : 'bg-bg-main/80 border-border-subtle hover:border-border-strong'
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
                      <span className="tabular-nums text-text-muted">
                        {proj.code}
                      </span>
                    </div>
                  </div>

                  {isActive && (
                    <Badge tone="accent">
                      <Check className="w-3 h-3" /> Active
                    </Badge>
                  )}
                </div>

                <div
                  className="text-[11px] text-text-muted truncate"
                  title={proj.authority}
                >
                  {truncateLabel(proj.authority)}
                </div>

                <div className="pt-2 border-t border-border-subtle flex items-center justify-between text-[11px] text-text-secondary tabular-nums">
                  <span>{interventionCount} interventions</span>
                  <span>
                    {customCount > 0 ? `+${customCount} custom` : proj.lastModified}
                    {removedCount > 0 ? ` · -${removedCount}` : ''}
                  </span>
                </div>
              </button>
            );
          })}

          {filtered.length === 0 && (
            <div className="col-span-full py-6 text-center text-xs text-text-muted border border-dashed border-border-subtle rounded-control">
              No projects match "{query}".
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
};
