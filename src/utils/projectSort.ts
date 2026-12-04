import { TayfProject, ThemeMode } from '../types/tayf';

export type ProjectSortField = 'newest' | 'name' | 'size';
export type ProjectSortOrder = 'desc' | 'asc';

export interface ProjectSortConfig {
  field: ProjectSortField;
  order: ProjectSortOrder;
}

export const PROJECTS_SORT_STORAGE_KEY = 'tayf_projects_sort';

export const DEFAULT_PROJECTS_SORT: ProjectSortConfig = {
  field: 'newest',
  order: 'desc',
};

export function normalizeThemeMode(raw: unknown): ThemeMode {
  if (raw === 'light') return 'light';
  return 'dark';
}

export function loadProjectSortConfig(): ProjectSortConfig {
  if (typeof localStorage === 'undefined') return DEFAULT_PROJECTS_SORT;
  try {
    const raw = localStorage.getItem(PROJECTS_SORT_STORAGE_KEY);
    if (!raw) return DEFAULT_PROJECTS_SORT;
    const parsed = JSON.parse(raw) as Partial<ProjectSortConfig>;
    const field: ProjectSortField =
      parsed.field === 'name' || parsed.field === 'size' ? parsed.field : 'newest';
    const order: ProjectSortOrder = parsed.order === 'asc' ? 'asc' : 'desc';
    return { field, order };
  } catch {
    return DEFAULT_PROJECTS_SORT;
  }
}

export function saveProjectSortConfig(config: ProjectSortConfig): void {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(PROJECTS_SORT_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function sortProjects(projects: TayfProject[], config: ProjectSortConfig): TayfProject[] {
  const dir = config.order === 'asc' ? 1 : -1;
  return [...projects].sort((a, b) => {
    if (config.field === 'name') {
      const cmp = a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
      if (cmp !== 0) return cmp * dir;
      return (b.updatedAt - a.updatedAt) * (config.order === 'asc' ? -1 : 1);
    }
    if (config.field === 'size') {
      const areaA = a.width * a.height * Math.max(1, a.slideCount || 1) + a.layers.length * 100;
      const areaB = b.width * b.height * Math.max(1, b.slideCount || 1) + b.layers.length * 100;
      if (areaA !== areaB) return (areaA - areaB) * dir;
      return (a.updatedAt - b.updatedAt) * dir;
    }
    return (a.updatedAt - b.updatedAt) * dir;
  });
}
