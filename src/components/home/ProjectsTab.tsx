import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  CheckSquare,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  MoreVertical,
  Play,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { useBackDismiss } from '../../hooks/useAndroidBackGuard';
import { Language, TayfProject } from '../../types/tayf';
import { t } from '../../utils/i18n';
import {
  loadProjectSortConfig,
  ProjectSortConfig,
  ProjectSortField,
  saveProjectSortConfig,
  sortProjects,
} from '../../utils/projectSort';

interface ProjectsTabProps {
  projects: TayfProject[];
  lang: Language;
  onOpenProject: (project: TayfProject) => void;
  onCreateBlank: () => void;
  onDuplicateProject: (project: TayfProject) => void;
  onRenameProject: (projectId: string, newName: string) => void;
  onDeleteProjects: (ids: string[]) => void;
  onExportProjectFile: (project: TayfProject) => void;
}

export const ProjectsTab: React.FC<ProjectsTabProps> = ({
  projects,
  lang,
  onOpenProject,
  onCreateBlank,
  onDuplicateProject,
  onRenameProject,
  onDeleteProjects,
  onExportProjectFile,
}) => {
  const [menuProjectId, setMenuProjectId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [multiSelectMode, setMultiSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [sortConfig, setSortConfig] = useState<ProjectSortConfig>(() => loadProjectSortConfig());
  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const sortPopoverRef = useRef<HTMLDivElement>(null);
  const longPressTimerRef = useRef<number | null>(null);

  useBackDismiss(renamingId !== null, () => setRenamingId(null), 48, 'projects-rename');
  useBackDismiss(menuProjectId !== null, () => setMenuProjectId(null), 46, 'projects-card-menu');
  useBackDismiss(sortMenuOpen, () => setSortMenuOpen(false), 44, 'projects-sort-menu');
  useBackDismiss(
    multiSelectMode,
    () => {
      setMultiSelectMode(false);
      setSelectedIds(new Set());
    },
    42,
    'projects-multiselect',
  );

  useEffect(() => {
    if (!sortMenuOpen) return;
    const onPointerDown = (e: PointerEvent) => {
      if (sortPopoverRef.current?.contains(e.target as Node)) return;
      setSortMenuOpen(false);
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSortMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [sortMenuOpen]);

  const updateSort = (patch: Partial<ProjectSortConfig>) => {
    setSortConfig((prev) => {
      const next = { ...prev, ...patch };
      saveProjectSortConfig(next);
      return next;
    });
  };

  const heroProject = projects[0] ?? null;
  const gridProjects = useMemo(() => sortProjects(projects, sortConfig), [projects, sortConfig]);

  const sortFieldLabels: Record<ProjectSortField, { ar: string; en: string }> = {
    newest: { ar: 'الأحدث', en: 'Newest' },
    name: { ar: 'الاسم', en: 'Name' },
    size: { ar: 'الحجم', en: 'Size' },
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const startLongPress = (id: string) => {
    longPressTimerRef.current = window.setTimeout(() => {
      setMultiSelectMode(true);
      setSelectedIds(new Set([id]));
    }, 520);
  };

  const cancelLongPress = () => {
    if (longPressTimerRef.current) {
      window.clearTimeout(longPressTimerRef.current);
      longPressTimerRef.current = null;
    }
  };

  const formatDate = (ts: number) =>
    new Intl.DateTimeFormat(lang === 'ar' ? 'ar-SA' : 'en-US', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));

  if (projects.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 text-center">
        <div className="w-20 h-20 rounded-2xl overflow-hidden mb-5 shadow-lg">
          <img src="/tayf-icon.png" alt="طَيف" className="w-full h-full object-cover" />
        </div>
        <h2 className="text-xl font-bold text-zinc-900 dark:text-white">{t(lang, 'noProjectsTitle')}</h2>
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400 max-w-sm">{t(lang, 'noProjectsSub')}</p>
        <button
          type="button"
          onClick={onCreateBlank}
          className="mt-6 min-h-[48px] px-6 rounded-2xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-bold text-sm flex items-center gap-2 shadow-lg transition"
        >
          <Plus className="w-5 h-5" />
          {t(lang, 'newDesign')}
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-28">
      {/* Multi-select action bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-bold text-zinc-900 dark:text-white">
          {t(lang, 'recentProjects')}
        </h2>
        <div className="flex items-center gap-2">
          {multiSelectMode ? (
            <>
              <span className="text-xs font-mono tabular-nums text-zinc-500 dark:text-zinc-400">
                {selectedIds.size} {t(lang, 'selectedCount')}
              </span>
              {selectedIds.size > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteProjects(Array.from(selectedIds));
                    setSelectedIds(new Set());
                    setMultiSelectMode(false);
                  }}
                  className="min-h-[40px] px-3 rounded-xl bg-rose-600 text-white text-xs font-semibold flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  {t(lang, 'deleteSelected')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMultiSelectMode(false);
                  setSelectedIds(new Set());
                }}
                className="min-h-[40px] px-3 rounded-xl border border-zinc-300 dark:border-white/15 text-xs font-semibold text-zinc-700 dark:text-zinc-200"
              >
                {t(lang, 'cancelSelect')}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setMultiSelectMode(true)}
              className="min-h-[40px] px-3 rounded-xl text-xs font-semibold text-zinc-600 dark:text-zinc-300 hover:bg-zinc-200/70 dark:hover:bg-white/10 transition"
            >
              {t(lang, 'selectMultiple')}
            </button>
          )}
        </div>
      </div>

      {/* Hero "Continue Designing" Card */}
      {heroProject && (
        <div
          onPointerDown={() => startLongPress(heroProject.id)}
          onPointerUp={cancelLongPress}
          onPointerCancel={cancelLongPress}
          className="relative overflow-hidden rounded-3xl bg-white dark:bg-[#111115] border border-[#FFB800]/45 shadow-lg"
        >
          <div className="grid grid-cols-1 md:grid-cols-12 items-stretch">
            <div className="md:col-span-5 bg-zinc-100 dark:bg-[#08080A] flex items-center justify-center p-4 min-h-[190px]">
              {heroProject.thumbnailDataUrl ? (
                <img
                  src={heroProject.thumbnailDataUrl}
                  alt={heroProject.name}
                  className="max-h-48 w-auto rounded-xl object-contain shadow-md"
                />
              ) : (
                <div
                  style={{ backgroundColor: heroProject.background.color }}
                  className="w-40 h-40 rounded-xl border border-white/10 flex items-center justify-center text-xs text-zinc-400 font-mono"
                >
                  {heroProject.width}×{heroProject.height}
                </div>
              )}
            </div>

            <div className="md:col-span-7 p-5 sm:p-6 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-bold text-[#E59400] dark:text-[#FFB800]">
                  {t(lang, 'continueDesign')}
                </p>
                {renamingId === heroProject.id ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (renameDraft.trim()) onRenameProject(heroProject.id, renameDraft.trim());
                      setRenamingId(null);
                    }}
                    className="mt-2 flex items-center gap-2"
                  >
                    <input
                      autoFocus
                      value={renameDraft}
                      onChange={(e) => setRenameDraft(e.target.value)}
                      className="flex-1 rounded-xl border border-[#FFB800] bg-transparent px-3 py-1.5 text-base font-bold text-zinc-900 dark:text-white focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1.5 rounded-xl bg-[#FFB800] text-[#09090B] text-xs font-bold"
                    >
                      {t(lang, 'apply')}
                    </button>
                  </form>
                ) : (
                  <h3 className="mt-1 text-xl font-extrabold text-zinc-900 dark:text-white truncate">
                    {heroProject.name}
                  </h3>
                )}

                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                  <span>{heroProject.width}×{heroProject.height} px</span>
                  <span aria-hidden="true">·</span>
                  <span>{heroProject.layers.length} {t(lang, 'layersLabel')}</span>
                  {heroProject.slideCount > 1 && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>{heroProject.slideCount} {t(lang, 'slidesLabel')}</span>
                    </>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>{formatDate(heroProject.updatedAt)}</span>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3">
                {multiSelectMode ? (
                  <button
                    type="button"
                    onClick={() => toggleSelect(heroProject.id)}
                    className="min-h-[44px] px-4 rounded-2xl border border-zinc-300 dark:border-white/15 flex items-center gap-2 text-sm font-semibold text-zinc-800 dark:text-zinc-100"
                  >
                    {selectedIds.has(heroProject.id) ? (
                      <CheckSquare className="w-4 h-4 text-[#FFB800]" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                    {t(lang, 'selectMultiple')}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenProject(heroProject)}
                    className="min-h-[46px] px-6 rounded-2xl bg-[#FFB800] hover:bg-[#E59400] text-[#09090B] font-bold text-sm flex items-center gap-2 shadow-md transition active:scale-[0.97]"
                  >
                    <Play className="w-4 h-4 fill-current" />
                    {t(lang, 'continueDesign')}
                  </button>
                )}

                <div className="relative">
                  <button
                    type="button"
                    aria-label={`${t(lang, 'rename')} / ${t(lang, 'delete')} ${heroProject.name}`}
                    onClick={() => setMenuProjectId(menuProjectId === heroProject.id ? null : heroProject.id)}
                    className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/10"
                  >
                    <MoreVertical className="w-5 h-5" />
                  </button>

                  {menuProjectId === heroProject.id && (
                    <ProjectActionsPopover
                      lang={lang}
                      onClose={() => setMenuProjectId(null)}
                      onDuplicate={() => onDuplicateProject(heroProject)}
                      onRename={() => {
                        setRenameDraft(heroProject.name);
                        setRenamingId(heroProject.id);
                      }}
                      onExport={() => onExportProjectFile(heroProject)}
                      onDelete={() => onDeleteProjects([heroProject.id])}
                    />
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Sub-Header Directly Below Hero Card: Live Project Count + Sort Pill */}
      <div className="flex items-center justify-between gap-3 pt-1">
        <span className="text-xs sm:text-sm font-extrabold text-zinc-800 dark:text-zinc-200 tabular-nums">
          {lang === 'ar'
            ? `كل المشاريع (${projects.length})`
            : `All Projects (${projects.length})`}
        </span>

        <div ref={sortPopoverRef} className="relative">
          <button
            type="button"
            aria-expanded={sortMenuOpen}
            aria-label={lang === 'ar' ? 'فرز المشاريع' : 'Sort projects'}
            onClick={() => setSortMenuOpen((o) => !o)}
            className="min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#111115] border border-zinc-200 dark:border-white/10 hover:border-[#FFB800]/60 text-xs font-bold text-zinc-800 dark:text-zinc-100 flex items-center gap-1.5 transition"
          >
            {sortConfig.order === 'desc' ? (
              <ArrowDown className="w-3.5 h-3.5 text-[#FFB800]" />
            ) : (
              <ArrowUp className="w-3.5 h-3.5 text-[#FFB800]" />
            )}
            <span>{sortFieldLabels[sortConfig.field][lang]}</span>
            <ChevronDown
              className={`w-3.5 h-3.5 text-zinc-400 transition-transform ${
                sortMenuOpen ? 'rotate-180' : ''
              }`}
            />
          </button>

          {sortMenuOpen && (
            <div
              role="dialog"
              aria-label={lang === 'ar' ? 'خيارات الفرز' : 'Sort options'}
              className="tayf-pop-enter absolute top-11 end-0 z-[90] w-52 rounded-2xl bg-white dark:bg-[#121216] border border-zinc-200 dark:border-white/10 p-2 shadow-2xl space-y-1"
            >
              {(['newest', 'name', 'size'] as const).map((field) => {
                const active = sortConfig.field === field;
                return (
                  <button
                    key={field}
                    type="button"
                    onClick={() => {
                      updateSort({ field });
                      setSortMenuOpen(false);
                    }}
                    className={`w-full min-h-[38px] px-3 rounded-xl flex items-center justify-between text-xs font-bold transition ${
                      active
                        ? 'bg-[#FFB800]/15 text-[#B87A00] dark:text-[#FFB800]'
                        : 'text-zinc-700 dark:text-zinc-200 hover:bg-zinc-100 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>
                      {field === 'size' && lang === 'ar'
                        ? 'الحجم والطبقات'
                        : sortFieldLabels[field][lang]}
                    </span>
                    {active && <Check className="w-3.5 h-3.5" />}
                  </button>
                );
              })}

              <div className="pt-1.5 mt-1.5 border-t border-zinc-200 dark:border-white/10 grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => updateSort({ order: 'desc' })}
                  className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                    sortConfig.order === 'desc'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-100 dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  <ArrowDown className="w-3 h-3" />
                  {lang === 'ar' ? 'تنازلي' : 'Desc'}
                </button>
                <button
                  type="button"
                  onClick={() => updateSort({ order: 'asc' })}
                  className={`min-h-[34px] px-2 rounded-lg text-[11px] font-bold flex items-center justify-center gap-1 transition ${
                    sortConfig.order === 'asc'
                      ? 'bg-[#FFB800] text-[#09090B]'
                      : 'bg-zinc-100 dark:bg-white/[0.06] text-zinc-600 dark:text-zinc-300'
                  }`}
                >
                  <ArrowUp className="w-3 h-3" />
                  {lang === 'ar' ? 'تصاعدي' : 'Asc'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* All Projects Grid */}
      {gridProjects.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {gridProjects.map((proj) => {
            const isSelected = selectedIds.has(proj.id);
            return (
              <div
                key={proj.id}
                onPointerDown={() => startLongPress(proj.id)}
                onPointerUp={cancelLongPress}
                onPointerCancel={cancelLongPress}
                className={`group relative rounded-2xl bg-white dark:bg-[#111115] border transition ${
                  isSelected
                    ? 'border-[#FFB800] ring-2 ring-[#FFB800]/30'
                    : 'border-zinc-200 dark:border-white/10 hover:border-[#FFB800]/50'
                }`}
              >
                <button
                  type="button"
                  onClick={() => (multiSelectMode ? toggleSelect(proj.id) : onOpenProject(proj))}
                  className="w-full text-start block transition-transform duration-150 active:scale-[0.98]"
                >
                  <div className="h-44 rounded-t-2xl bg-zinc-100 dark:bg-[#08080A] flex items-center justify-center p-3 overflow-hidden">
                    {proj.thumbnailDataUrl ? (
                      <img
                        src={proj.thumbnailDataUrl}
                        alt={proj.name}
                        className="max-h-full w-auto rounded-lg object-contain"
                      />
                    ) : (
                      <div
                        style={{ backgroundColor: proj.background.color }}
                        className="w-28 h-28 rounded-lg border border-white/10 flex items-center justify-center text-xs font-mono text-zinc-400"
                      >
                        {proj.width}×{proj.height}
                      </div>
                    )}
                  </div>
                </button>

                <div className="p-4 flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {renamingId === proj.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (renameDraft.trim()) onRenameProject(proj.id, renameDraft.trim());
                          setRenamingId(null);
                        }}
                        className="flex items-center gap-1.5"
                      >
                        <input
                          autoFocus
                          value={renameDraft}
                          onChange={(e) => setRenameDraft(e.target.value)}
                          className="w-full rounded-lg border border-[#FFB800] bg-transparent px-2 py-1 text-sm font-bold text-zinc-900 dark:text-white focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="px-2 py-1 rounded-lg bg-[#FFB800] text-[#09090B] text-xs font-bold"
                        >
                          {t(lang, 'apply')}
                        </button>
                      </form>
                    ) : (
                      <h4 className="text-sm font-bold text-zinc-900 dark:text-white truncate">
                        {proj.name}
                      </h4>
                    )}
                    <div className="mt-1 flex items-center gap-1.5 text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      <span>{proj.width}×{proj.height}</span>
                      <span aria-hidden="true">·</span>
                      <span>{proj.layers.length} {t(lang, 'layersLabel')}</span>
                    </div>
                  </div>

                  {multiSelectMode ? (
                    <button
                      type="button"
                      aria-label={`Select ${proj.name}`}
                      onClick={() => toggleSelect(proj.id)}
                      className="min-h-[44px] min-w-[44px] flex items-center justify-center"
                    >
                      {isSelected ? (
                        <CheckSquare className="w-5 h-5 text-[#FFB800]" />
                      ) : (
                        <Square className="w-5 h-5 text-zinc-400" />
                      )}
                    </button>
                  ) : (
                    <div className="relative">
                      <button
                        type="button"
                        aria-label={`Actions for ${proj.name}`}
                        onClick={() => setMenuProjectId(menuProjectId === proj.id ? null : proj.id)}
                        className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-zinc-500 hover:bg-zinc-100 dark:hover:bg-white/10"
                      >
                        <MoreVertical className="w-4 h-4" />
                      </button>

                      {menuProjectId === proj.id && (
                        <ProjectActionsPopover
                          lang={lang}
                          onClose={() => setMenuProjectId(null)}
                          onDuplicate={() => onDuplicateProject(proj)}
                          onRename={() => {
                            setRenameDraft(proj.name);
                            setRenamingId(proj.id);
                          }}
                          onExport={() => onExportProjectFile(proj)}
                          onDelete={() => onDeleteProjects([proj.id])}
                        />
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

interface PopoverProps {
  lang: Language;
  onClose: () => void;
  onDuplicate: () => void;
  onRename: () => void;
  onExport: () => void;
  onDelete: () => void;
}

const ProjectActionsPopover: React.FC<PopoverProps> = ({
  lang,
  onClose,
  onDuplicate,
  onRename,
  onExport,
  onDelete,
}) => {
  return (
    <div className="absolute bottom-11 end-0 z-30 w-44 rounded-2xl bg-white dark:bg-[#18181F] border border-zinc-200 dark:border-white/15 p-1.5 shadow-2xl">
      <button
        type="button"
        onClick={() => {
          onDuplicate();
          onClose();
        }}
        className="w-full min-h-[40px] px-3 rounded-xl text-start text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/10 flex items-center gap-2"
      >
        <Copy className="w-3.5 h-3.5" />
        {t(lang, 'duplicate')}
      </button>
      <button
        type="button"
        onClick={() => {
          onRename();
          onClose();
        }}
        className="w-full min-h-[40px] px-3 rounded-xl text-start text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/10 flex items-center gap-2"
      >
        <Edit3 className="w-3.5 h-3.5" />
        {t(lang, 'rename')}
      </button>
      <button
        type="button"
        onClick={() => {
          onExport();
          onClose();
        }}
        className="w-full min-h-[40px] px-3 rounded-xl text-start text-xs font-semibold text-zinc-800 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-white/10 flex items-center gap-2"
      >
        <Download className="w-3.5 h-3.5" />
        {t(lang, 'export')}
      </button>
      <button
        type="button"
        onClick={() => {
          onDelete();
          onClose();
        }}
        className="w-full min-h-[40px] px-3 rounded-xl text-start text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2"
      >
        <Trash2 className="w-3.5 h-3.5" />
        {t(lang, 'delete')}
      </button>
    </div>
  );
};
