import { compareVersionNames } from '../../services/updaterService';
import type { TutorialCompletionRecord } from '../../types/wingscoreTypes';
import {
  TUTORIAL_BY_SECTION,
  type SectionTutorialDef,
  type TutorialSectionId,
  type TutorialStepDef,
} from './tutorialCatalog';

export interface ActiveTutorialResolution {
  mode: 'full' | 'delta';
  tutorial: SectionTutorialDef;
  steps: TutorialStepDef[];
}

export function resolveTutorialForSection(
  sectionId: TutorialSectionId,
  progressMap: Record<string, TutorialCompletionRecord> | undefined
): ActiveTutorialResolution | null {
  const tutorial = TUTORIAL_BY_SECTION.get(sectionId);
  if (!tutorial || tutorial.steps.length === 0) return null;

  const record = progressMap?.[sectionId];
  if (!record) {
    return {
      mode: 'full',
      tutorial,
      steps: tutorial.steps,
    };
  }

  if (compareVersionNames(tutorial.version, record.completedVersion) <= 0) {
    return null;
  }

  const seenSet = new Set(record.seenStepIds ?? []);
  const deltaSteps = tutorial.steps.filter(
    (step) =>
      !seenSet.has(step.id) || compareVersionNames(step.sinceVersion, record.completedVersion) > 0
  );

  if (deltaSteps.length === 0) return null;

  return {
    mode: 'delta',
    tutorial,
    steps: deltaSteps,
  };
}

export function markTutorialCompleted(
  progressMap: Record<string, TutorialCompletionRecord> | undefined,
  tutorial: SectionTutorialDef
): Record<string, TutorialCompletionRecord> {
  return {
    ...(progressMap ?? {}),
    [tutorial.sectionId]: {
      completedVersion: tutorial.version,
      seenStepIds: tutorial.steps.map((s) => s.id),
      updatedAt: Date.now(),
    },
  };
}
