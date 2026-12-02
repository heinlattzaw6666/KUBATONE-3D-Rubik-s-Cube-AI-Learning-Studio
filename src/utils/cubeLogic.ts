import type { FaceKey, Lesson, MoveNotation, MoveSpec } from '../types/cube';

export const FACE_COLORS: Record<FaceKey, string> = {
  U: '#FFFFFF', // Pure White
  D: '#FFD500', // Vivid Gold Yellow
  F: '#00D65B', // Vivid Emerald Green
  B: '#0062FF', // Deep Electric Blue
  L: '#FF6A00', // Fiery Competition Orange
  R: '#FF1736', // Deep Crimson Red
};

export const MOVE_SPECS: Record<MoveNotation, MoveSpec> = {
  U: {
    notation: 'U',
    face: 'U',
    prime: false,
    axis: 'y',
    layerCoord: 1,
    angle: -Math.PI / 2,
    colorHex: FACE_COLORS.U,
    labelEn: 'Top Left',
    beginnerArrow: '⬅',
  },
  "U'": {
    notation: "U'",
    face: 'U',
    prime: true,
    axis: 'y',
    layerCoord: 1,
    angle: Math.PI / 2,
    colorHex: FACE_COLORS.U,
    labelEn: 'Top Right',
    beginnerArrow: '➡',
  },
  D: {
    notation: 'D',
    face: 'D',
    prime: false,
    axis: 'y',
    layerCoord: -1,
    angle: Math.PI / 2,
    colorHex: FACE_COLORS.D,
    labelEn: 'Bottom Right',
    beginnerArrow: '➡',
  },
  "D'": {
    notation: "D'",
    face: 'D',
    prime: true,
    axis: 'y',
    layerCoord: -1,
    angle: -Math.PI / 2,
    colorHex: FACE_COLORS.D,
    labelEn: 'Bottom Left',
    beginnerArrow: '⬅',
  },
  R: {
    notation: 'R',
    face: 'R',
    prime: false,
    axis: 'x',
    layerCoord: 1,
    angle: -Math.PI / 2,
    colorHex: FACE_COLORS.R,
    labelEn: 'Right Up',
    beginnerArrow: '⬆',
  },
  "R'": {
    notation: "R'",
    face: 'R',
    prime: true,
    axis: 'x',
    layerCoord: 1,
    angle: Math.PI / 2,
    colorHex: FACE_COLORS.R,
    labelEn: 'Right Down',
    beginnerArrow: '⬇',
  },
  L: {
    notation: 'L',
    face: 'L',
    prime: false,
    axis: 'x',
    layerCoord: -1,
    angle: Math.PI / 2,
    colorHex: FACE_COLORS.L,
    labelEn: 'Left Down',
    beginnerArrow: '⬇',
  },
  "L'": {
    notation: "L'",
    face: 'L',
    prime: true,
    axis: 'x',
    layerCoord: -1,
    angle: -Math.PI / 2,
    colorHex: FACE_COLORS.L,
    labelEn: 'Left Up',
    beginnerArrow: '⬆',
  },
  F: {
    notation: 'F',
    face: 'F',
    prime: false,
    axis: 'z',
    layerCoord: 1,
    angle: -Math.PI / 2,
    colorHex: FACE_COLORS.F,
    labelEn: 'Front CW',
    beginnerArrow: '↻',
  },
  "F'": {
    notation: "F'",
    face: 'F',
    prime: true,
    axis: 'z',
    layerCoord: 1,
    angle: Math.PI / 2,
    colorHex: FACE_COLORS.F,
    labelEn: 'Front CCW',
    beginnerArrow: '↺',
  },
  B: {
    notation: 'B',
    face: 'B',
    prime: false,
    axis: 'z',
    layerCoord: -1,
    angle: Math.PI / 2,
    colorHex: FACE_COLORS.B,
    labelEn: 'Back CW',
    beginnerArrow: '↻',
  },
  "B'": {
    notation: "B'",
    face: 'B',
    prime: true,
    axis: 'z',
    layerCoord: -1,
    angle: -Math.PI / 2,
    colorHex: FACE_COLORS.B,
    labelEn: 'Back CCW',
    beginnerArrow: '↺',
  },
};

export function invertMove(move: MoveNotation): MoveNotation {
  return move.endsWith("'")
    ? (move[0] as MoveNotation)
    : (`${move}'` as MoveNotation);
}

const OPPOSITE_AXIS: Record<FaceKey, FaceKey> = {
  U: 'D',
  D: 'U',
  L: 'R',
  R: 'L',
  F: 'B',
  B: 'F',
};

const CANONICAL_ORDER: Record<FaceKey, number> = {
  U: 0,
  D: 1,
  L: 2,
  R: 3,
  F: 4,
  B: 5,
};

export function generateScramble(length = 20): MoveNotation[] {
  const faces: FaceKey[] = ['U', 'D', 'L', 'R', 'F', 'B'];
  const result: MoveNotation[] = [];
  let lastFace: FaceKey | null = null;
  let secondLastFace: FaceKey | null = null;

  for (let i = 0; i < length; i++) {
    const allowed = faces.filter((f) => {
      if (f === lastFace) return false;
      if (lastFace && OPPOSITE_AXIS[lastFace] === f && secondLastFace === f) {
        return false;
      }
      return true;
    });
    const chosen = allowed[Math.floor(Math.random() * allowed.length)];
    const prime = Math.random() < 0.5;
    const notation = (prime ? `${chosen}'` : chosen) as MoveNotation;
    result.push(notation);
    secondLastFace = lastFace;
    lastFace = chosen;
  }
  return result;
}

/**
 * Simplifies a sequence of 90-degree moves by:
 * 1) Commuting adjacent opposite-axis faces into canonical order (U before D, L before R, F before B)
 * 2) Combining consecutive same-face turns modulo 4 (canceling R + R' -> nothing, R+R+R -> R')
 */
export function simplifyMoves(moves: MoveNotation[]): MoveNotation[] {
  interface TurnItem {
    face: FaceKey;
    turns: number; // 1, 2, or 3 (where 3 === prime)
  }

  let items: TurnItem[] = moves.map((m) => ({
    face: m[0] as FaceKey,
    turns: m.endsWith("'") ? 3 : 1,
  }));

  let changed = true;
  while (changed) {
    changed = false;

    // 1. Canonicalize adjacent commuting opposite faces
    for (let i = 0; i < items.length - 1; i++) {
      const a = items[i];
      const b = items[i + 1];
      if (
        OPPOSITE_AXIS[a.face] === b.face &&
        CANONICAL_ORDER[a.face] > CANONICAL_ORDER[b.face]
      ) {
        items[i] = b;
        items[i + 1] = a;
        changed = true;
      }
    }

    // 2. Merge adjacent identical faces
    const merged: TurnItem[] = [];
    for (const item of items) {
      const prev = merged[merged.length - 1];
      if (prev && prev.face === item.face) {
        const sum = (prev.turns + item.turns) % 4;
        merged.pop();
        if (sum !== 0) {
          merged.push({ face: item.face, turns: sum });
        }
        changed = true;
      } else {
        merged.push({ ...item });
      }
    }
    items = merged;
  }

  // Expand back to clean single 90-degree moves
  const expanded: MoveNotation[] = [];
  for (const item of items) {
    if (item.turns === 1) {
      expanded.push(item.face as MoveNotation);
    } else if (item.turns === 3) {
      expanded.push(`${item.face}'` as MoveNotation);
    } else if (item.turns === 2) {
      expanded.push(item.face as MoveNotation, item.face as MoveNotation);
    }
  }
  return expanded;
}

/**
 * Computes the optimal cleaned reverse sequence from recorded move history
 */
export function computeCleanSolution(history: MoveNotation[]): MoveNotation[] {
  const simplified = simplifyMoves(history);
  return simplified.reverse().map(invertMove);
}

function buildSteps(
  sequence: MoveNotation[],
  customHints?: Partial<Record<number, string>>
) {
  return sequence.map((move, idx) => {
    const spec = MOVE_SPECS[move];
    return {
      move,
      hintEn: customHints?.[idx] ?? `${spec.labelEn} (${move})`,
    };
  });
}

export const CURRICULUM_LESSONS: Lesson[] = [
  {
    id: 'sexy-move',
    category: 'beginner',
    titleEn: 'Right-Hand Trigger (Sexy Move)',
    algorithmDisplay: "R U R' U'",
    descriptionEn:
      'The most essential 4-move speedcubing trigger used across Beginner, F2L, and OLL algorithms.',
    setupInverse: false,
    steps: buildSteps(['R', 'U', "R'", "U'"], {
      0: 'Lift the Right layer up (R)',
      1: 'Push the Top layer left (U)',
      2: "Bring the Right layer down (R')",
      3: "Push the Top layer back right (U')",
    }),
  },
  {
    id: 'left-trigger',
    category: 'beginner',
    titleEn: 'Left-Hand Trigger',
    algorithmDisplay: "L' U' L U",
    descriptionEn:
      'Mirror of the right-hand trigger for symmetrical corner insertion with your left hand.',
    setupInverse: false,
    steps: buildSteps(["L'", "U'", 'L', 'U'], {
      0: "Lift the Left layer up (L')",
      1: "Push the Top layer right (U')",
      2: 'Bring the Left layer down (L)',
      3: 'Push the Top layer back left (U)',
    }),
  },
  {
    id: 'top-cross',
    category: 'beginner',
    titleEn: 'Top Cross Setup (FRURUF)',
    algorithmDisplay: "F R U R' U' F'",
    descriptionEn:
      'Turns the front face, runs the right trigger, and restores the front face to form the top cross.',
    setupInverse: true,
    steps: buildSteps(['F', 'R', 'U', "R'", "U'", "F'"]),
  },
  {
    id: 'f2l-pair',
    category: 'intermediate',
    titleEn: 'F2L Corner-Edge Pairing',
    algorithmDisplay: "U R U' R' U' F' U F",
    descriptionEn:
      'Inserts a matched First-Two-Layers corner and edge pair cleanly into the front-right slot.',
    setupInverse: true,
    steps: buildSteps(['U', 'R', "U'", "R'", "U'", "F'", 'U', 'F']),
  },
  {
    id: 'sune-oll',
    category: 'intermediate',
    titleEn: 'Sune OLL',
    algorithmDisplay: "R U R' U R U2 R'",
    descriptionEn:
      'Classic OLL algorithm that orients the last layer corners. U2 is performed as two U turns.',
    setupInverse: true,
    steps: buildSteps(['R', 'U', "R'", 'U', 'R', 'U', 'U', "R'"], {
      5: 'First half of U2 — Turn Top left (U)',
      6: 'Second half of U2 — Turn Top left (U)',
    }),
  },
  {
    id: 't-perm',
    category: 'advanced',
    titleEn: 'T-Perm PLL',
    algorithmDisplay: "R U R' U' R' F R2 U' R' U' R U R' F'",
    descriptionEn:
      'Swaps two adjacent corners and two opposite edges in a T-shape on the final layer.',
    setupInverse: true,
    steps: buildSteps([
      'R',
      'U',
      "R'",
      "U'",
      "R'",
      'F',
      'R',
      'R',
      "U'",
      "R'",
      "U'",
      'R',
      'U',
      "R'",
      "F'",
    ]),
  },
  {
    id: 'y-perm',
    category: 'advanced',
    titleEn: 'Y-Perm PLL',
    algorithmDisplay: "F R U' R' U' R U R' F' R U R' U' R' F R F'",
    descriptionEn:
      'Swaps two diagonal corners and two adjacent edges cleanly to finish the final layer.',
    setupInverse: true,
    steps: buildSteps([
      'F',
      'R',
      "U'",
      "R'",
      "U'",
      'R',
      'U',
      "R'",
      "F'",
      'R',
      'U',
      "R'",
      "U'",
      "R'",
      'F',
      'R',
      "F'",
    ]),
  },
];
