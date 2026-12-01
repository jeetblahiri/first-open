import type { FC, ReactNode } from 'react';

export type SceneProps = { beat: number; dir: 1 | -1 };
export type Beat = {
  /** What the audience reads on screen for this step. */
  say: ReactNode;
  /** Private presenter note (shown only in the presenter window). */
  note: string;
};
export type SceneDef = {
  id: string;
  chapter: number;
  /** Short name used in the overview and presenter window. */
  name: string;
  kicker?: string;
  venue?: string;
  title?: ReactNode;
  titleSmall?: boolean;
  layout: 'split' | 'wide' | 'full';
  beats: Beat[];
  sources?: string[];
  Figure: FC<SceneProps>;
};
export const CHAPTERS = ['Signal origins', 'Artifact removal', 'Diagnostic validity', 'Clinical evidence', 'Outlook'];
