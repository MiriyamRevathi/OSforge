import React, { useEffect, useRef, useState } from 'react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { getTerminalSuggestions } from '../engine/terminal/terminalEngine';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

interface TerminalLine {
  id: string;
  prompt?: string;
  command?: string;
  output: string;
  isError?: boolean;
}

export const TerminalWorkspace: React.FC = () => {
  const sim = useOSForgeStore((s) => s.simulation);
  const projects = useOSForgeStore((s) => s.projects);
  const activeProjectId = useOSForgeStore((s) => s.activeProjectId);
  const runTerminalLine = useOSForgeStore((s) => s.runTerminalLine);
  const fontSize = useOSForgeStore((s) => s.preferences.terminalFontSize);

  const project = projects.find((p) => p.id === activeProjectId) ?? projects[0];
  const [lines, setLines] = useState<TerminalLine[]>([
    {
      id: 'banner',
      output:
        'OSForge Safe Virtual Shell — All commands run strictly against the simulated VFS and kernel state.\nType "help" to list commands, or use Tab for autocomplete and Up/Down for command history.',
    },
  ]);
  const [input, setInput] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [historyIdx, setHistoryIdx] = useState<number>(-1);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const promptText = `${sim.security.currentUser}@${project.name.toLowerCase().replace(/\s+/g, '-')}:${sim.currentWorkingDir}$`;
  const suggestions = input.trim() ? getTerminalSuggestions(input, sim) : [];

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines]);

  const submitCommand = (raw: string) => {
    const trimmed = raw.trim();
    if (!trimmed) return;
    const res = runTerminalLine(trimmed);
    setHistory((h) => [trimmed, ...h].slice(0, 50));
    setHistoryIdx(-1);
    setInput('');

    if (res.clear) {
      setLines([]);
      return;
    }

    setLines((prev) => [
      ...prev,
      {
        id: `cmd-${Date.now()}-${Math.random()}`,
        prompt: promptText,
        command: trimmed,
        output: res.output,
        isError: res.isError,
      },
    ]);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submitCommand(input);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const nextIdx = Math.min(history.length - 1, historyIdx + 1);
      if (history[nextIdx] !== undefined) {
        setHistoryIdx(nextIdx);
        setInput(history[nextIdx]);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIdx = historyIdx - 1;
      if (nextIdx < 0) {
        setHistoryIdx(-1);
        setInput('');
      } else {
        setHistoryIdx(nextIdx);
        setInput(history[nextIdx] ?? '');
      }
    } else if (e.key === 'Tab') {
      e.preventDefault();
      if (suggestions.length > 0) {
        const parts = input.split(/\s+/);
        if (parts.length <= 1) {
          setInput(`${suggestions[0]} `);
        } else {
          parts[parts.length - 1] = suggestions[0];
          setInput(parts.join(' '));
        }
      }
    }
  };

  const quickCommands = ['help', 'ls', 'ps', 'free', 'memmap', 'mount', 'status', 'cat /etc/os-release'];
  const fontClass = fontSize === 'lg' ? 'text-base' : fontSize === 'md' ? 'text-sm' : 'text-xs';

  return (
    <div className="space-y-5">
      <WorkspaceHeader
        meta={`Virtual Shell · CWD: ${sim.currentWorkingDir} · User: ${sim.security.currentUser}`}
        title="OS Terminal"
        description="Interactive virtual shell operating strictly on the simulated OSForge filesystem, process table, and memory map. Supports history, Tab autocomplete, and permission enforcement."
      />

      {/* Quick command buttons */}
      <div className="flex items-center gap-1.5 flex-wrap">
        <span className="text-xs text-[#856B5E] mr-1">Quick run:</span>
        {quickCommands.map((qc) => (
          <button
            key={qc}
            type="button"
            onClick={() => submitCommand(qc)}
            className="px-2.5 py-1 text-xs font-mono bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] hover:border-orange-500 rounded-md text-orange-700 dark:text-orange-300"
          >
            {qc}
          </button>
        ))}
      </div>

      {/* Terminal Screen */}
      <div
        onClick={() => inputRef.current?.focus()}
        className="rounded-xl bg-[#1C1512] text-[#FFF7ED] border border-[#45342C] overflow-hidden flex flex-col min-h-[460px] max-h-[65vh]"
      >
        <div className="px-4 py-2.5 bg-[#291F1B] border-b border-[#45342C] flex items-center justify-between text-xs font-mono text-[#FB923C]">
          <span>tty0 — {project.name} (Virtual Simulation Shell)</span>
          <span>Tab: Autocomplete · ↑/↓: History</span>
        </div>

        <div ref={scrollRef} className={`flex-1 overflow-y-auto p-4 space-y-2.5 font-mono ${fontClass}`}>
          {lines.map((line) => (
            <div key={line.id} className="space-y-1">
              {line.prompt && (
                <div className="flex flex-wrap gap-2">
                  <span className="text-orange-300 font-semibold">{line.prompt}</span>
                  <span className="text-white">{line.command}</span>
                </div>
              )}
              {line.output && (
                <pre
                  className={`whitespace-pre-wrap break-words leading-relaxed ${
                    line.isError ? 'text-rose-300' : 'text-[#FDEBD8]'
                  }`}
                >
                  {line.output}
                </pre>
              )}
            </div>
          ))}

          {/* Active Input Prompt */}
          <div className="flex items-center gap-2 pt-1">
            <span className="text-orange-300 font-semibold shrink-0">{promptText}</span>
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              autoComplete="off"
              spellCheck={false}
              aria-label="Virtual OS terminal input"
              placeholder="Type a virtual command..."
              className="flex-1 bg-transparent text-white placeholder:text-[#856B5E] focus:outline-none"
            />
          </div>

          {suggestions.length > 0 && (
            <div className="text-[11px] text-[#FB923C] pt-1">
              Suggestions (Tab): {suggestions.join('   ')}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
