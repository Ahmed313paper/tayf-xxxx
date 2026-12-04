import { TayfProject } from '../types/tayf';

export interface TayfBackupFile {
  format: 'tayf-project-v1';
  exportedAt: number;
  project: TayfProject;
}

export function serializeTayfProject(project: TayfProject): string {
  const payload: TayfBackupFile = {
    format: 'tayf-project-v1',
    exportedAt: Date.now(),
    project,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseTayfProject(rawJson: string): TayfProject {
  const parsed = JSON.parse(rawJson) as Partial<TayfBackupFile> & Partial<TayfProject>;
  const candidate = parsed.format === 'tayf-project-v1' && parsed.project ? parsed.project : (parsed as TayfProject);

  if (
    !candidate ||
    typeof candidate.name !== 'string' ||
    typeof candidate.width !== 'number' ||
    typeof candidate.height !== 'number' ||
    !Array.isArray(candidate.layers)
  ) {
    throw new Error('Invalid .tayf.json project structure');
  }

  const now = Date.now();
  return {
    ...candidate,
    id: `proj_${now}_${Math.random().toString(36).slice(2, 7)}`,
    slideCount: Math.min(10, Math.max(1, candidate.slideCount || 1)),
    activeSlideIndex: 0,
    createdAt: candidate.createdAt || now,
    updatedAt: now,
  };
}
