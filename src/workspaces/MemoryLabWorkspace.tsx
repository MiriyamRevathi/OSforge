import React, { useMemo, useState } from 'react';
import { ArrowRightLeft, Layers, Plus, Trash2 } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import {
  calculateMemoryStats,
  comparePageReplacementAlgorithms,
  simulatePageReplacement,
} from '../engine/memory/memoryEngine';
import { AddressTranslationResult, PageReplacementAlgorithm } from '../engine/types';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const MemoryLabWorkspace: React.FC = () => {
  const sim = useOSForgeStore((s) => s.simulation);
  const allocateMemForProcess = useOSForgeStore((s) => s.allocateMemForProcess);
  const freeMemForProcess = useOSForgeStore((s) => s.freeMemForProcess);
  const setMemoryReplacementPolicy = useOSForgeStore((s) => s.setMemoryReplacementPolicy);
  const runAddressTranslation = useOSForgeStore((s) => s.runAddressTranslation);

  const mappedPids = Object.keys(sim.memory.processMaps).map(Number);
  const [selectedPid, setSelectedPid] = useState<number>(mappedPids[0] ?? sim.processes[0]?.pid ?? 1);
  const [vaInput, setVaInput] = useState<string>('4352');
  const [isWrite, setIsWrite] = useState<boolean>(false);
  const [translation, setTranslation] = useState<AddressTranslationResult | null>(null);
  const [allocSizeKB, setAllocSizeKB] = useState<number>(16);

  // Page Replacement Sandbox state
  const [refStringInput, setRefStringInput] = useState<string>('7, 0, 1, 2, 0, 3, 0, 4, 2, 3, 0, 3, 2, 1, 2, 0');
  const [sandboxFrames, setSandboxFrames] = useState<number>(3);
  const [sandboxAlg, setSandboxAlg] = useState<PageReplacementAlgorithm>(sim.memory.replacementAlgorithm);

  const stats = calculateMemoryStats(sim.memory);
  const activeMap = sim.memory.processMaps[selectedPid] ?? Object.values(sim.memory.processMaps)[0];

  const parsedRefs = useMemo(
    () =>
      refStringInput
        .split(/[\s,]+/)
        .map((s) => Number(s.trim()))
        .filter((n) => Number.isInteger(n) && n >= 0 && n <= 99),
    [refStringInput]
  );

  const replacementResult = useMemo(
    () => simulatePageReplacement(parsedRefs, sandboxFrames, sandboxAlg),
    [parsedRefs, sandboxFrames, sandboxAlg]
  );

  const replacementComparison = useMemo(
    () => comparePageReplacementAlgorithms(parsedRefs, sandboxFrames),
    [parsedRefs, sandboxFrames]
  );

  const handleTranslate = (e: React.FormEvent) => {
    e.preventDefault();
    const numericVa = vaInput.trim().toLowerCase().startsWith('0x')
      ? parseInt(vaInput.trim(), 16)
      : Number(vaInput.trim());
    const pidToUse = activeMap?.pid ?? selectedPid;
    const res = runAddressTranslation(pidToUse, numericVa, isWrite);
    setTranslation(res);
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`Page Size: ${sim.memory.pageSizeBytes / 1024} KB · TLB Capacity: ${sim.memory.tlbCapacity} · Policy: ${sim.memory.replacementAlgorithm.toUpperCase()}`}
        title="Memory Management Lab"
        description="Inspect physical RAM frame occupancy, walk 2-level page tables and segment descriptors, test TLB hits and page faults during virtual address translation, and compare page replacement algorithms."
        actions={
          <div className="flex items-center gap-1 p-1 bg-[#FFEDD5] dark:bg-[#2E241F] rounded-lg">
            {(['fifo', 'lru', 'optimal', 'clock'] as PageReplacementAlgorithm[]).map((alg) => (
              <button
                key={alg}
                type="button"
                onClick={() => {
                  setMemoryReplacementPolicy(alg);
                  setSandboxAlg(alg);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md uppercase transition-colors whitespace-nowrap ${
                  sim.memory.replacementAlgorithm === alg
                    ? 'bg-white dark:bg-orange-600 text-orange-950 dark:text-white shadow-sm'
                    : 'text-[#5C473C] dark:text-[#E7D2C3]'
                }`}
              >
                {alg}
              </button>
            ))}
          </div>
        }
      />

      {/* Memory KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          { label: 'Occupied Frames', value: `${stats.occupiedFrames} / ${sim.memory.totalFrames}` },
          { label: 'RAM Utilization', value: `${stats.usedPercent}%` },
          { label: 'Page Faults', value: `${sim.memory.pageFaults}` },
          { label: 'TLB Hit Rate', value: `${stats.tlbHitRate}% (${sim.memory.tlbHits}/${sim.memory.tlbHits + sim.memory.tlbMisses})` },
          { label: 'Internal Frag.', value: `${stats.internalFragKB} KB` },
        ].map((k) => (
          <div
            key={k.label}
            className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-3.5"
          >
            <div className="text-[11px] text-[#856B5E] dark:text-[#B89D8B]">{k.label}</div>
            <div className="text-base font-mono font-semibold tabular-nums text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
              {k.value}
            </div>
          </div>
        ))}
      </div>

      {/* Physical Frame Map + Virtual Address Translator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                Physical Memory Frame Layout
              </h2>
              <p className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
                Each block represents one {sim.memory.pageSizeBytes / 1024} KB physical frame
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={selectedPid}
                onChange={(e) => setSelectedPid(Number(e.target.value))}
                className="h-8 px-2 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-xs"
              >
                {sim.processes.map((p) => (
                  <option key={p.pid} value={p.pid}>
                    PID {p.pid} ({p.name})
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={4}
                max={64}
                step={4}
                value={allocSizeKB}
                onChange={(e) => setAllocSizeKB(Number(e.target.value))}
                className="w-16 h-8 px-2 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => allocateMemForProcess(selectedPid, allocSizeKB)}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg whitespace-nowrap"
              >
                <Plus className="w-3.5 h-3.5" />
                Alloc KB
              </button>
              <button
                type="button"
                onClick={() => freeMemForProcess(selectedPid)}
                className="p-1.5 text-red-600 hover:bg-red-50 rounded-lg border border-red-200"
                title="Deallocate process frames"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Physical Frames Grid */}
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {sim.memory.frames.map((frame) => {
              const isSelectedProc = frame.pid === selectedPid;
              const occupied = frame.pid !== null;
              return (
                <div
                  key={frame.frameIndex}
                  onClick={() => frame.pid !== null && setSelectedPid(frame.pid)}
                  className={`p-2 rounded-lg border text-center transition-colors cursor-pointer ${
                    !occupied
                      ? 'bg-[#FFF8F0] dark:bg-[#2E241F] border-[#F7E6D4] dark:border-[#3D302A] text-[#856B5E]'
                      : isSelectedProc
                        ? 'bg-orange-600 border-orange-900 text-white'
                        : 'bg-[#FFEDD5] dark:bg-rose-950/60 border-[#FDBA74] dark:border-rose-600 text-[#1F1612] dark:text-[#FFF7ED]'
                  }`}
                >
                  <div className="font-mono text-[10px] opacity-80">F{frame.frameIndex}</div>
                  <div className="font-mono text-xs font-semibold truncate">
                    {occupied ? `P${frame.pid}:V${frame.pageNumber}` : 'Free'}
                  </div>
                  <div className="text-[9px] opacity-75">
                    {occupied ? `${frame.referenced ? 'R' : '-'}${frame.dirty ? 'D' : '-'}` : '—'}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Active TLB Cache Table */}
          <div className="pt-3 border-t border-[#F2DFCE] dark:border-[#3D302A] space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                Translation Lookaside Buffer (TLB)
              </span>
              <span className="font-mono text-[#856B5E] tabular-nums">
                {sim.memory.tlb.length} / {sim.memory.tlbCapacity} slots used
              </span>
            </div>
            {sim.memory.tlb.length === 0 ? (
              <div className="text-xs text-[#856B5E]">
                TLB is cold. Translate a virtual address on the right to populate cached VPN-to-Frame entries.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {sim.memory.tlb.map((entry, idx) => (
                  <div
                    key={`${entry.pid}-${entry.vpn}-${idx}`}
                    className="px-2.5 py-2 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] font-mono text-xs tabular-nums"
                  >
                    PID {entry.pid} · VPN {entry.vpn} -&gt; F{entry.frameIndex}
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Interactive Virtual-to-Physical Address Translator */}
        <section className="lg:col-span-5 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2">
            <ArrowRightLeft className="w-4 h-4 text-rose-600 dark:text-orange-300" />
            <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              MMU Address Translator
            </h2>
          </div>

          <form onSubmit={handleTranslate} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">
                  Virtual Address (dec or 0x)
                </label>
                <input
                  type="text"
                  value={vaInput}
                  onChange={(e) => setVaInput(e.target.value)}
                  placeholder="e.g. 4352 or 0x1100"
                  className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] font-mono text-sm"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Access Mode</label>
                <select
                  value={isWrite ? 'write' : 'read'}
