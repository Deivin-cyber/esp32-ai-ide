import React, { useState } from 'react';
import axios from 'axios';
import { Play, Cpu, Code2, Terminal as TerminalIcon, FileCode2 } from 'lucide-react';
import MonacoEditor from './components/Editor';
import Sidebar from './components/Sidebar';
import Terminal from './components/Terminal';
import FlashPanel from './components/FlashPanel';
import PromptInput from './components/PromptInput';
import Login from './components/Login';

const API_BASE = 'http://localhost:3000/api';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [workspace, setWorkspace] = useState(null);
  const [activeTab, setActiveTab] = useState('prompt'); // 'prompt', 'editor'
  const [code, setCode] = useState('// Enter a prompt to generate code...');
  const [logs, setLogs] = useState('');
  const [isCompiling, setIsCompiling] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);

  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  const handleGenerate = async (prompt) => {
    try {
      setLogs((prev) => prev + `\n> Generating project for prompt: "${prompt}"...`);
      const res = await axios.post(`${API_BASE}/generate-project`, { prompt });
      setWorkspace(res.data.workspaceId);
      setCode(res.data.sourceCode);
      setActiveTab('editor');
      setLogs((prev) => prev + `\n> Generation successful! Workspace: ${res.data.workspaceId}`);
    } catch (err) {
      setLogs((prev) => prev + `\n> Error generating project: ${err.message}`);
    }
  };

  const handleCompile = async () => {
    if (!workspace) return;
    setIsCompiling(true);
    setLogs((prev) => prev + `\n> Compiling code for ESP32-S3...`);
    try {
      const res = await axios.post(`${API_BASE}/compile`, { 
        workspaceId: workspace,
        modifiedCode: code
      });
      setLogs((prev) => prev + `\n` + res.data.logs);
      if (res.data.success) {
        setLogs((prev) => prev + `\n> Compilation successful! Binary ready to flash.`);
      } else {
        setLogs((prev) => prev + `\n> Compilation failed.`);
      }
    } catch (err) {
      setLogs((prev) => prev + `\n> Error compiling: ${err.message}`);
    } finally {
      setIsCompiling(false);
    }
  };

  return (
    <div className="flex flex-col h-screen bg-vscode-bg text-vscode-text">
      {/* Top Bar */}
      <div className="h-10 border-b border-vscode-border flex items-center justify-between px-4 bg-vscode-activityBar">
        <div className="flex items-center space-x-2 text-vscode-text">
          <Cpu size={18} className="text-vscode-accent" />
          <span className="font-semibold text-sm">ESP32-S3 AI IDE</span>
        </div>
        <div className="flex items-center space-x-4">
          {workspace && (
            <button 
              onClick={handleCompile}
              disabled={isCompiling}
              className={`flex items-center space-x-1 px-3 py-1 rounded text-xs font-medium ${isCompiling ? 'bg-gray-600' : 'bg-vscode-accent hover:bg-blue-600'} text-white transition-colors`}
            >
              <Play size={14} />
              <span>{isCompiling ? 'Compiling...' : 'Compile'}</span>
            </button>
          )}
          <FlashPanel 
            workspaceId={workspace} 
            isFlashing={isFlashing}
            setIsFlashing={setIsFlashing}
            setLogs={setLogs}
          />
        </div>
      </div>

      {/* Main Layout */}
      <div className="flex flex-1 overflow-hidden">
        {/* Activity Bar & Sidebar */}
        <Sidebar activeTab={activeTab} setActiveTab={setActiveTab} />

        {/* Editor / Content Area */}
        <div className="flex-1 flex flex-col min-w-0 bg-vscode-bg">
          {/* Tabs */}
          <div className="flex h-9 bg-vscode-activityBar border-b border-vscode-border overflow-x-auto hide-scrollbar">
            <div 
              className={`flex items-center space-x-2 px-4 py-2 cursor-pointer border-t-2 ${activeTab === 'prompt' ? 'border-vscode-accent bg-vscode-bg' : 'border-transparent text-gray-400 hover:bg-vscode-hover'}`}
              onClick={() => setActiveTab('prompt')}
            >
              <TerminalIcon size={14} />
              <span className="text-xs">AI Prompt</span>
            </div>
            <div 
              className={`flex items-center space-x-2 px-4 py-2 cursor-pointer border-t-2 ${activeTab === 'editor' ? 'border-vscode-accent bg-vscode-bg' : 'border-transparent text-gray-400 hover:bg-vscode-hover'}`}
              onClick={() => setActiveTab('editor')}
            >
              <FileCode2 size={14} className="text-yellow-400" />
              <span className="text-xs">main.ino</span>
            </div>
          </div>

          {/* Content Pane */}
          <div className="flex-1 overflow-hidden relative">
            {activeTab === 'prompt' ? (
              <PromptInput onGenerate={handleGenerate} />
            ) : (
              <MonacoEditor code={code} setCode={setCode} />
            )}
          </div>

          {/* Bottom Panel (Terminal) */}
          <div className="h-64 border-t border-vscode-border bg-vscode-panel flex flex-col">
            <div className="flex items-center px-4 h-8 border-b border-vscode-border uppercase text-[11px] tracking-wider font-semibold text-gray-300">
              Terminal Output
            </div>
            <div className="flex-1 overflow-auto p-2">
              <Terminal logs={logs} />
            </div>
          </div>
        </div>
      </div>
      
      {/* Status Bar */}
      <div className="h-6 bg-vscode-accent text-white flex items-center px-4 text-xs justify-between">
        <div className="flex items-center space-x-4">
          <span>ESP32-S3 IDE</span>
          {workspace && <span>Workspace: {workspace}</span>}
        </div>
        <div>
          {isCompiling ? 'Compiling...' : isFlashing ? 'Flashing...' : 'Ready'}
        </div>
      </div>
    </div>
  );
}

export default App;
