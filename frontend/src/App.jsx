import React, { useState, useEffect } from 'react';
import axios from 'axios';
import { Play, Cpu, Code2, Terminal as TerminalIcon, FileCode2, LayoutDashboard } from 'lucide-react';
import MonacoEditor from './components/Editor';
import Sidebar from './components/Sidebar';
import Terminal from './components/Terminal';
import FlashPanel from './components/FlashPanel';
import PromptInput from './components/PromptInput';
import Login from './components/Login';
import OrchestrationView from './components/OrchestrationView';
import ErrorBoundary from './components/ErrorBoundary';

const API_BASE = 'http://localhost:3000/api';

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [workspace, setWorkspace] = useState(null);
  const [activeTab, setActiveTab] = useState('prompt'); // 'prompt', 'editor', 'orchestration'
  const [code, setCode] = useState('// Enter a prompt to generate code...');
  const [logs, setLogs] = useState('');
  const [isCompiling, setIsCompiling] = useState(false);
  const [isFlashing, setIsFlashing] = useState(false);
  const [flashPhase, setFlashPhase] = useState(null);
  const [flashProgress, setFlashProgress] = useState(null);
  const [flashError, setFlashError] = useState(null);
  const [serialConnected, setSerialConnected] = useState(false);
  const [serialPort, setSerialPort] = useState(null);
  const [compileReady, setCompileReady] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);
  const [intentPlan, setIntentPlan] = useState(null);
  const [wiring, setWiring] = useState(null);
  const [gpioConflicts, setGpioConflicts] = useState([]);
  const [gpioAllocations, setGpioAllocations] = useState({});
  const [reservedPins, setReservedPins] = useState([]);
  const [policyMode, setPolicyMode] = useState('prototype');
  const [boardProfileId, setBoardProfileId] = useState('esp32-s3-devkit');
  const [boardProfile, setBoardProfile] = useState(null);
  const [boardDiagnostics, setBoardDiagnostics] = useState(null);
  const [unavailablePins, setUnavailablePins] = useState([]);
  const [buildStatus, setBuildStatus] = useState(null);
  const [pipelineState, setPipelineState] = useState(null);
  const [pipelineBlockedReason, setPipelineBlockedReason] = useState(null);
  const [compileBlocked, setCompileBlocked] = useState(false);
  
  useEffect(() => {
    if (!workspace) return;
    
    const eventSource = new EventSource(`${API_BASE}/stream/${workspace}`);

    eventSource.onmessage = (event) => {
      const data = JSON.parse(event.data);
      
      if (data.type === 'connected') {
        setLogs(prev => prev + '\n' + data.logs);
      } else if (data.type === 'status') {
        if (data.buildStatus) {
          setBuildStatus(data.buildStatus);
          if (data.buildStatus.compileStatus === 'success') setCompileReady(true);
          if (data.buildStatus.compileStatus === 'error') setCompileReady(false);
          if (data.buildStatus.flashStatus === 'success') setFlashPhase('completed');
        }
        if (data.logs) setLogs(prev => prev + '\n' + data.logs);
      } else if (data.type === 'error') {
        if (data.buildStatus) setBuildStatus(data.buildStatus);
        if (data.logs) setLogs(prev => prev + '\n' + data.logs);
        setIsGenerating(false);
      } else if (data.type === 'flash') {
        if (data.buildStatus) setBuildStatus(data.buildStatus);
        if (data.phase) {
          setFlashPhase(data.phase);
          if (data.phase === 'failed') {
            setIsFlashing(false);
            setFlashError(data.error || 'Flash failed');
            setCompileReady(true);
          } else if (data.phase === 'completed') {
            setIsFlashing(false);
            setFlashError(null);
          } else {
            setIsFlashing(true);
            setFlashError(null);
          }
        }
        if (typeof data.progress === 'number') setFlashProgress(data.progress);
        if (data.logs) setLogs((prev) => prev + '\n' + data.logs);
      } else if (data.type === 'serial') {
        if (data.event === 'connected') {
          setSerialConnected(true);
          setSerialPort(data.port || null);
          if (data.logs) setLogs((prev) => prev + '\n' + data.logs);
        } else if (data.event === 'disconnected' || data.event === 'stopped') {
          setSerialConnected(false);
          if (data.logs) setLogs((prev) => prev + '\n' + data.logs);
        } else if (data.event === 'error') {
          setSerialConnected(false);
          const type = data.errorType ? ` [${data.errorType}]` : '';
          setLogs((prev) => prev + `\n> Serial error${type}: ${data.error || 'Unknown'}`);
        } else if (data.data) {
          setLogs((prev) => prev + data.data);
        }
      } else if (data.type === 'done') {
        const payload = data.payload;
        setCode(payload.sourceCode || '');
        setIntentPlan(payload.intentPlan || null);
        setWiring(payload.wiring || payload.wiringPlan || null);
        setGpioConflicts(payload.validationConflicts || []);
        setGpioAllocations(payload.gpioAllocations || {});
        setReservedPins(payload.reservedPins || []);
        setUnavailablePins(payload.unavailablePins || []);
        setPolicyMode(payload.policyMode || 'prototype');
        setBoardProfile(payload.boardProfile || payload.intentPlan?.boardProfile || null);
        setBoardDiagnostics(payload.boardDiagnostics || payload.intentPlan?.boardDiagnostics || null);
        if (payload.intentPlan?.boardProfile?.id) {
          setBoardProfileId(payload.intentPlan.boardProfile.id);
        }
        if (payload.buildStatus) setBuildStatus(payload.buildStatus);
        const ps = payload.pipelineState || payload.intentPlan?.pipelineState;
        setPipelineState(ps || null);
        setPipelineBlockedReason(
          payload.error || ps?.fatalReason || payload.intentPlan?.pipelineState?.fatalReason || null
        );
        const blocked = ps?.compilation === 'blocked' || ps?.canCompile === false || !payload.success;
        setCompileBlocked(!!blocked);
        setCompileReady(false);
        setFlashPhase(null);
        setFlashError(null);

        if (!payload.success) {
          setLogs(prev => prev + `\n> Project generation completed with validation issues: ${payload.error || 'Check validation conflicts.'}`);
        } else {
          setLogs(prev => prev + `\n> Generation successful! Workspace: ${payload.workspaceId}`);
        }
        setIsGenerating(false);
      }
    };

    eventSource.onerror = () => {
      // Reconnection handled automatically by browser, optionally log it.
    };

    return () => {
      eventSource.close();
    };
  }, [workspace]);
  


  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} />;
  }

  const handleGenerate = async (prompt) => {
    try {
      setIsGenerating(true);
      setBuildStatus(null);
      setLogs((prev) => prev + `\n> Generating project for prompt: "${prompt}"...`);
      
      const res = await axios.post(`${API_BASE}/generate-project`, {
        prompt,
        boardProfileId,
      });

      if (res.data.success && res.data.workspaceId) {
        setWorkspace(res.data.workspaceId);
        setCompileReady(false);
        setCompileBlocked(false);
        setPipelineState(null);
        setPipelineBlockedReason(null);
        setFlashPhase(null);
        setFlashError(null);
        setFlashProgress(null);
        setSerialConnected(false);
        setSerialPort(null);
        setIsFlashing(false);
        setActiveTab('orchestration');
      } else {
        setLogs(prev => prev + `\n> Error: ${res.data.error || 'Failed to initiate pipeline.'}`);
        setIsGenerating(false);
      }
    } catch (err) {
      setLogs((prev) => prev + `\n> Error generating project: ${err.message}`);
      setIsGenerating(false);
    }
  };

  const handleReconnectSerial = async () => {
    if (!workspace) return;
    try {
      const res = await axios.post(`${API_BASE}/serial-monitor/start`, {
        workspaceId: workspace,
        port: serialPort,
      });
      if (res.data.success) {
        setLogs((prev) => prev + `\n> Serial monitor reconnecting on ${res.data.port}...`);
      }
    } catch (err) {
      const data = err.response?.data;
      setLogs(
        (prev) =>
          prev +
          `\n> Reconnect failed${data?.errorType ? ` [${data.errorType}]` : ''}: ${data?.error || err.message}`
      );
    }
  };

  const handleCompile = async () => {
    if (!workspace || compileBlocked) {
      setLogs((prev) => prev + `\n> Compile blocked: ${pipelineBlockedReason || 'fix orchestration errors first'}`);
      return;
    }
    setIsCompiling(true);
    setLogs((prev) => prev + `\n> Compiling code for ESP32-S3...`);
    try {
      const res = await axios.post(`${API_BASE}/compile`, {
        workspaceId: workspace,
        modifiedCode: code
      });
      setLogs((prev) => prev + `\n` + res.data.logs);
      if (res.data.success) {
        setCompileReady(true);
        setLogs((prev) => prev + `\n> Compilation successful! Binary ready to flash.`);
      } else {
        setCompileReady(false);
        setLogs((prev) => prev + `\n> Compilation failed.`);
      }
    } catch (err) {
      const data = err.response?.data;
      if (data?.errorType === 'PIPELINE_BLOCKED' || data?.errorType === 'INVALID_FIRMWARE') {
        setCompileBlocked(true);
        setPipelineBlockedReason(data.error);
        if (data.pipelineState) setPipelineState(data.pipelineState);
        setLogs((prev) => prev + `\n> Compile blocked: ${data.error}`);
      } else if (data?.errorType) {
        setLogs((prev) => prev + `\n> Error: ${JSON.stringify(data, null, 2)}`);
      } else {
        setLogs((prev) => prev + `\n> Error compiling: ${err.message}`);
      }
    } finally {
      setIsCompiling(false);
    }
  };

  return (
    <ErrorBoundary>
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
              disabled={isCompiling || compileBlocked}
              title={compileBlocked ? pipelineBlockedReason || 'Compile blocked' : 'Compile firmware'}
              className={`flex items-center space-x-1 px-3 py-1 rounded text-xs font-medium ${
                isCompiling
                  ? 'bg-gray-600'
                  : compileBlocked
                    ? 'bg-gray-700 cursor-not-allowed opacity-60'
                    : 'bg-vscode-accent hover:bg-blue-600'
              } text-white transition-colors`}
            >
              <Play size={14} />
              <span>{isCompiling ? 'Compiling...' : compileBlocked ? 'Compile blocked' : 'Compile'}</span>
            </button>
          )}
          <FlashPanel
            workspaceId={workspace}
            isFlashing={isFlashing}
            setIsFlashing={setIsFlashing}
            setLogs={setLogs}
            flashPhase={flashPhase}
            flashProgress={flashProgress}
            flashError={flashError}
            serialConnected={serialConnected}
            serialPort={serialPort}
            onReconnectSerial={handleReconnectSerial}
            compileReady={compileReady && !compileBlocked}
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
            <div
              className={`flex items-center space-x-2 px-4 py-2 cursor-pointer border-t-2 ${activeTab === 'orchestration' ? 'border-vscode-accent bg-vscode-bg' : 'border-transparent text-gray-400 hover:bg-vscode-hover'}`}
              onClick={() => setActiveTab('orchestration')}
            >
              <LayoutDashboard size={14} className="text-cyan-400" />
              <span className="text-xs">Orchestration</span>
            </div>
          </div>

          {/* Content Pane */}
          <div className="flex-1 overflow-hidden relative">
            {activeTab === 'prompt' ? (
              <PromptInput
                onGenerate={handleGenerate}
                boardProfileId={boardProfileId}
                onBoardProfileChange={setBoardProfileId}
                isGenerating={isGenerating}
              />
            ) : activeTab === 'editor' ? (
              <MonacoEditor code={code} setCode={setCode} />
            ) : (
              <OrchestrationView
                intentPlan={intentPlan}
                wiringData={wiring}
                graphData={intentPlan}
                buildStatus={buildStatus}
                gpioConflicts={gpioConflicts}
                gpioAllocations={gpioAllocations}
                reservedPins={reservedPins}
                policyMode={policyMode}
                boardProfile={boardProfile}
                boardDiagnostics={boardDiagnostics}
                unavailablePins={unavailablePins}
                pipelineState={pipelineState}
                fatalReason={pipelineBlockedReason}
                isLoading={isGenerating}
              />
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
          {isCompiling
            ? 'Compiling...'
            : isFlashing
              ? `Flashing: ${flashPhase || '...'}`
              : serialConnected
                ? `Monitor: ${serialPort || 'active'}`
                : 'Ready'}
        </div>
      </div>
    </div>
    </ErrorBoundary>
  );
}

export default App;
