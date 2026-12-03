import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, HelpCircle, Lightbulb } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { GUIDED_LESSONS, PRACTICAL_CHALLENGES } from '../data/learningContent';
import { runCpuScheduler } from '../engine/scheduler/schedulerEngine';
import { detectDeadlockFromEdges } from '../engine/ipc/ipcEngine';
import { resolvePath } from '../engine/filesystem/vfsEngine';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const LearningWorkspace: React.FC = () => {
  const sim = useOSForgeStore((s) => s.simulation);
  const schedulerWorkload = useOSForgeStore((s) => s.schedulerWorkload);
  const schedulerAlgorithm = useOSForgeStore((s) => s.schedulerAlgorithm);
  const schedulerQuantum = useOSForgeStore((s) => s.schedulerQuantum);
  const learningProgress = useOSForgeStore((s) => s.learningProgress);
  const completeChallenge = useOSForgeStore((s) => s.completeChallenge);
  const completeLesson = useOSForgeStore((s) => s.completeLesson);
  const recordQuizAnswer = useOSForgeStore((s) => s.recordQuizAnswer);
  const setActiveWorkspace = useOSForgeStore((s) => s.setActiveWorkspace);

  const [tab, setTab] = useState<'challenges' | 'lessons'>('challenges');
  const [openHints, setOpenHints] = useState<Record<string, boolean>>({});
  const [verifyFeedback, setVerifyFeedback] = useState<Record<string, string>>({});

  const evaluateChallenge = (id: string): { passed: boolean; message: string } => {
    if (id === 'challenge-reduce-wait') {
      const fcfs = runCpuScheduler(schedulerWorkload, 'fcfs', schedulerQuantum);
      const active = runCpuScheduler(schedulerWorkload, schedulerAlgorithm, schedulerQuantum);
      if (active.metrics.avgWaitingTime < fcfs.metrics.avgWaitingTime) {
        return {
          passed: true,
          message: `Verified! ${schedulerAlgorithm.toUpperCase()} achieved Avg Waiting Time ${active.metrics.avgWaitingTime}t vs FCFS ${fcfs.metrics.avgWaitingTime}t.`,
        };
      }
      return {
        passed: false,
        message: `Current scheduler (${schedulerAlgorithm.toUpperCase()}) Avg Wait is ${active.metrics.avgWaitingTime}t; FCFS is ${fcfs.metrics.avgWaitingTime}t. Switch to SJF or SRTF in CPU Scheduling Simulator.`,
      };
    }

    if (id === 'challenge-resolve-deadlock') {
      const res = detectDeadlockFromEdges(sim.ipc.resourceEdges);
      if (!res.hasDeadlock && sim.ipc.resourceEdges.length >= 3) {
        return {
          passed: true,
          message: 'Verified! Wait-For Graph contains active allocations with zero circular deadlocks.',
        };
      }
      return {
        passed: false,
        message: 'A circular deadlock is still present in IPC Lab -> Deadlocks & Banker. Resolve the cycle first.',
      };
    }

    if (id === 'challenge-page-replacement') {
      const policyOk =
        sim.memory.replacementAlgorithm === 'lru' || sim.memory.replacementAlgorithm === 'clock';
      const hasHit = sim.memory.tlbHits >= 1;
      if (policyOk && hasHit) {
        return {
          passed: true,
          message: `Verified! Memory policy is ${sim.memory.replacementAlgorithm.toUpperCase()} with ${sim.memory.tlbHits} TLB hit(s) recorded.`,
        };
      }
      return {
        passed: false,
        message: `Status: Policy=${sim.memory.replacementAlgorithm.toUpperCase()}, TLB Hits=${sim.memory.tlbHits}. Select LRU or Clock and translate the same virtual address twice in Memory Lab.`,
      };
    }

    if (id === 'challenge-race-condition') {
      const pc = sim.ipc.producerConsumer;
      if (pc.raceConditionsDetected >= 1 && pc.synchronized) {
        return {
          passed: true,
          message: `Verified! Observed ${pc.raceConditionsDetected} race condition(s) and re-enabled Mutex protection.`,
        };
      }
      return {
        passed: false,
        message: `Status: Race Conditions Observed=${pc.raceConditionsDetected}, Synchronized=${pc.synchronized ? 'ON' : 'OFF'}. Trigger a race while OFF, then turn protection ON.`,
      };
    }

    if (id === 'challenge-fs-layout') {
      const dir = resolvePath(sim.vfs, '/projects');
      const hasFile = Boolean(
        dir &&
          dir.type === 'directory' &&
          dir.children.some((idNum) => sim.vfs.nodes[idNum]?.type === 'file')
      );
      if (sim.vfs.allocationMethod === 'indexed' && hasFile) {
        return {
          passed: true,
          message: 'Verified! Indexed allocation is active and "/projects" contains at least one file.',
        };
      }
      return {
        passed: false,
        message: `Status: Allocation=${sim.vfs.allocationMethod}, /projects with file=${hasFile ? 'Yes' : 'No'}.`,
      };
    }

    return { passed: false, message: 'Unknown challenge.' };
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`Completed: ${learningProgress.completedChallenges.length}/${PRACTICAL_CHALLENGES.length} Challenges · ${learningProgress.completedLessons.length}/${GUIDED_LESSONS.length} Lessons`}
        title="Learning & Challenge Lab"
        description="Complete hands-on engineering challenges verified directly against your live simulator state, and study guided lessons with interactive knowledge checks."
        actions={
          <div className="flex items-center gap-1 p-1 bg-[#FFEDD5] dark:bg-[#2E241F] rounded-lg">
            <button
              type="button"
              onClick={() => setTab('challenges')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === 'challenges'
                  ? 'bg-white dark:bg-orange-600 text-orange-950 dark:text-white shadow-sm'
                  : 'text-[#5C473C] dark:text-[#E7D2C3]'
              }`}
            >
              Practical Challenges
            </button>
            <button
              type="button"
              onClick={() => setTab('lessons')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
                tab === 'lessons'
                  ? 'bg-white dark:bg-orange-600 text-orange-950 dark:text-white shadow-sm'
                  : 'text-[#5C473C] dark:text-[#E7D2C3]'
              }`}
            >
              Guided Lessons &amp; Quizzes
            </button>
          </div>
        }
      />

      {tab === 'challenges' ? (
        <div className="space-y-4">
          {PRACTICAL_CHALLENGES.map((ch) => {
            const done = learningProgress.completedChallenges.includes(ch.id);
            const showHint = openHints[ch.id];
            const feedback = verifyFeedback[ch.id];

            return (
              <section
                key={ch.id}
                className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-[#856B5E] dark:text-[#B89D8B] flex items-center gap-2">
                      <span>{ch.difficulty}</span>
                      <span>·</span>
                      <span className={done ? 'text-emerald-700 dark:text-emerald-400 font-semibold' : ''}>
                        {done ? 'Completed' : 'In Progress'}
                      </span>
                    </div>
                    <h2 className="text-base font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED] flex items-center gap-2">
                      {done && <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />}
                      {ch.title}
                    </h2>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveWorkspace(ch.targetWorkspace)}
                      className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#F0CFB0] dark:border-[#57453C] rounded-lg hover:bg-[#FFF8F0]"
                    >
                      Open Lab
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const res = evaluateChallenge(ch.id);
                        setVerifyFeedback((prev) => ({ ...prev, [ch.id]: res.message }));
                        if (res.passed) completeChallenge(ch.id);
                      }}
                      className="px-3.5 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg"
                    >
                      Verify Live State
                    </button>
                  </div>
                </div>

                <p className="text-xs text-[#5C473C] dark:text-[#E7D2C3] leading-relaxed">
                  {ch.objective}
                </p>

                <div className="flex items-center gap-4 text-xs">
                  <button
                    type="button"
                    onClick={() => setOpenHints((h) => ({ ...h, [ch.id]: !h[ch.id] }))}
                    className="flex items-center gap-1 text-orange-600 dark:text-orange-300 hover:underline"
                  >
                    <Lightbulb className="w-3.5 h-3.5" />
                    {showHint ? 'Hide Hint & Explanation' : 'Show Hint'}
                  </button>
                </div>

                {showHint && (
                  <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] text-xs space-y-1.5">
                    <div>
                      <strong className="text-[#1F1612] dark:text-[#FFF7ED]">Hint:</strong>{' '}
                      <span className="text-[#5C473C] dark:text-[#E7D2C3]">{ch.hint}</span>
                    </div>
                    <div>
                      <strong className="text-[#1F1612] dark:text-[#FFF7ED]">Why it works:</strong>{' '}
                      <span className="text-[#5C473C] dark:text-[#E7D2C3]">{ch.explanation}</span>
                    </div>
                  </div>
                )}

                {feedback && (
                  <div className="p-3 rounded-lg bg-[#FFEDD5] dark:bg-[#362922] text-xs font-medium text-orange-950 dark:text-rose-100">
                    {feedback}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="space-y-5">
          {GUIDED_LESSONS.map((lesson) => {
            const done = learningProgress.completedLessons.includes(lesson.id);
            const chosen = learningProgress.quizAnswers[lesson.id];
            const answered = chosen !== undefined;
            const correct = chosen === lesson.quiz.correctIndex;

            return (
              <section
                key={lesson.id}
                className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-[#856B5E]">
                      {lesson.difficulty} · {lesson.estimatedMinutes} min · {done ? 'Completed' : 'Study Guide'}
                    </div>
                    <h2 className="text-base font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                      {lesson.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveWorkspace(lesson.targetWorkspace)}
                    className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0]"
                  >
                    Launch Related Lab
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <p className="text-xs text-[#5C473C] dark:text-[#E7D2C3] leading-relaxed">{lesson.summary}</p>

                <ol className="list-decimal pl-5 space-y-1 text-xs text-[#1F1612] dark:text-[#F2DFCE]">
                  {lesson.steps.map((st, idx) => (
                    <li key={idx}>{st}</li>
                  ))}
                </ol>

                <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] text-xs text-[#5C473C] dark:text-[#E7D2C3]">
                  <strong className="text-[#1F1612] dark:text-[#FFF7ED]">Key Takeaway:</strong>{' '}
                  {lesson.keyTakeaway}
                </div>

                {/* Knowledge Check */}
                <div className="pt-3 border-t border-[#F2DFCE] dark:border-[#3D302A] space-y-2.5">
                  <div className="text-xs font-semibold flex items-center gap-1.5 text-[#1F1612] dark:text-[#FFF7ED]">
                    <HelpCircle className="w-3.5 h-3.5 text-rose-600" />
                    Knowledge Check: {lesson.quiz.question}
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                    {lesson.quiz.options.map((opt, idx) => (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          recordQuizAnswer(lesson.id, idx);
                          if (idx === lesson.quiz.correctIndex) completeLesson(lesson.id);
                        }}
                        className={`p-2.5 text-left text-xs rounded-lg border transition-colors ${
                          chosen === idx
                            ? idx === lesson.quiz.correctIndex
                              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 text-emerald-900 dark:text-emerald-200 font-medium'
                              : 'bg-red-50 dark:bg-red-950/40 border-red-300 text-red-900 dark:text-red-200'
                            : 'bg-[#FFF8F0] dark:bg-[#2E241F] border-[#F7E6D4] dark:border-[#3D302A] hover:border-orange-400'
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>
                  {answered && (
                    <div
                      className={`text-xs ${
                        correct ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                      }`}
                    >
                      {correct ? 'Correct! ' : 'Not quite — '}
                      {lesson.quiz.explanation}
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
};
