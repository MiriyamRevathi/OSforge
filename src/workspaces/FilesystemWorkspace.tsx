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
