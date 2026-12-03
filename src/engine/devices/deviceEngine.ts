import {
  DeviceHardwareConfig,
  InterruptEvent,
  IoTransferMode,
  VirtualDeviceState,
} from '../types';

export function createInitialDevices(configs: DeviceHardwareConfig[]): VirtualDeviceState[] {
  return configs.map((cfg) => ({
    id: cfg.id,
    name: cfg.name,
    type: cfg.type,
    irq: cfg.irq,
    enabled: cfg.enabled,
    mode: cfg.dmaSupported ? 'dma' : cfg.type === 'timer' ? 'interrupt' : 'interrupt',
    status: 'idle',
    bufferCapacity: 8,
    buffer: [],
    bytesTransferred: 0,
    interruptCount: 0,
    dmaActive: false,
    cpuCyclesSpent: 0,
  }));
}

export function triggerDeviceIo(
  devices: VirtualDeviceState[],
  interrupts: InterruptEvent[],
  deviceId: string,
  payload: string,
  tick: number,
  overrideMode?: IoTransferMode
): {
  devices: VirtualDeviceState[];
  interrupts: InterruptEvent[];
  message: string;
  cpuCyclesUsed: number;
} {
  const target = devices.find((d) => d.id === deviceId);
  if (!target) {
    return { devices, interrupts, message: `Device "${deviceId}" not found.`, cpuCyclesUsed: 0 };
  }
  if (!target.enabled) {
    return { devices, interrupts, message: `Device "${target.name}" is disabled in hardware config.`, cpuCyclesUsed: 0 };
  }

  const mode = overrideMode ?? target.mode;
  const bytes = Math.max(16, payload.length * 4);
  // Polling burns CPU busy-wait cycles; Interrupt-driven uses moderate ISR cycles; DMA offloads bulk copy
  const cpuCyclesUsed = mode === 'polling' ? Math.max(40, bytes * 2) : mode === 'interrupt' ? 14 : 5;

  const nextBuffer = [...target.buffer, `${payload} (${bytes}B)`].slice(-target.bufferCapacity);
  const nextDevices = devices.map((d) =>
    d.id === deviceId
      ? {
          ...d,
          mode,
          status: mode === 'polling' ? ('busy' as const) : ('irq_pending' as const),
          buffer: nextBuffer,
          bytesTransferred: d.bytesTransferred + bytes,
          interruptCount: mode === 'polling' ? d.interruptCount : d.interruptCount + 1,
          dmaActive: mode === 'dma',
          cpuCyclesSpent: d.cpuCyclesSpent + cpuCyclesUsed,
        }
      : d
  );

  let nextInterrupts = interrupts;
  let message = '';

  if (mode === 'polling') {
    message = `Polled ${target.name} status register for ${bytes}B (${cpuCyclesUsed} CPU cycles spent busy-waiting).`;
  } else if (mode === 'interrupt') {
    const irqEvent: InterruptEvent = {
      id: `irq-${tick}-${target.irq}-${interrupts.length + 1}`,
      tick,
      irq: target.irq,
      deviceId: target.id,
      deviceName: target.name,
      mode: 'interrupt',
      handlerAction: `ISR_${target.type.toUpperCase()} drained ${bytes}B into kernel ring buffer`,
      acknowledged: true,
    };
    nextInterrupts = [irqEvent, ...interrupts].slice(0, 40);
    message = `IRQ #${target.irq} raised by ${target.name} -> ISR handled ${bytes}B (${cpuCyclesUsed} CPU cycles).`;
  } else {
    const irqEvent: InterruptEvent = {
      id: `irq-${tick}-${target.irq}-${interrupts.length + 1}`,
      tick,
      irq: target.irq,
      deviceId: target.id,
      deviceName: target.name,
      mode: 'dma',
      handlerAction: `DMA controller transferred ${bytes}B directly to RAM; raised completion IRQ #${target.irq}`,
      acknowledged: true,
    };
    nextInterrupts = [irqEvent, ...interrupts].slice(0, 40);
    message = `DMA transfer of ${bytes}B completed for ${target.name} with only ${cpuCyclesUsed} CPU cycles.`;
  }

  return { devices: nextDevices, interrupts: nextInterrupts, message, cpuCyclesUsed };
}

export function clearDeviceBuffer(devices: VirtualDeviceState[], deviceId: string): VirtualDeviceState[] {
  return devices.map((d) =>
    d.id === deviceId ? { ...d, buffer: [], status: 'idle', dmaActive: false } : d
  );
}

export function setDeviceMode(
  devices: VirtualDeviceState[],
  deviceId: string,
  mode: IoTransferMode
): VirtualDeviceState[] {
  return devices.map((d) => (d.id === deviceId ? { ...d, mode } : d));
}
