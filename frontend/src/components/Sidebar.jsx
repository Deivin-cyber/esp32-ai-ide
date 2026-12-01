import React from 'react';
import { Files, Settings, Cpu, Bot } from 'lucide-react';

const Sidebar = ({ activeTab, setActiveTab }) => {
  return (
    <div className="w-12 bg-vscode-sidebar border-r border-vscode-border flex flex-col items-center py-4 space-y-6">
      <button 
        className={`p-2 rounded-lg transition-colors ${activeTab === 'prompt' ? 'text-vscode-accent bg-vscode-hover' : 'text-gray-400 hover:text-gray-200 hover:bg-vscode-hover'}`}
        title="AI Workspace"
        onClick={() => setActiveTab('prompt')}
      >
        <Bot size={24} />
      </button>
      <button 
        className={`p-2 rounded-lg transition-colors ${activeTab === 'editor' ? 'text-vscode-accent bg-vscode-hover' : 'text-gray-400 hover:text-gray-200 hover:bg-vscode-hover'}`}
        title="Firmware editor"
        onClick={() => setActiveTab('editor')}
      >
        <Files size={24} />
      </button>
      <button className="text-gray-400 hover:text-gray-200 hover:bg-vscode-hover p-2 rounded-lg transition-colors" title="Board and components">
        <Cpu size={24} />
      </button>
      <div className="flex-1"></div>
      <button className="text-gray-400 hover:text-gray-200 hover:bg-vscode-hover p-2 rounded-lg transition-colors" title="Settings">
        <Settings size={24} />
      </button>
    </div>
  );
};

export default Sidebar;
