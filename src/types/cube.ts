export type FaceKey = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';

export type MoveNotation =
  | 'U'
  | "U'"
  | 'D'
  | "D'"
  | 'L'
  | "L'"
  | 'R'
  | "R'"
  | 'F'
  | "F'"
  | 'B'
  | "B'";

export interface MoveSpec {
  notation: MoveNotation;
  face: FaceKey;
  prime: boolean;
  axis: 'x' | 'y' | 'z';
  layerCoord: -1 | 1;
  angle: number;
  colorHex: string;
  labelEn: string;
  beginnerArrow: string;
}

export type InteractionMode = 'swipe' | 'orbit';
export type AppMode = 'freeplay' | 'learning';
export type NotationMode = 'beginner' | 'pro';
export type LessonCategory = 'beginner' | 'intermediate' | 'advanced';

export interface LessonStep {
  move: MoveNotation;
  hintEn: string;
}

export interface Lesson {
  id: string;
  category: LessonCategory;
  titleEn: string;
  algorithmDisplay: string;
  descriptionEn: string;
  setupInverse: boolean;
  steps: LessonStep[];
}
