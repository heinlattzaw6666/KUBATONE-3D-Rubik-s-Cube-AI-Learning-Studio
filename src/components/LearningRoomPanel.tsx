import React from 'react';
import {
  Play,
  RotateCw,
  Lightbulb,
  CheckCircle2,
  AlertCircle,
  GraduationCap,
} from 'lucide-react';
import type { Lesson, LessonCategory, MoveNotation } from '../types/cube';
import { CURRICULUM_LESSONS } from '../utils/cubeLogic';

export type CoachingPhase =
  | 'idle'
  | 'demo'
  | 'user_turn'
  | 'success'
  | 'error_undo'
  | 'completed';

interface LearningRoomPanelProps {
  activeCategory: LessonCategory;
  onSelectCategory: (cat: LessonCategory) => void;
  selectedLesson: Lesson;
  onSelectLesson: (lesson: Lesson) => void;
  stepIndex: number;
  phase: CoachingPhase;
  hintEnabled: boolean;
  onToggleHint: () => void;
  onReplayDemo: () => void;
  onRestartLesson: () => void;
  lastWrongMove: MoveNotation | null;
}

const CATEGORIES: Array<{
  id: LessonCategory;
  labelEn: string;
}> = [
  { id: 'beginner', labelEn: 'Beginner' },
  { id: 'intermediate', labelEn: 'Intermediate' },
  { id: 'advanced', labelEn: 'Advanced' },
];

export const LearningRoomPanel: React.FC<LearningRoomPanelProps> = ({
  activeCategory,
  onSelectCategory,
  selectedLesson,
  onSelectLesson,
  stepIndex,
  phase,
  hintEnabled,
  onToggleHint,
  onReplayDemo,
  onRestartLesson,
  lastWrongMove,
}) => {
  const lessonsInTab = CURRICULUM_LESSONS.filter(
    (l) => l.category === activeCategory
  );
  const currentStep =
    stepIndex < selectedLesson.steps.length
      ? selectedLesson.steps[stepIndex]
      : null;

  return (
    <section aria-label="Interactive AI Learning Room" className="space-y-2.5">
      {/* Curriculum Category Tabs */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-white/10 bg-[#070b14] p-1 shadow-[0_6px_18px_rgba(0,0,0,0.45)]">
        {CATEGORIES.map((cat) => {
          const active = cat.id === activeCategory;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-center transition-all active:translate-y-[1px] ${
                active
                  ? 'bg-emerald-500 text-slate-950 shadow-[0_4px_14px_rgba(16,185,129,0.45)]'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <span className="text-[11px] font-semibold leading-none truncate">
                {cat.labelEn}
              </span>
            </button>
          );
        })}
      </div>

      {/* Compact Horizontal Lesson Selector Pills */}
      <div className="flex flex-wrap gap-1.5">
        {lessonsInTab.map((lesson) => {
          const isSelected = lesson.id === selectedLesson.id;
          return (
            <button
              key={lesson.id}
              type="button"
              onClick={() => onSelectLesson(lesson)}
              className={`flex-1 min-w-[115px] rounded-lg border px-2.5 py-1.5 text-left transition-all active:translate-y-[1px] ${
                isSelected
                  ? 'border-emerald-400/60 bg-emerald-500/15 text-white shadow-[0_4px_14px_-4px_rgba(16,185,129,0.4)]'
                  : 'border-white/10 bg-[#090f1d] text-slate-300 shadow-[0_3px_10px_rgba(0,0,0,0.4)] hover:border-white/25 hover:bg-slate-800/70'
              }`}
            >
              <p className="truncate text-[11px] font-semibold leading-tight">
                {lesson.titleEn}
              </p>
              <p className="truncate text-[10px] font-mono text-emerald-400 leading-tight mt-0.5">
                {lesson.algorithmDisplay}
              </p>
            </button>
          );
        })}
      </div>

      {/* Active Coaching Card */}
      <div className="space-y-2 rounded-xl border border-white/10 bg-[#090f1d] p-2.5 sm:p-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-white">
              {selectedLesson.titleEn}
            </p>
            <p className="truncate text-[11px] text-slate-400">
              {selectedLesson.descriptionEn}
            </p>
          </div>
          <button
            type="button"
            onClick={onRestartLesson}
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-gradient-to-b from-slate-800 to-slate-900 px-2 py-1 text-[11px] font-semibold text-slate-100 shadow-[0_4px_12px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all hover:from-slate-700 hover:to-slate-800 active:translate-y-[1px]"
            title="Restart this lesson"
          >
            <RotateCw className="h-3 w-3" />
            <span>Restart</span>
          </button>
        </div>

        {/* Step Sequence Progress Strip */}
        <div className="flex max-h-12 flex-wrap items-center gap-1 overflow-y-auto">
          {selectedLesson.steps.map((s, idx) => {
            const done = idx < stepIndex || phase === 'completed';
            const current = idx === stepIndex && phase !== 'completed';
            return (
              <span
                key={`${s.move}-${idx}`}
                className={`rounded px-1.5 py-0.5 font-mono text-[11px] font-bold transition-colors ${
                  done
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : current
                      ? 'bg-sky-500 text-slate-950 shadow-[0_2px_10px_rgba(14,165,233,0.5)] ring-1 ring-sky-400/60'
                      : 'bg-slate-800 text-slate-400'
                }`}
              >
                {s.move}
              </span>
            );
          })}
        </div>

        {/* Dynamic Tutor Status Banner */}
        {phase === 'demo' && currentStep && (
          <div className="flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/15 px-2.5 py-1.5 text-sky-100">
            <Play className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <p className="truncate text-[11px] font-semibold">
              AI Demo ({currentStep.move}) · {currentStep.hintEn}
            </p>
          </div>
        )}

        {phase === 'user_turn' && currentStep && (
          <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-500/15 px-2.5 py-1.5 text-amber-100">
            <GraduationCap className="h-3.5 w-3.5 shrink-0 text-amber-400" />
            <p className="truncate text-[11px] font-semibold">
              Your Turn — Perform 1 move
              {hintEnabled ? ` · ${currentStep.hintEn}` : ''}
            </p>
          </div>
        )}

        {phase === 'success' && (
          <div className="flex items-center gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-2.5 py-1.5 text-emerald-100">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <p className="truncate text-[11px] font-semibold">
              Correct! 🎉 Advancing to next step
            </p>
          </div>
        )}

        {phase === 'error_undo' && (
          <div className="flex items-center gap-2 rounded-lg border border-rose-500/50 bg-rose-500/20 px-2.5 py-1.5 text-rose-100">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-rose-400" />
            <p className="truncate text-[11px] font-semibold">
              Wrong move ({lastWrongMove}) — Undoing...
            </p>
          </div>
        )}

        {phase === 'completed' && (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-500/50 bg-emerald-500/20 px-2.5 py-1.5 text-emerald-100">
            <div className="flex items-center gap-1.5 min-w-0">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <p className="truncate text-[11px] font-bold">
                Lesson Complete! 🎉
              </p>
            </div>
            <button
              type="button"
              onClick={onRestartLesson}
              className="shrink-0 rounded-md bg-emerald-500 px-2 py-1 text-[11px] font-bold text-slate-950 shadow-[0_3px_10px_rgba(16,185,129,0.45)] hover:bg-emerald-400"
            >
              Again
            </button>
          </div>
        )}

        {/* Hint & Replay Demo Controls */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={onToggleHint}
            disabled={phase === 'completed'}
            className={`inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-all active:translate-y-[1px] disabled:opacity-45 disabled:shadow-none ${
              hintEnabled
                ? 'border-amber-400 bg-amber-500/25 text-amber-100 shadow-[0_6px_16px_rgba(245,158,11,0.35),inset_0_1px_0_rgba(255,255,255,0.18)]'
                : 'border-white/15 bg-gradient-to-b from-slate-800 to-slate-900 text-slate-200 shadow-[0_5px_14px_rgba(0,0,0,0.5),inset_0_1px_0_rgba(255,255,255,0.1)] hover:from-slate-700 hover:to-slate-800'
            }`}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span>Hint</span>
          </button>

          <button
            type="button"
            onClick={onReplayDemo}
            disabled={phase === 'demo' || phase === 'completed'}
            className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2.5 py-1 text-xs font-semibold text-sky-100 shadow-[0_5px_16px_rgba(14,165,233,0.3),inset_0_1px_0_rgba(255,255,255,0.14)] transition-all hover:bg-sky-500/30 active:translate-y-[1px] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Replay Demo</span>
          </button>
        </div>
      </div>
    </section>
  );
};
