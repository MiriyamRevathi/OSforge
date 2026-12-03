import React, { useState } from 'react';
import { Play } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { SYSCALL_CATALOG } from '../engine/syscalls/syscallEngine';
import { SyscallExecutionRecord } from '../engine/types';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const SyscallWorkspace: React.FC = () => {
  const sim = useOSForgeStore((s) => s.simulation);
  const invokeSyscall = useOSForgeStore((s) => s.invokeSyscall);

  const [selectedName, setSelectedName] = useState<string>(SYSCALL_CATALOG[0].name);
  const spec = SYSCALL_CATALOG.find((s) => s.name === selectedName) ?? SYSCALL_CATALOG[0];
  const [args, setArgs] = useState<Record<string, string | number>>(spec.defaultArgs);
  const [callerPid, setCallerPid] = useState<number>(3);
  const [latestRecord, setLatestRecord] = useState<SyscallExecutionRecord | null>(
    sim.syscalls[0] ?? null
  );

  const handleSelectSpec = (name: string) => {
    const next = SYSCALL_CATALOG.find((s) => s.name === name);
    if (!next) return;
    setSelectedName(name);
    setArgs({ ...next.defaultArgs });
  };

  const handleExecute = (e: React.FormEvent) => {
    e.preventDefault();
    const rec = invokeSyscall(spec.name, args, callerPid);
    setLatestRecord(rec);
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`Active Caller User: ${sim.security.currentUser} · Safe Internal Kernel Trap Simulator`}
        title="System Call Explorer"
        description="Invoke virtual process, filesystem, memory, device, IPC, and security system calls. Inspect argument validation, Ring 3 -> Ring 0 kernel trap steps, return codes, and POSIX errno diagnostics."
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Syscall Catalog & Builder */}
        <section className="lg:col-span-5 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-display font-semibold">Invoke Virtual System Call</h2>

          <div className="flex flex-wrap gap-1.5">
            {SYSCALL_CATALOG.map((item) => (
              <button
                key={item.name}
                type="button"
                onClick={() => handleSelectSpec(item.name)}
                className={`px-2.5 py-1 text-xs font-mono rounded-md transition-colors ${
                  item.name === selectedName
                    ? 'bg-orange-600 text-white'
                    : 'bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFEDD5]'
                }`}
              >
                {item.name}()
              </button>
            ))}
          </div>

          <div className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] space-y-1">
            <div className="font-mono text-xs font-semibold text-orange-700 dark:text-orange-300">
              {spec.signature}
            </div>
            <p className="text-xs text-[#5C473C] dark:text-[#E7D2C3]">{spec.description}</p>
          </div>

          <form onSubmit={handleExecute} className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs font-medium text-[#5C473C] dark:text-[#E7D2C3]">Caller PID</label>
              <select
                value={callerPid}
                onChange={(e) => setCallerPid(Number(e.target.value))}
                className="w-full h-9 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs font-mono"
              >
                {sim.processes.map((p) => (
                  <option key={p.pid} value={p.pid}>
                    PID {p.pid} ({p.name})
                  </option>
                ))}
              </select>
            </div>

            {Object.entries(args).map(([key, val]) => (
              <div key={key} className="space-y-1">
                <label className="text-xs font-mono text-[#5C473C] dark:text-[#E7D2C3]">{key}</label>
                <input
                  type="text"
                  value={String(val)}
                  onChange={(e) => setArgs((prev) => ({ ...prev, [key]: e.target.value }))}
                  className="w-full h-9 px-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] font-mono text-xs"
                />
              </div>
            ))}

            <button
              type="submit"
              className="w-full flex items-center justify-center gap-1.5 py-2 px-4 text-sm font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg transition-colors"
            >
              <Play className="w-4 h-4" />
              Dispatch sys_{spec.name}()
            </button>
          </form>
        </section>

        {/* Kernel Transition Pipeline Inspector */}
        <section className="lg:col-span-7 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <h2 className="text-sm font-display font-semibold">Kernel Transition Pipeline</h2>

          {latestRecord ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-3 p-3.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] text-xs font-mono">
                <div>
                  <span className="text-[#856B5E] block font-sans text-[11px]">Syscall</span>
                  <span className="font-semibold text-orange-700 dark:text-orange-300">
                    {latestRecord.name}()
                  </span>
                </div>
                <div>
                  <span className="text-[#856B5E] block font-sans text-[11px]">Return Value</span>
                  <span className="font-semibold">{String(latestRecord.returnValue)}</span>
                </div>
                <div>
                  <span className="text-[#856B5E] block font-sans text-[11px]">Status / Errno</span>
                  <span className={latestRecord.errno ? 'text-red-600 font-semibold' : 'text-emerald-700 font-semibold'}>
                    {latestRecord.errno ?? 'OK (0)'}
                  </span>
                </div>
              </div>

              <div className="space-y-2">
                {latestRecord.steps.map((st, idx) => (
                  <div
                    key={idx}
                    className="p-3 rounded-lg border border-[#F7E6D4] dark:border-[#3D302A] bg-[#FFF8F0] dark:bg-[#2E241F] flex items-start justify-between gap-3 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                        {idx + 1}. {st.phase}
                      </div>
                      <p className="text-[#5C473C] dark:text-[#E7D2C3]">{st.detail}</p>
                    </div>
                    <span className="font-mono text-[11px] text-rose-600 dark:text-orange-300 shrink-0">
                      Ring {st.ring}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="py-10 text-center text-xs text-[#856B5E]">
              Dispatch any system call on the left to inspect its User -&gt; Trap -&gt; Kernel Handler -&gt; Return trace.
            </div>
          )}
        </section>
      </div>

      {/* Syscall Execution History */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F2DFCE] dark:border-[#3D302A]">
          <h2 className="text-sm font-display font-semibold">System Call Event Log ({sim.syscalls.length})</h2>
        </div>
        {sim.syscalls.length === 0 ? (
          <div className="p-5 text-xs text-[#856B5E]">No system calls dispatched yet.</div>
        ) : (
          <div className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
            {sim.syscalls.slice(0, 15).map((rec) => (
              <button
                key={rec.id}
                type="button"
                onClick={() => setLatestRecord(rec)}
                className="w-full px-5 py-2.5 text-left hover:bg-[#FFF8F0] dark:hover:bg-[#2E241F] flex items-center justify-between gap-4 text-xs"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-[#856B5E] tabular-nums shrink-0">T{rec.tick}</span>
                  <span className="font-mono font-semibold text-orange-700 dark:text-orange-300 shrink-0">
                    {rec.name}()
                  </span>
                  <span className="truncate text-[#1F1612] dark:text-[#FFF7ED]">{rec.summary}</span>
                </div>
                <span className={`font-mono shrink-0 ${rec.errno ? 'text-red-600' : 'text-emerald-700'}`}>
                  {rec.errno ?? `ret=${rec.returnValue}`}
                </span>
              </button>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
