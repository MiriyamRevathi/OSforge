import React, { useState } from 'react';
import { CheckCircle2, ShieldAlert, ShieldCheck, User } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import { checkVfsPermission } from '../engine/security/securityEngine';
import { formatPermissions, getNodePath } from '../engine/filesystem/vfsEngine';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

export const SecurityWorkspace: React.FC = () => {
  const sim = useOSForgeStore((s) => s.simulation);
  const switchSecurityUser = useOSForgeStore((s) => s.switchSecurityUser);
  const switchSecurityRing = useOSForgeStore((s) => s.switchSecurityRing);
  const testPrivilegedOp = useOSForgeStore((s) => s.testPrivilegedOp);

  const [lastCheck, setLastCheck] = useState<{ allowed: boolean; reason: string } | null>(null);

  const vfsFiles = Object.values(sim.vfs.nodes).filter((n) => n.type === 'file');

  const privilegedOps: {
    id: 'USER_READ_FILE' | 'SEND_SIGNAL_ANY' | 'DIRECT_DISK_IO' | 'MODIFY_PAGE_TABLE' | 'LOAD_KERNEL_DRIVER';
    label: string;
    requirement: string;
  }[] = [
    { id: 'USER_READ_FILE', label: 'Invoke Standard Read Syscall', requirement: 'Ring 3 (User Mode)' },
    { id: 'SEND_SIGNAL_ANY', label: 'Signal Another User’s Process', requirement: 'Root UID 0 or Ring 0' },
    { id: 'DIRECT_DISK_IO', label: 'Direct Disk Controller Register I/O', requirement: 'Ring 0 (Kernel Mode)' },
    { id: 'MODIFY_PAGE_TABLE', label: 'Modify Hardware Page Table Base (CR3)', requirement: 'Ring 0 (Kernel Mode)' },
    { id: 'LOAD_KERNEL_DRIVER', label: 'Register Kernel Interrupt Service Routine', requirement: 'Ring 0 (Kernel Mode)' },
  ];

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`Active Context: ${sim.security.currentUser} · CPU Privilege: Ring ${sim.security.currentRing} (${sim.security.currentRing === 0 ? 'Kernel' : 'User'} Mode)`}
        title="Security & Permissions Lab"
        description="Explore educational user/group isolation, rwx filesystem access control, and hardware Ring 0 vs Ring 3 privilege gates. Test how the kernel blocks unauthorized actions safely."
        actions={
          <div className="flex items-center gap-1 p-1 bg-[#FFEDD5] dark:bg-[#2E241F] rounded-lg">
            <button
              type="button"
              onClick={() => switchSecurityRing(3)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sim.security.currentRing === 3
                  ? 'bg-white dark:bg-orange-600 text-orange-950 dark:text-white shadow-sm'
                  : 'text-[#5C473C] dark:text-[#E7D2C3]'
              }`}
            >
              Ring 3 · User Mode
            </button>
            <button
              type="button"
              onClick={() => switchSecurityRing(0)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                sim.security.currentRing === 0
                  ? 'bg-white dark:bg-orange-600 text-orange-950 dark:text-white shadow-sm'
                  : 'text-[#5C473C] dark:text-[#E7D2C3]'
              }`}
            >
              Ring 0 · Kernel Mode
            </button>
          </div>
        }
      />

      {/* Simulated User Accounts */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {sim.security.users.map((u) => {
          const active = u.username === sim.security.currentUser;
          return (
            <button
              key={u.uid}
              type="button"
              onClick={() => switchSecurityUser(u.username)}
              className={`p-4 rounded-xl border text-left transition-colors space-y-1 ${
                active
                  ? 'bg-[#FFEDD5] dark:bg-rose-950/60 border-orange-500'
                  : 'bg-white dark:bg-[#221B18] border-[#F2DFCE] dark:border-[#3D302A] hover:border-orange-400'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-display font-semibold text-sm text-[#1F1612] dark:text-[#FFF7ED] flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-orange-600 dark:text-orange-300" />
                  {u.username}
                </span>
                <span className="font-mono text-xs text-[#856B5E] tabular-nums">UID {u.uid}</span>
              </div>
              <div className="text-xs text-[#5C473C] dark:text-[#E7D2C3] capitalize">
                {u.privilegeLevel} · groups: {u.groups.join(', ')}
              </div>
            </button>
          );
        })}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Ring 0 / Ring 3 Privilege Gate Tester */}
        <section className="lg:col-span-6 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <div>
            <h2 className="text-sm font-display font-semibold">Privilege Boundary Gate Simulator</h2>
            <p className="text-xs text-[#856B5E]">
              Test how CPU privilege rings and UID credentials enforce hardware isolation.
            </p>
          </div>

          <div className="space-y-2">
            {privilegedOps.map((op) => (
              <div
                key={op.id}
                className="p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#1F1612] dark:text-[#FFF7ED]">{op.label}</div>
                  <div className="text-[11px] text-[#856B5E]">Requires: {op.requirement}</div>
                </div>
                <button
                  type="button"
                  onClick={() => setLastCheck(testPrivilegedOp(op.id))}
                  className="px-3 py-1.5 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-lg whitespace-nowrap"
                >
                  Test Gate
                </button>
              </div>
            ))}
          </div>

          {lastCheck && (
            <div
              className={`p-3.5 rounded-lg border text-xs flex items-start gap-2 ${
                lastCheck.allowed
                  ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 text-emerald-900 dark:text-emerald-200'
                  : 'bg-red-50 dark:bg-red-950/30 border-red-200 text-red-900 dark:text-red-200'
              }`}
            >
              {lastCheck.allowed ? (
                <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
              ) : (
                <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{lastCheck.reason}</span>
            </div>
          )}
        </section>

        {/* Live VFS Access Control Matrix for Active User */}
        <section className="lg:col-span-6 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-[#F2DFCE] dark:border-[#3D302A]">
            <h2 className="text-sm font-display font-semibold">
              Effective VFS File Access for &ldquo;{sim.security.currentUser}&rdquo;
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] border-b border-[#F2DFCE] dark:border-[#3D302A]">
                <tr>
                  <th className="py-2 px-4">Path</th>
                  <th className="py-2 px-3">Mode</th>
                  <th className="py-2 px-3">Owner</th>
                  <th className="py-2 px-3 text-center">Read</th>
                  <th className="py-2 px-3 text-center">Write</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A] font-mono">
                {vfsFiles.map((file) => {
                  const canRead = checkVfsPermission(sim.security, file, 'read').allowed;
                  const canWrite = checkVfsPermission(sim.security, file, 'write').allowed;
                  return (
                    <tr key={file.inode}>
                      <td className="py-2 px-4 text-[#1F1612] dark:text-[#FFF7ED]">{getNodePath(sim.vfs, file.inode)}</td>
                      <td className="py-2 px-3 text-[#856B5E]">{formatPermissions(file.permissions, false)}</td>
                      <td className="py-2 px-3">{file.owner}</td>
                      <td className={`py-2 px-3 text-center ${canRead ? 'text-emerald-700' : 'text-red-600'}`}>
                        {canRead ? 'ALLOW' : 'DENY'}
                      </td>
                      <td className={`py-2 px-3 text-center ${canWrite ? 'text-emerald-700' : 'text-red-600'}`}>
                        {canWrite ? 'ALLOW' : 'DENY'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </div>

      {/* Security Audit Log */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F2DFCE] dark:border-[#3D302A]">
          <h2 className="text-sm font-display font-semibold">Kernel Security Audit Log</h2>
        </div>
        <div className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
          {sim.security.auditLog.slice(0, 12).map((entry) => (
            <div key={entry.id} className="px-5 py-2.5 flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono text-[#856B5E] shrink-0">T{entry.tick}</span>
                <span className="font-mono font-semibold shrink-0">
                  {entry.user} (R{entry.ring})
                </span>
                <span className="truncate text-[#1F1612] dark:text-[#FFF7ED]">{entry.reason}</span>
              </div>
              <span
                className={`font-mono text-[11px] shrink-0 flex items-center gap-1 ${
                  entry.allowed ? 'text-emerald-700' : 'text-red-600 font-semibold'
                }`}
              >
                {entry.allowed ? <CheckCircle2 className="w-3.5 h-3.5" /> : <ShieldAlert className="w-3.5 h-3.5" />}
                {entry.allowed ? 'ALLOWED' : 'BLOCKED'}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
