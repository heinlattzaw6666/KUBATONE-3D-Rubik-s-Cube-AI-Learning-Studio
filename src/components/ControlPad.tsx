import React from 'react';
import type { FaceKey, MoveNotation, NotationMode } from '../types/cube';
import { FACE_COLORS, MOVE_SPECS } from '../utils/cubeLogic';

interface ControlPadProps {
  notationMode: NotationMode;
  onChangeNotationMode: (mode: NotationMode) => void;
  onMove: (move: MoveNotation) => void;
  onHoverMove: (move: MoveNotation | null) => void;
  disabled?: boolean;
  highlightedMove?: MoveNotation | null;
}

interface FaceCellConfig {
  face: FaceKey;
  title: string;
  moves: [MoveNotation, MoveNotation];
  ringClass: string;
  accentGlow: string;
}

const SHORT_DIR_LABEL: Record<MoveNotation, string> = {
  U: 'Left',
  "U'": 'Right',
  D: 'Right',
  "D'": 'Left',
  R: 'Up',
  "R'": 'Down',
  L: 'Down',
  "L'": 'Up',
  F: 'CW',
  "F'": 'CCW',
  B: 'CW',
  "B'": 'CCW',
};

const FACE_CELLS: Record<FaceKey, FaceCellConfig> = {
  U: {
    face: 'U',
    title: 'Top',
    moves: ['U', "U'"],
    ringClass: 'border-white/20',
    accentGlow: 'hover:border-white/45',
  },
  L: {
    face: 'L',
    title: 'Left',
    moves: ["L'", 'L'],
    ringClass: 'border-orange-500/35',
    accentGlow: 'hover:border-orange-400/70',
  },
  F: {
    face: 'F',
    title: 'Front',
    moves: ['F', "F'"],
    ringClass: 'border-emerald-500/35',
    accentGlow: 'hover:border-emerald-400/70',
  },
  R: {
    face: 'R',
    title: 'Right',
    moves: ['R', "R'"],
    ringClass: 'border-rose-500/35',
    accentGlow: 'hover:border-rose-400/70',
  },
  B: {
    face: 'B',
    title: 'Back',
    moves: ['B', "B'"],
    ringClass: 'border-blue-500/35',
    accentGlow: 'hover:border-blue-400/70',
  },
  D: {
    face: 'D',
    title: 'Bottom',
    moves: ['D', "D'"],
    ringClass: 'border-yellow-400/35',
    accentGlow: 'hover:border-yellow-300/70',
  },
};

export const ControlPad: React.FC<ControlPadProps> = ({
  notationMode,
  onChangeNotationMode,
  onMove,
  onHoverMove,
  disabled = false,
  highlightedMove = null,
}) => {
  const renderFaceGroup = (faceKey: FaceKey) => {
    const cfg = FACE_CELLS[faceKey];
    return (
      <div
        key={faceKey}
        className={`flex flex-col gap-1 rounded-xl border bg-[#090f1d] p-1.5 shadow-[0_8px_20px_-6px_rgba(0,0,0,0.65),inset_0_1px_0_rgba(255,255,255,0.05)] ${cfg.ringClass}`}
      >
        <div className="flex items-center gap-1.5 px-0.5 min-w-0">
          <span
            className="h-2 w-2 shrink-0 rounded-sm shadow-[0_0_6px_rgba(255,255,255,0.25)]"
            style={{ backgroundColor: FACE_COLORS[faceKey] }}
          />
          <span className="truncate text-[10px] font-semibold text-slate-200">
            {notationMode === 'beginner'
              ? cfg.title
              : `${cfg.face} · ${cfg.title}`}
          </span>
        </div>

        <div className="grid grid-cols-2 gap-1">
          {cfg.moves.map((move) => {
            const spec = MOVE_SPECS[move];
            const isHighlighted = highlightedMove === move;
            return (
              <button
                key={move}
                type="button"
                disabled={disabled}
                onClick={() => onMove(move)}
                onMouseEnter={() => onHoverMove(move)}
                onMouseLeave={() => onHoverMove(null)}
                onFocus={() => onHoverMove(move)}
                onBlur={() => onHoverMove(null)}
                className={`group relative flex min-h-[40px] sm:min-h-[38px] flex-col items-center justify-center rounded-lg border px-1 py-1 text-center transition-all active:translate-y-[1px] active:shadow-sm disabled:cursor-not-allowed disabled:opacity-45 ${
                  isHighlighted
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-50 shadow-[0_6px_18px_rgba(16,185,129,0.45),inset_0_1px_0_rgba(255,255,255,0.2)] ring-2 ring-emerald-400/70'
                    : `border-white/12 bg-gradient-to-b from-slate-800/95 to-slate-900/95 text-slate-100 shadow-[0_4px_12px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.12)] ${cfg.accentGlow} hover:from-slate-700/95 hover:to-slate-800/95 hover:shadow-[0_6px_16px_rgba(0,0,0,0.7),inset_0_1px_0_rgba(255,255,255,0.2)]`
                }`}
              >
                {notationMode === 'beginner' ? (
                  <>
                    <span className="text-xs leading-none font-bold">
                      {spec.beginnerArrow}
                    </span>
                    <span className="mt-0.5 text-[10px] leading-none font-medium text-slate-300 whitespace-nowrap">
                      {SHORT_DIR_LABEL[move]}
                    </span>
                  </>
                ) : (
                  <span className="font-mono text-xs sm:text-sm font-bold tracking-tight">
                    {move}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section aria-label="Cube Rotation Controls">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <h3 className="text-xs sm:text-sm font-semibold text-white truncate">
            Control Pad
          </h3>
          <span className="hidden xl:inline text-[11px] text-slate-400">
            Keys: U D L R F B
          </span>
        </div>

        {/* Beginner / Pro Mode Toggle */}
        <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#070b14] p-0.5 shrink-0 shadow-[0_4px_12px_rgba(0,0,0,0.45)]">
          <button
            type="button"
            onClick={() => onChangeNotationMode('beginner')}
            className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all active:translate-y-[1px] ${
              notationMode === 'beginner'
                ? 'bg-emerald-500 text-slate-950 shadow-[0_4px_12px_rgba(16,185,129,0.4)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Beginner
          </button>
          <button
            type="button"
            onClick={() => onChangeNotationMode('pro')}
            className={`whitespace-nowrap rounded-lg px-2.5 py-1 text-[11px] font-semibold transition-all active:translate-y-[1px] ${
              notationMode === 'pro'
                ? 'bg-sky-500 text-slate-950 shadow-[0_4px_12px_rgba(14,165,233,0.4)]'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Pro
          </button>
        </div>
      </div>

      {/* Mobile Compact 3x2 Grid (< sm) */}
      <div className="grid grid-cols-3 gap-1.5 sm:hidden">
        {(['U', 'F', 'R', 'D', 'B', 'L'] as FaceKey[]).map((f) =>
          renderFaceGroup(f)
        )}
      </div>

      {/* Tablet / Laptop / Desktop Spatial Cross (+) Layout (sm+) */}
      <div className="hidden sm:grid sm:grid-cols-4 gap-1.5">
        <div />
        {renderFaceGroup('U')}
        <div />
        <div />

        {renderFaceGroup('L')}
        {renderFaceGroup('F')}
        {renderFaceGroup('R')}
        {renderFaceGroup('B')}

        <div />
        {renderFaceGroup('D')}
        <div />
        <div />
      </div>
    </section>
  );
};
