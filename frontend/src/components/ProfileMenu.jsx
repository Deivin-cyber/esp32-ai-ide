import React, { useState } from 'react';
import { Clock3, LogOut, Settings, UserRound, Briefcase } from 'lucide-react';

const ProfileMenu = ({ workspaceId, recentProjects = [], onSelectWorkspace, onLogout }) => {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className="h-8 w-8 rounded bg-vscode-hover border border-vscode-border flex items-center justify-center text-gray-200 hover:text-white"
        title="Profile and workspace settings"
      >
        <UserRound size={16} />
      </button>

      {open && (
        <div className="absolute right-0 top-10 z-50 w-80 rounded-lg border border-vscode-border bg-[#252526] shadow-2xl">
          <div className="p-4 border-b border-vscode-border">
            <div className="flex items-center gap-3">
              <div className="h-9 w-9 rounded bg-vscode-accent/20 flex items-center justify-center text-blue-300">
                <UserRound size={18} />
              </div>
              <div>
                <div className="text-sm font-semibold text-white">Demo User</div>
                <div className="text-xs text-gray-400">Embedded AI workspace</div>
              </div>
            </div>
          </div>

          <div className="p-2 border-b border-vscode-border">
            <div className="px-2 py-1 text-[11px] uppercase tracking-wide text-gray-500 flex items-center gap-2">
              <Briefcase size={12} />
              Workspace
            </div>
            <button
              type="button"
              className="w-full text-left rounded px-2 py-2 text-xs text-gray-300 hover:bg-vscode-hover"
              title={workspaceId || 'No active workspace'}
            >
              {workspaceId || 'No active workspace'}
            </button>
          </div>

          <div className="p-2 border-b border-vscode-border">
            <div className="px-2 py-1 text-[11px] uppercase tracking-wide text-gray-500 flex items-center gap-2">
              <Clock3 size={12} />
              Recent Projects
            </div>
            {recentProjects.length === 0 ? (
              <div className="px-2 py-2 text-xs text-gray-500">No recent projects yet</div>
            ) : (
              recentProjects.map((project) => (
                <button
                  key={project.id}
                  type="button"
                  onClick={() => {
                    onSelectWorkspace?.(project.id);
                    setOpen(false);
                  }}
                  className="w-full rounded px-2 py-2 text-left hover:bg-vscode-hover"
                  title={project.id}
                >
                  <div className="text-xs text-gray-200 truncate">{project.title}</div>
                  <div className="text-[11px] text-gray-500 truncate">{project.id}</div>
                </button>
              ))
            )}
          </div>

          <div className="p-2">
            <button
              type="button"
              className="w-full flex items-center gap-2 rounded px-2 py-2 text-xs text-gray-300 hover:bg-vscode-hover"
            >
              <Settings size={14} />
              Preferences
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="w-full flex items-center gap-2 rounded px-2 py-2 text-xs text-red-300 hover:bg-red-500/10"
            >
              <LogOut size={14} />
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProfileMenu;
