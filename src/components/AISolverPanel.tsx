import React from 'react';
import {
  Shuffle,
  RotateCcw,
  Sparkles,
  Play,
  Pause,
  StepForward,
  Trophy,
  Gauge,
} from 'lucide-react';
import type { MoveNotation } from '../types/cube';

export interface SolverState {
  status: 'idle' | 'running' | 'paused' | 'done';
  plan: MoveNotation[];
  currentIndex: number;
}

interface AISolverPanelProps {
  isScrambled: boolean;
  isSolved: boolean;
  justWon: boolean;
  moveCount: number;
  elapsedMs: number;
  isBusy: boolean;
  solverState: SolverState;
  animationSpeed: number;
  onChangeSpeed: (speed: number) => void;
  onScramble: () => void;
  onReset: () => void;
  onStartAutoSolve: () => void;
  onPauseResume: () => void;
  onStepForward: () => void;
}

export function formatTimer(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSecs = Math.floor(totalTenths / 10);
  const secs = totalSecs % 60;
  const mins = Math.floor(totalSecs / 60);
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  return `${mm}:${ss}.${tenths}`;
}

export const AISolverPanel: React.FC<AISolverPanelProps> = ({
  isScrambled,
  isSolved,
  justWon,
  moveCount,
  elapsedMs,
  isBusy,
  solverState,
  animationSpeed,
  onChangeSpeed,
  onScramble,
  onReset,
  onStartAutoSolve,
  onPauseResume,
  onStepForward,
}) => {
  const solverActive =
    solverState.status === 'running' || solverState.status === 'paused';
  const totalSteps = solverState.plan.length;
  const completedSteps = Math.min(solverState.currentIndex, totalSteps);
  const progressPct =
    totalSteps > 0 ? Math.round((completedSteps / totalSteps) * 100) : 0;
  const currentMove =
    completedSteps < totalSteps ? solverState.plan[completedSteps] : null;

  return (
    <section aria-label="Free Play and AI Auto-Solver" className="space-y-2.5">
      {/* Celebratory Win Banner */}
      {justWon && isSolved && (
        <div className="flex items-center gap-2.5 rounded-xl border border-emerald-400/40 bg-emerald-500/15 px-3 py-2 text-emerald-100 shadow-[0_8px_24px_-6px_rgba(16,185,129,0.35)]">
          <Trophy className="h-4 w-4 shrink-0 text-emerald-400" />
          <p className="text-xs font-semibold truncate">
            Solved in {formatTimer(elapsedMs)} · {moveCount} moves!
          </p>
        </div>
      )}

      {/* Primary Action Buttons */}
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={onScramble}
          disabled={isBusy || solverActive}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-sky-400/40 bg-gradient-to-b from-sky-500/25 to-sky-600/20 px-3 py-2 text-xs sm:text-sm font-semibold text-sky-100 shadow-[0_6px_18px_-3px_rgba(14,165,233,0.35),inset_0_1px_0_rgba(255,255,255,0.18)] transition-all hover:from-sky-500/35 hover:to-sky-600/30 active:translate-y-[1px] active:shadow-sm disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
        >
          <Shuffle className="h-3.5 w-3.5 shrink-0 text-sky-300" />
          <span className="truncate">Scramble</span>
        </button>

        <button
          type="button"
          onClick={onReset}
          disabled={isBusy && !solverActive}
          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-gradient-to-b from-slate-800 to-slate-900 px-3 py-2 text-xs sm:text-sm font-semibold text-slate-100 shadow-[0_6px_16px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all hover:from-slate-700 hover:to-slate-800 active:translate-y-[1px] active:shadow-sm disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
        >
          <RotateCcw className="h-3.5 w-3.5 shrink-0 text-slate-300" />
          <span>Reset</span>
        </button>
      </div>

      {/* AI Auto-Solve CTA */}
      <button
        type="button"
        onClick={onStartAutoSolve}
        disabled={
          isSolved ||
          (!isScrambled && moveCount === 0) ||
          solverActive ||
          isBusy
        }
        className="flex min-h-[42px] w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-b from-emerald-400 to-emerald-500 px-4 py-2 text-xs sm:text-sm font-bold text-slate-950 shadow-[0_10px_26px_-4px_rgba(16,185,129,0.55),inset_0_1px_0_rgba(255,255,255,0.45)] transition-all hover:from-emerald-300 hover:to-emerald-400 active:translate-y-[1px] active:shadow-md disabled:cursor-not-allowed disabled:from-slate-800 disabled:to-slate-900 disabled:text-slate-500 disabled:shadow-[0_4px_12px_rgba(0,0,0,0.35)]"
      >
        <Sparkles className="h-4 w-4 shrink-0" />
        <span>AI Auto-Solve</span>
      </button>

      {/* AI Solver Playback & Speed Controls */}
      <div className="space-y-2 rounded-xl border border-white/10 bg-[#090f1d] p-2.5 sm:p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)]">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 text-xs font-medium text-slate-300">
            <Gauge className="h-3.5 w-3.5 text-sky-400" />
            <span>Speed</span>
          </div>
          <input
            type="range"
            min="0.5"
            max="3"
            step="0.25"
            value={animationSpeed}
            onChange={(e) => onChangeSpeed(parseFloat(e.target.value))}
            aria-label="Animation Speed"
            className="h-1.5 flex-1 cursor-pointer appearance-none rounded-lg bg-slate-800 accent-emerald-400"
          />
          <span className="font-mono text-xs font-semibold text-sky-300 tabular-nums w-9 text-right">
            {animationSpeed.toFixed(1)}x
          </span>
        </div>

        {totalSteps > 0 && (
          <div className="space-y-2 border-t border-white/10 pt-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] text-slate-400">Move:</span>
                <span className="rounded-md bg-emerald-500/20 px-1.5 py-0.5 font-mono text-xs font-bold text-emerald-300">
                  {currentMove ?? 'Done'}
                </span>
              </div>
              <span className="font-mono text-[11px] text-slate-300 tabular-nums">
                {completedSteps} / {totalSteps} ({progressPct}%)
              </span>
            </div>

            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-400 transition-all duration-150"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {solverActive && (
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onPauseResume}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-gradient-to-b from-slate-800 to-slate-900 px-2.5 py-1 text-xs font-semibold text-slate-100 shadow-[0_5px_14px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all hover:from-slate-700 hover:to-slate-800 active:translate-y-[1px]"
                >
                  {solverState.status === 'running' ? (
                    <>
                      <Pause className="h-3.5 w-3.5" />
                      <span>Pause</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" />
                      <span>Resume</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  onClick={onStepForward}
                  disabled={solverState.status === 'running' || isBusy}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-100 shadow-[0_5px_14px_rgba(14,165,233,0.3)] transition-all hover:bg-sky-500/30 active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
                >
                  <StepForward className="h-3.5 w-3.5" />
                  <span>Step Forward</span>
                </button>
              </div>
            )}

            <div className="flex max-h-12 flex-wrap gap-1 overflow-y-auto pt-0.5">
              {solverState.plan.map((m, i) => {
                const isDone = i < completedSteps;
                const isCurrent = i === completedSteps && solverActive;
                return (
                  <span
                    key={`${m}-${i}`}
                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold ${
                      isCurrent
                        ? 'bg-emerald-500 text-slate-950 shadow-[0_2px_8px_rgba(16,185,129,0.5)]'
                        : isDone
                          ? 'bg-slate-800/60 text-slate-500 line-through'
                          : 'bg-slate-800 text-slate-200'
                    }`}
                  >
                    {m}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
