import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Volume2,
  VolumeX,
  GraduationCap,
  Sparkles,
  Gamepad2,
  Shuffle,
  RotateCcw,
  Lightbulb,
  Play,
} from 'lucide-react';
import {
  Cube3DCanvas,
  type Cube3DHandle,
} from './components/Cube3DCanvas';
import { ControlPad } from './components/ControlPad';
import {
  AISolverPanel,
  formatTimer,
  type SolverState,
} from './components/AISolverPanel';
import {
  LearningRoomPanel,
  type CoachingPhase,
} from './components/LearningRoomPanel';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import type {
  AppMode,
  InteractionMode,
  Lesson,
  LessonCategory,
  MoveNotation,
  NotationMode,
} from './types/cube';
import {
  CURRICULUM_LESSONS,
  computeCleanSolution,
  generateScramble,
  invertMove,
} from './utils/cubeLogic';
import { soundEngine } from './utils/sound';

export default function App() {
  const cubeRef = useRef<Cube3DHandle | null>(null);

  // Global App & UI State
  const [appMode, setAppMode] = useState<AppMode>('freeplay');
  const [mobileDeckTab, setMobileDeckTab] = useState<'pad' | 'panel'>('pad');
  const [interactionMode, setInteractionMode] =
    useState<InteractionMode>('swipe');
  const [notationMode, setNotationMode] = useState<NotationMode>('beginner');
  const [muted, setMuted] = useState(false);
  const [hoveredMove, setHoveredMove] = useState<MoveNotation | null>(null);
  const [cubeAnimating, setCubeAnimating] = useState(false);

  // Free Play & AI Solver State
  const [, setMoveHistory] = useState<MoveNotation[]>([]);
  const moveHistoryRef = useRef<MoveNotation[]>([]);
  const [isScrambled, setIsScrambled] = useState(false);
  const [isSolved, setIsSolved] = useState(true);
  const [justWon, setJustWon] = useState(false);
  const [userMoveCount, setUserMoveCount] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);
  const timerStartRef = useRef<number | null>(null);

  const [animationSpeed, setAnimationSpeed] = useState(1.5);
  const animationSpeedRef = useRef(animationSpeed);
  animationSpeedRef.current = animationSpeed;

  const [solverState, setSolverState] = useState<SolverState>({
    status: 'idle',
    plan: [],
    currentIndex: 0,
  });
  const solverStateRef = useRef(solverState);
  solverStateRef.current = solverState;
  const solverSessionRef = useRef(0);

  // Learning Room State
  const [activeCategory, setActiveCategory] =
    useState<LessonCategory>('beginner');
  const [selectedLesson, setSelectedLesson] = useState<Lesson>(
    CURRICULUM_LESSONS[0]
  );
  const [lessonStepIndex, setLessonStepIndex] = useState(0);
  const [coachingPhase, setCoachingPhase] = useState<CoachingPhase>('idle');
  const [hintEnabled, setHintEnabled] = useState(false);
  const [lastWrongMove, setLastWrongMove] = useState<MoveNotation | null>(null);
  const coachingSessionRef = useRef(0);
  const coachingTimerRef = useRef<number | null>(null);

  // Refs for stable keyboard/swipe handlers
  const appModeRef = useRef(appMode);
  appModeRef.current = appMode;
  const coachingPhaseRef = useRef(coachingPhase);
  coachingPhaseRef.current = coachingPhase;
  const lessonStepIndexRef = useRef(lessonStepIndex);
  lessonStepIndexRef.current = lessonStepIndex;
  const selectedLessonRef = useRef(selectedLesson);
  selectedLessonRef.current = selectedLesson;

  // Live Solve Timer Effect
  useEffect(() => {
    if (!timerRunning) return;
    timerStartRef.current = performance.now() - elapsedMs;
    const id = window.setInterval(() => {
      if (timerStartRef.current !== null) {
        setElapsedMs(performance.now() - timerStartRef.current);
      }
    }, 50);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const toggleMute = () => {
    setMuted((prev) => {
      const next = !prev;
      soundEngine.setMuted(next);
      return next;
    });
  };

  const clearCoachingTimers = useCallback(() => {
    if (coachingTimerRef.current !== null) {
      window.clearTimeout(coachingTimerRef.current);
      coachingTimerRef.current = null;
    }
  }, []);

  const runStepDemo = useCallback(
    (lesson: Lesson, stepIdx: number, token: number) => {
      clearCoachingTimers();
      if (coachingSessionRef.current !== token) return;
      const step = lesson.steps[stepIdx];
      if (!step || !cubeRef.current) return;

      setCoachingPhase('demo');
      setLastWrongMove(null);

      coachingTimerRef.current = window.setTimeout(() => {
        if (coachingSessionRef.current !== token) return;
        cubeRef.current?.enqueueMoves([step.move], {
          speed: 0.9,
          onComplete: () => {
            if (coachingSessionRef.current !== token) return;
            coachingTimerRef.current = window.setTimeout(() => {
              if (coachingSessionRef.current !== token) return;
              cubeRef.current?.enqueueMoves([invertMove(step.move)], {
                speed: 1.15,
                silent: true,
                onComplete: () => {
                  if (coachingSessionRef.current !== token) return;
                  setCoachingPhase('user_turn');
                },
              });
            }, 520);
          },
        });
      }, 220);
    },
    [clearCoachingTimers]
  );

  const startLesson = useCallback(
    (lesson: Lesson) => {
      coachingSessionRef.current += 1;
      const token = coachingSessionRef.current;
      clearCoachingTimers();
      cubeRef.current?.clearQueue();
      cubeRef.current?.resetCube();

      if (lesson.setupInverse) {
        const inverseMoves = lesson.steps
          .map((s) => s.move)
          .reverse()
          .map(invertMove);
        cubeRef.current?.applyInstantMoves(inverseMoves);
      }

      setSelectedLesson(lesson);
      setLessonStepIndex(0);
      setLastWrongMove(null);
      setCoachingPhase('demo');
      runStepDemo(lesson, 0, token);
    },
    [clearCoachingTimers, runStepDemo]
  );

  const handleSwitchAppMode = (nextMode: AppMode) => {
    if (nextMode === appMode) return;
    solverSessionRef.current += 1;
    setSolverState({ status: 'idle', plan: [], currentIndex: 0 });
    setTimerRunning(false);
    cubeRef.current?.clearQueue();
    setHoveredMove(null);

    if (nextMode === 'learning') {
      setAppMode('learning');
      window.setTimeout(() => startLesson(selectedLessonRef.current), 20);
    } else {
      coachingSessionRef.current += 1;
      clearCoachingTimers();
      setCoachingPhase('idle');
      setHintEnabled(false);
      setAppMode('freeplay');
      cubeRef.current?.resetCube();
      moveHistoryRef.current = [];
      setMoveHistory([]);
      setIsScrambled(false);
      setIsSolved(true);
      setJustWon(false);
      setUserMoveCount(0);
      setElapsedMs(0);
    }
  };

  const handleScramble = () => {
    if (cubeRef.current?.isAnimating()) return;
    solverSessionRef.current += 1;
    setSolverState({ status: 'idle', plan: [], currentIndex: 0 });
    setTimerRunning(false);
    setElapsedMs(0);
    setUserMoveCount(0);
    setJustWon(false);

    const scramble = generateScramble(20);
    const nextHistory = [...moveHistoryRef.current, ...scramble];
    moveHistoryRef.current = nextHistory;
    setMoveHistory(nextHistory);
    setIsScrambled(true);
    setIsSolved(false);

    cubeRef.current?.enqueueMoves(scramble, {
      speed: 2.8,
      onComplete: () => {
        const solvedNow = cubeRef.current?.isSolved() ?? false;
        setIsSolved(solvedNow);
      },
    });
  };

  const handleReset = () => {
    solverSessionRef.current += 1;
    setSolverState({ status: 'idle', plan: [], currentIndex: 0 });
    setTimerRunning(false);
    setElapsedMs(0);
    setUserMoveCount(0);
    setJustWon(false);
    setIsScrambled(false);
    setIsSolved(true);
    moveHistoryRef.current = [];
    setMoveHistory([]);
    cubeRef.current?.resetCube();
  };

  const executeSolverStep = useCallback(
    (
      plan: MoveNotation[],
      index: number,
      sessionToken: number,
      stepOnly = false
    ) => {
      if (solverSessionRef.current !== sessionToken) return;
      if (index >= plan.length) {
        setSolverState({ status: 'done', plan, currentIndex: plan.length });
        moveHistoryRef.current = [];
        setMoveHistory([]);
        setIsScrambled(false);
        const solvedNow = cubeRef.current?.isSolved() ?? true;
        setIsSolved(solvedNow);
        if (solvedNow) {
          setJustWon(true);
          soundEngine.playWin();
        }
        return;
      }

      const move = plan[index];
      cubeRef.current?.enqueueMoves([move], {
        speed: animationSpeedRef.current,
        onComplete: () => {
          if (solverSessionRef.current !== sessionToken) return;
          const nextIndex = index + 1;
          setUserMoveCount((c) => c + 1);

          if (nextIndex >= plan.length) {
            setSolverState({ status: 'done', plan, currentIndex: nextIndex });
            moveHistoryRef.current = [];
            setMoveHistory([]);
            setIsScrambled(false);
            const solvedNow = cubeRef.current?.isSolved() ?? true;
            setIsSolved(solvedNow);
            if (solvedNow) {
              setJustWon(true);
              soundEngine.playWin();
            }
            return;
          }

          if (stepOnly || solverStateRef.current.status === 'paused') {
            setSolverState({
              status: 'paused',
              plan,
              currentIndex: nextIndex,
            });
          } else {
            setSolverState({
              status: 'running',
              plan,
              currentIndex: nextIndex,
            });
            executeSolverStep(plan, nextIndex, sessionToken, false);
          }
        },
      });
    },
    []
  );

  const handleStartAutoSolve = () => {
    if (cubeRef.current?.isAnimating()) return;
    const plan = computeCleanSolution(moveHistoryRef.current);
    if (plan.length === 0) return;

    setTimerRunning(false);
    setJustWon(false);
    solverSessionRef.current += 1;
    const token = solverSessionRef.current;

    const initialState: SolverState = {
      status: 'running',
      plan,
      currentIndex: 0,
    };
    solverStateRef.current = initialState;
    setSolverState(initialState);
    executeSolverStep(plan, 0, token, false);
  };

  const handlePauseResumeSolver = () => {
    const cur = solverStateRef.current;
    if (cur.status === 'running') {
      const next: SolverState = { ...cur, status: 'paused' };
      solverStateRef.current = next;
      setSolverState(next);
    } else if (cur.status === 'paused') {
      solverSessionRef.current += 1;
      const token = solverSessionRef.current;
      const next: SolverState = { ...cur, status: 'running' };
      solverStateRef.current = next;
      setSolverState(next);
      if (!cubeRef.current?.isAnimating()) {
        executeSolverStep(cur.plan, cur.currentIndex, token, false);
      }
    }
  };

  const handleStepForwardSolver = () => {
    const cur = solverStateRef.current;
    if (cur.status !== 'paused' || cubeRef.current?.isAnimating()) return;
    solverSessionRef.current += 1;
    const token = solverSessionRef.current;
    executeSolverStep(cur.plan, cur.currentIndex, token, true);
  };

  const handleUserMove = useCallback(
    (move: MoveNotation) => {
      if (!cubeRef.current || cubeRef.current.isAnimating()) return;

      if (appModeRef.current === 'freeplay') {
        const solverSt = solverStateRef.current.status;
        if (solverSt === 'running' || solverSt === 'paused') return;

        if (!timerRunning && isScrambled) {
          setTimerRunning(true);
        }
        setJustWon(false);
        const nextHistory = [...moveHistoryRef.current, move];
        moveHistoryRef.current = nextHistory;
        setMoveHistory(nextHistory);
        setUserMoveCount((c) => c + 1);

        cubeRef.current.enqueueMoves([move], {
          speed: animationSpeedRef.current,
          onComplete: () => {
            const solvedNow = cubeRef.current?.isSolved() ?? false;
            setIsSolved(solvedNow);
            if (solvedNow) {
              setTimerRunning(false);
              setIsScrambled(false);
              setJustWon(true);
              moveHistoryRef.current = [];
              setMoveHistory([]);
              soundEngine.playWin();
            }
          },
        });
        return;
      }

      if (coachingPhaseRef.current !== 'user_turn') return;
      const token = coachingSessionRef.current;
      const lesson = selectedLessonRef.current;
      const idx = lessonStepIndexRef.current;
      const expected = lesson.steps[idx]?.move;
      if (!expected) return;

      cubeRef.current.enqueueMoves([move], {
        speed: 1.35,
        onComplete: () => {
          if (coachingSessionRef.current !== token) return;
          if (move === expected) {
            soundEngine.playSuccess();
            if (idx + 1 >= lesson.steps.length) {
              setCoachingPhase('completed');
              setHintEnabled(false);
              soundEngine.playWin();
            } else {
              setCoachingPhase('success');
              const nextIdx = idx + 1;
              coachingTimerRef.current = window.setTimeout(() => {
                if (coachingSessionRef.current !== token) return;
                setLessonStepIndex(nextIdx);
                runStepDemo(lesson, nextIdx, token);
              }, 600);
            }
          } else {
            soundEngine.playError();
            setLastWrongMove(move);
            setCoachingPhase('error_undo');
            coachingTimerRef.current = window.setTimeout(() => {
              if (coachingSessionRef.current !== token) return;
              cubeRef.current?.enqueueMoves([invertMove(move)], {
                speed: 1.25,
                onComplete: () => {
                  if (coachingSessionRef.current !== token) return;
                  setCoachingPhase('user_turn');
                },
              });
            }, 460);
          }
        },
      });
    },
    [isScrambled, runStepDemo, timerRunning]
  );

  // Global Keyboard Shortcuts: U D L R F B (+ Shift for prime)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable)
      ) {
        return;
      }
      const upper = e.key.toUpperCase();
      if (['U', 'D', 'L', 'R', 'F', 'B'].includes(upper)) {
        e.preventDefault();
        cubeRef.current?.touchIdleTimer();
        const move = (e.shiftKey ? `${upper}'` : upper) as MoveNotation;
        handleUserMove(move);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUserMove]);

  const handleSelectCategory = (cat: LessonCategory) => {
    setActiveCategory(cat);
    const firstInCat = CURRICULUM_LESSONS.find((l) => l.category === cat);
    if (firstInCat) {
      startLesson(firstInCat);
    }
  };

  const currentLessonStepMove =
    appMode === 'learning' &&
    lessonStepIndex < selectedLesson.steps.length &&
    coachingPhase === 'user_turn'
      ? selectedLesson.steps[lessonStepIndex].move
      : null;

  const activePreviewMove =
    appMode === 'learning' && hintEnabled && currentLessonStepMove
      ? currentLessonStepMove
      : hoveredMove;

  const controlsDisabled =
    cubeAnimating ||
    solverState.status === 'running' ||
    solverState.status === 'paused' ||
    (appMode === 'learning' && coachingPhase !== 'user_turn');

  const solverActive =
    solverState.status === 'running' || solverState.status === 'paused';

  return (
    <div className="h-dvh w-full overflow-hidden bg-[#070b14] text-slate-100 flex flex-col">
      {/* Slim Single-Row Header */}
      <header className="shrink-0 border-b border-white/10 bg-[#0a101d]/95 px-3 sm:px-5 py-2 shadow-[0_6px_24px_rgba(0,0,0,0.45)]">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-2 sm:gap-4">
          {/* Zone 1: Brand Title */}
          <div className="flex items-center gap-2 whitespace-nowrap shrink-0">
            <img
              src="/assets/aistudio/Kubatone_d0a56d60.png"
              alt="KUBATONE logo"
              className="h-7 w-7 rounded-lg object-cover border border-emerald-400/35 shadow-[0_4px_14px_rgba(16,185,129,0.3)]"
            />
            <span className="text-sm sm:text-base font-bold tracking-tight text-white">
              KUBATONE
            </span>
          </div>

          {/* Zone 2: Mode Switcher */}
          <nav
            aria-label="Application Modes"
            className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#070b14] p-0.5 sm:p-1 shadow-[0_4px_14px_rgba(0,0,0,0.5)]"
          >
            <button
              type="button"
              onClick={() => handleSwitchAppMode('freeplay')}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold transition-all active:translate-y-[1px] ${
                appMode === 'freeplay'
                  ? 'bg-emerald-500 text-slate-950 shadow-[0_4px_14px_rgba(16,185,129,0.45)]'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <Sparkles className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span>Free Play</span>
              <span className="hidden md:inline">& AI Solver</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchAppMode('learning')}
              className={`inline-flex items-center gap-1 whitespace-nowrap shrink-0 rounded-lg px-2 sm:px-3 py-1 text-[11px] sm:text-xs font-semibold transition-all active:translate-y-[1px] ${
                appMode === 'learning'
                  ? 'bg-emerald-500 text-slate-950 shadow-[0_4px_14px_rgba(16,185,129,0.45)]'
                  : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
              }`}
            >
              <GraduationCap className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
              <span className="hidden sm:inline">Learning Room</span>
              <span className="sm:hidden">Learn</span>
            </button>
          </nav>

          {/* Zone 3: Audio & Install */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
              className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg border border-white/15 bg-gradient-to-b from-slate-800 to-slate-900 px-2.5 py-1.5 text-xs font-semibold text-slate-200 shadow-[0_5px_14px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.12)] transition-all hover:from-slate-700 hover:to-slate-800 hover:text-white active:translate-y-[1px]"
            >
              {muted ? (
                <>
                  <VolumeX className="h-3.5 w-3.5 text-slate-400" />
                  <span className="hidden md:inline">Muted</span>
                </>
              ) : (
                <>
                  <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="hidden md:inline">Sound On</span>
                </>
              )}
            </button>

            <PWAInstallButton />
          </div>
        </div>
      </header>

      {/* Main Single-Frame Workspace (Zero Page Scroll on Mobile, Laptop & Desktop) */}
      <main className="mx-auto w-full max-w-[1440px] flex-1 min-h-0 p-2 sm:p-3 lg:p-4">
        <div className="flex flex-col lg:grid lg:grid-cols-12 gap-2 sm:gap-3 lg:gap-4 h-full min-h-0">
          {/* 3D Cube Viewport (flex-1 on Mobile, Full Height Left Column on Laptop/Desktop) */}
          <div className="flex-1 min-h-[200px] lg:col-span-7 lg:h-full lg:min-h-0">
            <Cube3DCanvas
              ref={cubeRef}
              interactionMode={interactionMode}
              onChangeInteractionMode={setInteractionMode}
              previewMove={activePreviewMove}
              onUserSwipeMove={handleUserMove}
              onAnimationStateChange={setCubeAnimating}
              disabled={controlsDisabled}
              timerLabel={
                appMode === 'freeplay' ? formatTimer(elapsedMs) : undefined
              }
              movesLabel={
                appMode === 'freeplay' ? `${userMoveCount} Moves` : undefined
              }
            />
          </div>

          {/* Right Column (Desktop/Laptop) / Bottom Deck (Mobile) */}
          <aside className="shrink-0 lg:col-span-5 lg:h-full lg:min-h-0 flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0d1424] p-2.5 sm:p-3.5 shadow-[0_24px_60px_-15px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.08)]">
            {/* Mobile-only Compact Deck Switcher + Quick Bar (< lg) */}
            <div className="lg:hidden mb-2 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-[#070b14] p-0.5">
                  <button
                    type="button"
                    onClick={() => setMobileDeckTab('pad')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      mobileDeckTab === 'pad'
                        ? 'bg-emerald-500 text-slate-950 shadow-[0_3px_10px_rgba(16,185,129,0.4)]'
                        : 'text-slate-300'
                    }`}
                  >
                    <Gamepad2 className="h-3 w-3" />
                    <span>Control Pad</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setMobileDeckTab('panel')}
                    className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold transition-all ${
                      mobileDeckTab === 'panel'
                        ? 'bg-sky-500 text-slate-950 shadow-[0_3px_10px_rgba(14,165,233,0.4)]'
                        : 'text-slate-300'
                    }`}
                  >
                    <Sparkles className="h-3 w-3" />
                    <span>
                      {appMode === 'freeplay' ? 'AI Solver' : 'Lessons'}
                    </span>
                  </button>
                </div>

                {/* Quick Action Strip visible right beside tab switcher when Pad is active */}
                {appMode === 'freeplay' ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={handleScramble}
                      disabled={cubeAnimating || solverActive}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/20 px-2 py-1 text-[11px] font-semibold text-sky-100 shadow-[0_3px_10px_rgba(14,165,233,0.25)] disabled:opacity-45"
                    >
                      <Shuffle className="h-3 w-3" />
                      <span>Scramble</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleStartAutoSolve}
                      disabled={
                        isSolved || !isScrambled || solverActive || cubeAnimating
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-500 px-2 py-1 text-[11px] font-bold text-slate-950 shadow-[0_3px_10px_rgba(16,185,129,0.35)] disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none"
                    >
                      <Sparkles className="h-3 w-3" />
                      <span>AI</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleReset}
                      className="inline-flex items-center rounded-lg border border-white/15 bg-slate-800 p-1.5 text-slate-200 shadow-sm"
                      title="Reset"
                    >
                      <RotateCcw className="h-3 w-3" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setHintEnabled((h) => !h)}
                      disabled={coachingPhase === 'completed'}
                      className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold ${
                        hintEnabled
                          ? 'border-amber-400 bg-amber-500/25 text-amber-100'
                          : 'border-white/15 bg-slate-800 text-slate-200'
                      }`}
                    >
                      <Lightbulb className="h-3 w-3" />
                      <span>Hint</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        runStepDemo(
                          selectedLesson,
                          lessonStepIndex,
                          coachingSessionRef.current
                        )
                      }
                      disabled={
                        coachingPhase === 'demo' ||
                        coachingPhase === 'completed'
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-sky-500/20 px-2 py-1 text-[11px] font-semibold text-sky-100 disabled:opacity-45"
                    >
                      <Play className="h-3 w-3" />
                      <span>Demo</span>
                    </button>
                  </div>
                )}
              </div>

              {/* Mobile 1-line live Learning Tutor status when Control Pad is active */}
              {appMode === 'learning' && mobileDeckTab === 'pad' && (
                <div className="rounded-lg border border-white/10 bg-[#090f1d] px-2.5 py-1 text-[11px] font-medium text-slate-200 truncate">
                  {coachingPhase === 'demo' &&
                    `AI Demo: ${selectedLesson.steps[lessonStepIndex]?.move ?? ''}`}
                  {coachingPhase === 'user_turn' &&
                    `Your turn — make 1 move (${lessonStepIndex + 1}/${selectedLesson.steps.length})`}
                  {coachingPhase === 'success' && 'Correct! 🎉'}
                  {coachingPhase === 'error_undo' &&
                    `Wrong move (${lastWrongMove}) — Undoing...`}
                  {coachingPhase === 'completed' && 'Lesson Complete! 🎉'}
                </div>
              )}
            </div>

            {/* Intelligence Panel: Always visible on lg+, toggled on mobile */}
            <div
              className={`${
                mobileDeckTab === 'panel' ? 'block' : 'hidden'
              } lg:block lg:flex-1 lg:min-h-0 lg:overflow-y-auto lg:pr-0.5`}
            >
              {appMode === 'freeplay' ? (
                <AISolverPanel
                  isScrambled={isScrambled}
                  isSolved={isSolved}
                  justWon={justWon}
                  moveCount={userMoveCount}
                  elapsedMs={elapsedMs}
                  isBusy={cubeAnimating}
                  solverState={solverState}
                  animationSpeed={animationSpeed}
                  onChangeSpeed={setAnimationSpeed}
                  onScramble={handleScramble}
                  onReset={handleReset}
                  onStartAutoSolve={handleStartAutoSolve}
                  onPauseResume={handlePauseResumeSolver}
                  onStepForward={handleStepForwardSolver}
                />
              ) : (
                <LearningRoomPanel
                  activeCategory={activeCategory}
                  onSelectCategory={handleSelectCategory}
                  selectedLesson={selectedLesson}
                  onSelectLesson={startLesson}
                  stepIndex={lessonStepIndex}
                  phase={coachingPhase}
                  hintEnabled={hintEnabled}
                  onToggleHint={() => setHintEnabled((h) => !h)}
                  onReplayDemo={() =>
                    runStepDemo(
                      selectedLesson,
                      lessonStepIndex,
                      coachingSessionRef.current
                    )
                  }
                  onRestartLesson={() => startLesson(selectedLesson)}
                  lastWrongMove={lastWrongMove}
                />
              )}
            </div>

            {/* Control Pad: Always visible on lg+, active tab on mobile */}
            <div
              className={`${
                mobileDeckTab === 'pad' ? 'block' : 'hidden'
              } lg:block shrink-0 lg:mt-2.5 lg:border-t lg:border-white/10 lg:pt-2.5`}
            >
              <ControlPad
                notationMode={notationMode}
                onChangeNotationMode={setNotationMode}
                onMove={handleUserMove}
                onHoverMove={setHoveredMove}
                disabled={controlsDisabled}
                highlightedMove={
                  appMode === 'learning' &&
                  hintEnabled &&
                  coachingPhase === 'user_turn'
                    ? currentLessonStepMove
                    : null
                }
              />
            </div>
          </aside>
        </div>
      </main>

      <OfflineIndicator />
    </div>
  );
}
