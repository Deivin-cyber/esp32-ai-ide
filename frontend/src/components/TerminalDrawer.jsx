import React, { useState } from 'react';
import { ChevronDown, ChevronUp, GripHorizontal, Terminal as TerminalIcon } from 'lucide-react';
import Terminal from './Terminal';

const TerminalDrawer = ({ logs, visible, onToggle }) => {
  const [height, setHeight] = useState(240);

  const startResize = (event) => {
    event.preventDefault();
    const startY = event.clientY;
    const startHeight = height;

    const handleMove = (moveEvent) => {
      const nextHeight = Math.min(420, Math.max(120, startHeight + startY - moveEvent.clientY));
      setHeight(nextHeight);
    };

    const stopResize = () => {
      window.removeEventListener('mousemove', handleMove);
      window.removeEventListener('mouseup', stopResize);
    };

    window.addEventListener('mousemove', handleMove);
    window.addEventListener('mouseup', stopResize);
  };

  return (
    <div className="border-t border-vscode-border bg-vscode-panel">
      <div className="h-8 flex items-center justify-between px-4 bg-[#252526]">
        <button
          type="button"
          onClick={onToggle}
          className="flex items-center gap-2 text-xs font-medium text-gray-300 hover:text-white"
          title={visible ? 'Hide build output' : 'Show build output'}
        >
          <TerminalIcon size={14} />
          <span>Build Output</span>
          {visible ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
        {visible && (
          <button
            type="button"
            onMouseDown={startResize}
            className="cursor-ns-resize text-gray-500 hover:text-gray-300 px-3"
            title="Resize output drawer"
          >
            <GripHorizontal size={16} />
          </button>
        )}
      </div>
      {visible && (
        <div style={{ height }} className="overflow-auto p-2">
          <Terminal logs={logs} />
        </div>
      )}
    </div>
  );
};

export default TerminalDrawer;
