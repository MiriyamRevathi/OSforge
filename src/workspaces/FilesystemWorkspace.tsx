import React, { useState } from 'react';
import { Copy, FileText, Folder, FolderPlus, Plus, Trash2 } from 'lucide-react';
import { useOSForgeStore } from '../store/useOSForgeStore';
import {
  formatPermissions,
  getNodePath,
  getVfsDiskStats,
} from '../engine/filesystem/vfsEngine';
import { FilePermissions, FilesystemAllocationMethod, VfsNode } from '../engine/types';
import { WorkspaceHeader } from '../components/common/WorkspaceHeader';

const DirectoryTree: React.FC<{
  inode: number;
  selectedInode: number;
  onSelect: (inode: number) => void;
}> = ({ inode, selectedInode, onSelect }) => {
  const nodes = useOSForgeStore((s) => s.simulation.vfs.nodes);
  const node = nodes[inode];
  if (!node) return null;

  const children = node.children
    .map((id) => nodes[id])
    .filter((n): n is VfsNode => Boolean(n))
    .sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === 'directory' ? -1 : 1));

  return (
    <li className="space-y-0.5">
      <button
        type="button"
        onClick={() => onSelect(node.inode)}
        className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md text-xs text-left transition-colors ${
          selectedInode === node.inode
            ? 'bg-[#FFEDD5] dark:bg-rose-950/70 text-orange-950 dark:text-white font-semibold'
            : 'text-[#5C473C] dark:text-[#E7D2C3] hover:bg-[#FFF8F0] dark:hover:bg-[#2E241F]'
        }`}
      >
        {node.type === 'directory' ? (
          <Folder className="w-3.5 h-3.5 text-rose-600 dark:text-orange-300 shrink-0" />
        ) : (
          <FileText className="w-3.5 h-3.5 text-[#856B5E] shrink-0" />
        )}
        <span className="truncate">{node.name}</span>
      </button>
      {children.length > 0 && (
        <ul className="pl-4 border-l border-[#F2DFCE] dark:border-[#3D302A] space-y-0.5">
          {children.map((child) => (
            <DirectoryTree
              key={child.inode}
              inode={child.inode}
              selectedInode={selectedInode}
              onSelect={onSelect}
            />
          ))}
        </ul>
      )}
    </li>
  );
};

export const FilesystemWorkspace: React.FC = () => {
  const vfs = useOSForgeStore((s) => s.simulation.vfs);
  const vfsCreate = useOSForgeStore((s) => s.vfsCreate);
  const vfsWrite = useOSForgeStore((s) => s.vfsWrite);
  const vfsDelete = useOSForgeStore((s) => s.vfsDelete);
  const vfsMove = useOSForgeStore((s) => s.vfsMove);
  const vfsCopy = useOSForgeStore((s) => s.vfsCopy);
  const vfsChmod = useOSForgeStore((s) => s.vfsChmod);
  const vfsOpen = useOSForgeStore((s) => s.vfsOpen);
  const vfsClose = useOSForgeStore((s) => s.vfsClose);
  const setVfsAllocationMethod = useOSForgeStore((s) => s.setVfsAllocationMethod);

  const [selectedInode, setSelectedInode] = useState<number>(vfs.rootInode);
  const [newName, setNewName] = useState('');
  const [renameTarget, setRenameTarget] = useState('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const selectedNode = vfs.nodes[selectedInode] ?? vfs.nodes[vfs.rootInode];
  const selectedPath = getNodePath(vfs, selectedNode.inode);
  const stats = getVfsDiskStats(vfs);
  const [editorContent, setEditorContent] = useState(selectedNode.content);

  const handleSelectNode = (inode: number) => {
    setSelectedInode(inode);
    const n = vfs.nodes[inode];
    if (n) {
      setEditorContent(n.content);
      setRenameTarget(n.name);
    }
    setFeedback(null);
  };

  const parentDirForCreate =
    selectedNode.type === 'directory'
      ? selectedPath
      : selectedNode.parentInode !== null
        ? getNodePath(vfs, selectedNode.parentInode)
        : '/';

  const handleCreate = (type: 'file' | 'directory') => {
    const clean = newName.trim();
    if (!clean) return;
    const full = `${parentDirForCreate === '/' ? '' : parentDirForCreate}/${clean}`;
    const err = vfsCreate(full, type, type === 'file' ? `# ${clean}\nCreated in OSForge VFS Lab.\n` : '');
    setFeedback(err ?? `Created ${type} "${full}".`);
    if (!err) setNewName('');
  };

  const togglePerm = (
    scope: keyof FilePermissions,
    bit: 'read' | 'write' | 'execute'
  ) => {
    const next: FilePermissions = {
      ...selectedNode.permissions,
      [scope]: {
        ...selectedNode.permissions[scope],
        [bit]: !selectedNode.permissions[scope][bit],
      },
    };
    vfsChmod(selectedNode.inode, next);
  };

  return (
    <div className="space-y-6">
      <WorkspaceHeader
        meta={`${vfs.mountPoint} · ${stats.usedBlocks}/${stats.totalBlocks} Blocks Used · ${stats.freeFragments} Free Fragment(s)`}
        title="Virtual Filesystem Lab"
        description="Browse nested directories, edit files and rwx permissions, manage open file descriptors, and switch between Contiguous, Linked, and Indexed disk block allocation."
        actions={
          <div className="flex items-center gap-1 p-1 bg-[#FFEDD5] dark:bg-[#2E241F] rounded-lg">
            {(['contiguous', 'linked', 'indexed'] as FilesystemAllocationMethod[]).map((method) => (
              <button
                key={method}
                type="button"
                onClick={() => setVfsAllocationMethod(method)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap ${
                  vfs.allocationMethod === method
                    ? 'bg-white dark:bg-orange-600 text-orange-950 dark:text-white shadow-sm'
                    : 'text-[#5C473C] dark:text-[#E7D2C3]'
                }`}
              >
                {method}
              </button>
            ))}
          </div>
        }
      />

      {feedback && (
        <div className="px-4 py-2.5 rounded-lg bg-[#FFEDD5] dark:bg-[#362922] border border-[#F4C9A1] text-xs text-orange-950 dark:text-rose-100">
          {feedback}
        </div>
      )}

      {/* 3-Column VFS Explorer: Tree + Inspector/Editor + Open FDs */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Directory Tree */}
        <section className="lg:col-span-4 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Directory Tree
            </h2>
            <span className="text-xs font-mono text-[#856B5E] tabular-nums">
              {stats.dirCount} dirs · {stats.fileCount} files
            </span>
          </div>

          <div className="flex gap-1.5">
            <input
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder={`New in ${parentDirForCreate}`}
              className="flex-1 h-8 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-xs"
            />
            <button
              type="button"
              onClick={() => handleCreate('file')}
              title="New file"
              className="px-2 py-1 rounded-lg bg-orange-600 text-white hover:bg-orange-700 text-xs flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => handleCreate('directory')}
              title="New directory"
              className="px-2 py-1 rounded-lg bg-[#FFEDD5] text-orange-900 hover:bg-[#F2DFCE] text-xs flex items-center gap-1"
            >
              <FolderPlus className="w-3.5 h-3.5" />
            </button>
          </div>

          <ul className="max-h-[340px] overflow-y-auto pr-1">
            <DirectoryTree
              inode={vfs.rootInode}
              selectedInode={selectedNode.inode}
              onSelect={handleSelectNode}
            />
          </ul>
        </section>

        {/* Selected Node Metadata, Permissions & File Editor */}
        <section className="lg:col-span-8 bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="font-mono text-xs text-rose-600 dark:text-orange-300">
                Inode #{selectedNode.inode} · {formatPermissions(selectedNode.permissions, selectedNode.type === 'directory')} · Owner: {selectedNode.owner}:{selectedNode.group}
              </div>
              <h2 className="text-base font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED] mt-0.5">
                {selectedPath}
              </h2>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              {selectedNode.type === 'file' && (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      const err = vfsOpen(selectedPath, 3, 'rw');
                      setFeedback(err ?? `Opened file descriptor for ${selectedPath}.`);
                    }}
                    className="px-2.5 py-1.5 text-xs font-medium bg-[#FFEDD5] text-orange-900 rounded-lg hover:bg-[#F2DFCE]"
                  >
                    Open FD
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const dst = `${selectedPath}.bak`;
                      const err = vfsCopy(selectedPath, dst);
                      setFeedback(err ?? `Copied to ${dst}.`);
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Duplicate
                  </button>
                </>
              )}
              {selectedNode.inode !== vfs.rootInode && (
                <button
                  type="button"
                  onClick={() => {
                    const err = vfsDelete(selectedPath);
                    setFeedback(err ?? `Deleted ${selectedPath}.`);
                    if (!err) setSelectedInode(vfs.rootInode);
                  }}
                  className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-600 border border-red-200 rounded-lg hover:bg-red-50"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
              )}
            </div>
          </div>

          {/* Rename bar */}
          {selectedNode.inode !== vfs.rootInode && (
            <div className="flex items-center gap-2">
              <input
                type="text"
                value={renameTarget}
                onChange={(e) => setRenameTarget(e.target.value)}
                className="flex-1 h-8 px-2.5 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] text-xs font-mono"
              />
              <button
                type="button"
                onClick={() => {
                  const parentPath =
                    selectedNode.parentInode !== null ? getNodePath(vfs, selectedNode.parentInode) : '/';
                  const nextPath = `${parentPath === '/' ? '' : parentPath}/${renameTarget.trim()}`;
                  const err = vfsMove(selectedPath, nextPath);
                  setFeedback(err ?? `Renamed to ${nextPath}.`);
                }}
                className="px-3 py-1.5 text-xs font-medium border border-[#F0CFB0] rounded-lg hover:bg-[#FFF8F0]"
              >
                Rename
              </button>
            </div>
          )}

          {/* Permissions Matrix */}
          <div className="grid grid-cols-3 gap-2 p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F7E6D4] dark:border-[#3D302A] text-xs">
            {(['owner', 'group', 'other'] as const).map((scope) => (
              <div key={scope} className="space-y-1">
                <div className="font-semibold capitalize text-[#1F1612] dark:text-[#FFF7ED]">{scope}</div>
                <div className="flex items-center gap-3">
                  {(['read', 'write', 'execute'] as const).map((bit) => (
                    <label key={bit} className="flex items-center gap-1 cursor-pointer font-mono">
                      <input
                        type="checkbox"
                        checked={selectedNode.permissions[scope][bit]}
                        onChange={() => togglePerm(scope, bit)}
                        className="accent-orange-600"
                      />
                      <span>{bit[0]}</span>
                    </label>
                  ))}
                </div>
              </div>
            ))}
          </div>

          {/* File Content Editor */}
          {selectedNode.type === 'file' ? (
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[#5C473C] dark:text-[#E7D2C3]">
                  File Contents ({selectedNode.sizeBytes} bytes · Blocks: [{selectedNode.blocks.join(', ')}]
                  {selectedNode.indexBlock !== null ? ` · Index Block #${selectedNode.indexBlock}` : ''})
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const err = vfsWrite(selectedPath, editorContent);
                    setFeedback(err ?? `Saved ${editorContent.length} bytes to ${selectedPath}.`);
                  }}
                  className="px-3 py-1 text-xs font-medium text-white bg-orange-600 hover:bg-orange-700 rounded-md"
                >
                  Save File
                </button>
              </div>
              <textarea
                rows={5}
                value={editorContent}
                onChange={(e) => setEditorContent(e.target.value)}
                className="w-full p-3 rounded-lg bg-[#FFF8F0] dark:bg-[#2E241F] border border-[#F0CFB0] dark:border-[#57453C] font-mono text-xs"
              />
            </div>
          ) : (
            <div className="text-xs text-[#856B5E]">
              Directory contains {selectedNode.children.length} immediate entry(ies). Select a file to inspect its disk blocks and contents.
            </div>
          )}
        </section>
      </div>

      {/* Visual Disk Block Allocation Map */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
              Visual Disk Block Explorer ({vfs.allocationMethod.toUpperCase()} Allocation)
            </h2>
            <p className="text-xs text-[#856B5E] dark:text-[#B89D8B]">
              Block Size: {vfs.blockSizeBytes} bytes · Selected file blocks are highlighted in vibrant orange
            </p>
          </div>
          <div className="flex items-center gap-4 text-xs text-[#5C473C] dark:text-[#E7D2C3]">
            <span>System: Superblock/Inodes</span>
            <span>·</span>
            <span>Index: Block Pointer Table</span>
            <span>·</span>
            <span>Data: File Payload</span>
          </div>
        </div>

        <div className="grid grid-cols-8 sm:grid-cols-16 gap-1.5">
          {vfs.blocks.map((blk) => {
            const belongsToSelected = blk.inode !== null && blk.inode === selectedNode.inode;
            return (
              <button
                key={blk.index}
                type="button"
                onClick={() => blk.inode && blk.inode > 0 && handleSelectNode(blk.inode)}
                title={
                  blk.fileName
                    ? `Block #${blk.index}: ${blk.fileName} (${blk.role})${blk.nextBlock !== null ? ` -> #${blk.nextBlock}` : ''}`
                    : `Block #${blk.index}: Free`
                }
                className={`p-1.5 rounded-md border text-center font-mono text-[10px] transition-colors ${
                  blk.role === 'system'
                    ? 'bg-stone-200 dark:bg-stone-800 border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-300'
                    : blk.role === 'free'
                      ? 'bg-[#FFF8F0] dark:bg-[#2E241F] border-[#F7E6D4] dark:border-[#3D302A] text-[#856B5E]'
                      : belongsToSelected
                        ? blk.role === 'index'
                          ? 'bg-rose-600 border-rose-900 text-white font-bold'
                          : 'bg-orange-600 border-orange-900 text-white font-semibold'
                        : blk.role === 'index'
                          ? 'bg-rose-100 dark:bg-rose-950/60 border-orange-300 text-rose-900 dark:text-orange-200'
                          : 'bg-[#FFEDD5] dark:bg-orange-950/50 border-[#FDBA74] text-orange-900 dark:text-orange-200'
                }`}
              >
                <div>{blk.index}</div>
                <div className="text-[9px] truncate">
                  {blk.role === 'free'
                    ? '·'
                    : blk.role === 'index'
                      ? 'IDX'
                      : blk.role === 'system'
                        ? 'SYS'
                        : blk.nextBlock !== null
                          ? `->${blk.nextBlock}`
                          : `I${blk.inode}`}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Open File Descriptors Table */}
      <section className="bg-white dark:bg-[#221B18] border border-[#F2DFCE] dark:border-[#3D302A] rounded-xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#F2DFCE] dark:border-[#3D302A]">
          <h2 className="text-sm font-display font-semibold text-[#1F1612] dark:text-[#FFF7ED]">
            Kernel File Descriptor Table ({vfs.fileDescriptors.length})
          </h2>
        </div>
        {vfs.fileDescriptors.length === 0 ? (
          <div className="p-5 text-xs text-[#856B5E]">
            No user file descriptors opened yet. Select any file above and click &ldquo;Open FD&rdquo; or run open() in System Call Explorer.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs font-mono tabular-nums">
              <thead className="bg-[#FFF8F0] dark:bg-[#2E241F] text-[#5C473C] border-b border-[#F2DFCE] dark:border-[#3D302A]">
                <tr>
                  <th className="py-2 px-4">FD</th>
                  <th className="py-2 px-4">PID</th>
                  <th className="py-2 px-4">Path</th>
                  <th className="py-2 px-4">Mode</th>
                  <th className="py-2 px-4">State</th>
                  <th className="py-2 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFEDD5] dark:divide-[#3D302A]">
                {vfs.fileDescriptors.map((fd) => (
                  <tr key={fd.fd}>
                    <td className="py-2 px-4 font-semibold">{fd.fd}</td>
                    <td className="py-2 px-4">{fd.pid}</td>
                    <td className="py-2 px-4">{fd.path}</td>
                    <td className="py-2 px-4">{fd.mode}</td>
                    <td className={`py-2 px-4 ${fd.state === 'open' ? 'text-emerald-700' : 'text-[#856B5E]'}`}>
                      {fd.state}
                    </td>
                    <td className="py-2 px-4 text-right">
                      {fd.state === 'open' && (
                        <button
                          type="button"
                          onClick={() => vfsClose(fd.fd)}
                          className="text-xs text-orange-600 hover:underline font-sans"
                        >
                          Close
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
};
