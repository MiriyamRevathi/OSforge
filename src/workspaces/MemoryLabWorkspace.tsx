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
                  onChange={(e) => setIsWrite(e.target.value === 'write')}
                  className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-sm"
                >
                  <option value="read">Read Access</option>
                  <option value="write">Write (sets Dirty bit)</option>
                </select>
              </div>
            </div>

            <button
              type="submit"
              className="w-full py-2 px-4 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors"
            >
              Translate for PID {activeMap?.pid ?? selectedPid}
            </button>
          </form>

          {translation ? (
            <div className="space-y-3 pt-2 border-t border-[#F2DFCE] dark:border-[#3D302A]">
              <div className="grid grid-cols-2 gap-2 p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] text-xs font-mono tabular-nums">
                <div>
                  <span className="text-[#856B5E] block text-[10px]">Virtual Address</span>
                  {translation.virtualAddressHex} (VPN {translation.vpn})
                </div>
                <div>
                  <span className="text-[#856B5E] block text-[10px]">Physical Address</span>
                  <span className="text-orange-700 dark:text-orange-300 font-semibold">
                    {translation.physicalAddressHex} (F{translation.physicalFrame})
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                {translation.steps.map((st) => (
                  <div
                    key={st.step}
                    className="p-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] text-xs space-y-0.5"
                  >
                    <div className="flex items-center justify-between font-medium">
                      <span className="text-[#1F1612] dark:text-[#FFF7ED]">
                        {st.step}. {st.label}
                      </span>
                      <span
                        className={`font-mono text-[10px] uppercase ${
                          st.status === 'hit' || st.status === 'success'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : st.status === 'fault'
                              ? 'text-red-600 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }`}
                      >
                        {st.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5C473C] dark:text-[#E7D2C3] leading-snug">{st.detail}</p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="text-xs text-[#856B5E] py-4 text-center">
              Enter a virtual address (e.g. 4096, 8192, or 0x1040) to inspect TLB lookup, multi-level page table walk, and physical frame composition.
            </div>
          )}
        </section>
      </div>

      {/* Multi-level Page Table & Segmentation Map for Selected Process */}
      {activeMap && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#F2DFCE] dark:border-[#3D302A] flex items-center justify-between">
              <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                2-Level Page Table · PID {activeMap.pid} ({activeMap.processName})
              </h2>
              <Layers className="w-4 h-4 text-[#856B5E]" />
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] dark:text-[#E7D2C3] border-b border-[#F2DFCE] dark:border-[#3D302A]">
                  <tr>
                    <th className="py-2 px-3">VPN</th>
                    <th className="py-2 px-3">L1 / L2</th>
                    <th className="py-2 px-3">Frame</th>
                    <th className="py-2 px-3">Present</th>
                    <th className="py-2 px-3">Perms</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
                  {activeMap.pageTable.map((pte) => (
                    <tr key={pte.vpn}>
                      <td className="py-2 px-3 font-semibold">{pte.vpn}</td>
                      <td className="py-2 px-3">
                        [{pte.l1Index}] -&gt; [{pte.l2Index}]
                      </td>
                      <td className="py-2 px-3">{pte.frameIndex !== null ? `F${pte.frameIndex}` : 'Disk'}</td>
                      <td className={`py-2 px-3 ${pte.present ? 'text-emerald-700' : 'text-amber-700'}`}>
                        {pte.present ? 'Yes' : 'Fault'}
                      </td>
                      <td className="py-2 px-3">{pte.permissions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-[#F2DFCE] dark:border-[#3D302A]">
              <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                Process Segmentation Table · PID {activeMap.pid}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs font-mono tabular-nums">
                <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] dark:text-[#E7D2C3] border-b border-[#F2DFCE] dark:border-[#3D302A]">
                  <tr>
                    <th className="py-2 px-3">Segment</th>
                    <th className="py-2 px-3">Base</th>
                    <th className="py-2 px-3">Limit</th>
                    <th className="py-2 px-3">Protection</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
                  {activeMap.segments.map((seg) => (
                    <tr key={seg.id}>
                      <td className="py-2 px-3 font-sans font-medium capitalize text-[#1F1612] dark:text-[#FFF7ED]">
                        {seg.name}
                      </td>
                      <td className="py-2 px-3">0x{seg.base.toString(16).toUpperCase().padStart(5, '0')}</td>
                      <td className="py-2 px-3">{(seg.limit / 1024).toFixed(1)} KB</td>
                      <td className="py-2 px-3">{seg.permissions}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* Page Replacement Algorithm Simulator & Comparison */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="space-y-1 flex-1">
            <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Page Replacement Simulator (FIFO · LRU · Optimal · Clock)
            </h2>
            <label className="text-xs text-[#856B5E] block">Page Reference String (comma or space separated)</label>
            <input
              type="text"
              value={refStringInput}
              onChange={(e) => setRefStringInput(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] font-mono text-xs"
            />
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="space-y-1">
              <label className="text-xs text-[#856B5E] block">Frames ({sandboxFrames})</label>
              <input
                type="range"
                min={2}
                max={7}
                value={sandboxFrames}
                onChange={(e) => setSandboxFrames(Number(e.target.value))}
                className="w-28 accent-orange-600"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-[#856B5E] block">Policy</label>
              <select
                value={sandboxAlg}
                onChange={(e) => setSandboxAlg(e.target.value as PageReplacementAlgorithm)}
                className="h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-xs uppercase font-medium"
              >
                <option value="fifo">FIFO</option>
                <option value="lru">LRU</option>
                <option value="optimal">Optimal</option>
                <option value="clock">Clock</option>
              </select>
            </div>
          </div>
        </div>

        {/* Step-by-Step Replacement Matrix */}
        <div className="overflow-x-auto">
          <div className="inline-flex gap-1.5 pb-2">
            {replacementResult.steps.map((st) => (
              <div
                key={st.step}
                className={`w-12 rounded-lg border p-1.5 text-center font-mono text-xs ${
                  st.hit
                    ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800'
                    : 'bg-[#FFF8F0] dark:bg-[#2E241F] border-[#F0CFB0] dark:border-[#57453C]'
                }`}
              >
                <div className="font-bold text-[#1F1612] dark:text-[#FFF7ED] border-b border-[#F2DFCE] dark:border-[#3D302A] pb-1 mb-1">
                  {st.page}
                </div>
                <div className="space-y-0.5">
                  {st.framesSnapshot.map((val, fIdx) => (
                    <div
                      key={fIdx}
                      className={`text-[11px] py-0.5 rounded ${
                        val === st.page ? 'bg-orange-600 text-white font-semibold' : 'text-[#5C473C] dark:text-[#E7D2C3]'
                      }`}
                    >
                      {val === null ? '·' : val}
                    </div>
                  ))}
                </div>
                <div
                  className={`text-[9px] font-semibold mt-1 ${
                    st.hit ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-600 dark:text-red-400'
                  }`}
                >
                  {st.hit ? 'HIT' : 'FAULT'}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Comparison Summary */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t border-[#F2DFCE] dark:border-[#3D302A]">
          {replacementComparison.map((c) => (
            <button
              key={c.algorithm}
              type="button"
              onClick={() => setSandboxAlg(c.algorithm)}
              className={`p-3 rounded-lg border text-left transition-colors ${
                c.algorithm === sandboxAlg
                  ? 'bg-[#FFEDD5] dark:bg-rose-950/60 border-orange-500'
                  : 'bg-[#FFF8F0] dark:bg-[#2E241F] border-[#F7E6D4] dark:border-[#3D302A]'
              }`}
            >
              <div className="text-xs font-semibold uppercase text-[#1F1612] dark:text-[#FFF7ED]">
                {c.algorithm}
              </div>
              <div className="text-xs font-mono tabular-nums text-[#5C473C] dark:text-[#E7D2C3] mt-1">
                {c.faults} faults · {c.hits} hits ({c.hitRate}%)
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
};
