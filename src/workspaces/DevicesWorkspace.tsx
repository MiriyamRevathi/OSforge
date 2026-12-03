import React, { useState } from 'react';
import { Trash2, Zap } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { IoTransferMode } from '../engine/types';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const DevicesWorkspace: React.FC = () => {
  const sim = useOSForgeStore((s) => s.simulation);
  const triggerDevice = useOSForgeStore((s) => s.triggerDevice);
  const changeDeviceMode = useOSForgeStore((s) => s.changeDeviceMode);
  const flushDeviceBuffer = useOSForgeStore((s) => s.flushDeviceBuffer);

  const [payloads, setPayloads] = useState<Record<string, string>>({
    'dev-timer': 'TICK_ALARM',
    'dev-kbd': 'KEY_ENTER',
    'dev-disk': 'BLOCK_READ_4KB',
    'dev-display': 'FRAME_SYNC_60HZ',
    'dev-net': 'ETH_PKT_1500B',
    'dev-gpio': 'SERIAL_TX_BYTE',
  });
  const [lastResult, setLastResult] = useState<string | null>(null);

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`Virtual Peripheral Bus · Total I/O Ops: ${sim.totalIoOperations} · IRQs Logged: ${sim.interrupts.length}`}
        title="Device & I/O Simulator"
        description="Simulate virtual peripheral controllers (Timer, Keyboard, Disk, Display, Network, Generic I/O). Compare CPU cycle overhead across Polling, Interrupt-Driven I/O, and DMA transfers."
      />

      {lastResult && (
        <div className="px-4 py-3 rounded-lg bg-[#FFEDD5] dark:bg-[#362922] border border-[#F4C9A1] text-xs font-mono text-orange-950 dark:text-rose-100">
          {lastResult}
        </div>
      )}

      {/* Device Controller Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {sim.devices.map((dev) => (
          <section
            key={dev.id}
            className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 space-y-3 flex flex-col justify-between"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="text-[11px] font-mono text-rose-600 dark:text-orange-300">
                    IRQ #{dev.irq} · {dev.type.toUpperCase()}
                  </div>
                  <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
                    {dev.name}
                  </h2>
                </div>
                <span
                  className={`text-xs font-mono ${
                    !dev.enabled
                      ? 'text-stone-400'
                      : dev.status === 'idle'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400 font-semibold'
                  }`}
                >
                  {dev.enabled ? dev.status : 'disabled'}
                </span>
              </div>

              {/* Transfer Mode Switcher */}
              <div className="flex items-center gap-1 p-1 bg-[#FFF8F0] dark:bg-[#2E241F] rounded-lg text-[11px]">
                {(['polling', 'interrupt', 'dma'] as IoTransferMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => changeDeviceMode(dev.id, mode)}
                    className={`flex-1 py-1 rounded uppercase font-medium transition-colors ${
                      dev.mode === mode
                        ? 'bg-orange-600 text-white'
                        : 'text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFEDD5]'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              {/* Metrics */}
              <dl className="grid grid-cols-3 gap-2 text-[11px] font-mono tabular-nums pt-1">
                <div>
                  <dt className="text-[#856B5E] font-sans">Transferred</dt>
                  <dd className="font-semibold">{dev.bytesTransferred} B</dd>
                </div>
                <div>
                  <dt className="text-[#856B5E] font-sans">IRQs</dt>
                  <dd className="font-semibold">{dev.interruptCount}</dd>
                </div>
                <div>
                  <dt className="text-[#856B5E] font-sans">CPU Cycles</dt>
                  <dd className="font-semibold text-orange-600 dark:text-orange-300">
                    {dev.cpuCyclesSpent}
                  </dd>
                </div>
              </dl>

              {/* Circular Driver Buffer */}
              <div className="p-2 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] text-[11px] font-mono min-h-[44px]">
                <div className="flex items-center justify-between text-[#856B5E] mb-0.5">
                  <span>Buffer ({dev.buffer.length}/{dev.bufferCapacity})</span>
                  {dev.buffer.length > 0 && (
                    <button
                      type="button"
                      onClick={() => flushDeviceBuffer(dev.id)}
                      className="text-orange-600 hover:underline flex items-center gap-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                      Drain
                    </button>
                  )}
                </div>
                <div className="truncate text-[#1F1612] dark:text-[#F2DFCE]">
                  {dev.buffer.length > 0 ? dev.buffer[dev.buffer.length - 1] : 'Empty buffer'}
                </div>
              </div>
            </div>

            <div className="flex gap-1.5 pt-2">
              <input
                type="text"
                value={payloads[dev.id] ?? 'IO_DATA'}
                onChange={(e) => setPayloads((p) => ({ ...p, [dev.id]: e.target.value }))}
                className="flex-1 h-8 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] text-xs font-mono"
              />
              <button
                type="button"
                disabled={!dev.enabled}
                onClick={() => setLastResult(triggerDevice(dev.id, payloads[dev.id] ?? 'IO_DATA'))}
                className="flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 disabled:opacity-40 rounded-lg whitespace-nowrap"
              >
                <Zap className="w-3.5 h-3.5" />
                Trigger I/O
              </button>
            </div>
          </section>
        ))}
      </div>

      {/* Interrupt Vector Log */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F2DFCE] dark:border-[#3D302A] flex items-center justify-between">
          <h2 className="text-sm font-display font-semibold">
            Interrupt Controller &amp; DMA Completion Log ({sim.interrupts.length})
          </h2>
          <span className="text-xs text-[#856B5E]">
            Notice: Polling spends high CPU cycles with zero IRQs; DMA minimizes CPU cycles.
          </span>
        </div>
        {sim.interrupts.length === 0 ? (
          <div className="p-5 text-xs text-[#856B5E]">
            Trigger an Interrupt or DMA transfer on any device above to populate the IRQ vector trace.
          </div>
        ) : (
          <div className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
            {sim.interrupts.slice(0, 15).map((irq) => (
              <div key={irq.id} className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="font-mono text-[#856B5E] tabular-nums shrink-0">T{irq.tick}</span>
                  <span className="font-mono font-semibold text-orange-700 dark:text-orange-300 shrink-0">
                    IRQ #{irq.irq}
                  </span>
                  <span className="truncate text-[#1F1612] dark:text-[#FFF7ED]">{irq.handlerAction}</span>
                </div>
                <span className="font-mono text-[11px] uppercase text-[#856B5E] shrink-0">
                  {irq.mode}
                </span>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
