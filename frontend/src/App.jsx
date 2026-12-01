import React, { useState, useEffect } from 'react';
import axios from 'axios';
import MonacoEditor from './components/Editor';
import FlashPanel from './components/FlashPanel';
import Login from './components/Login';
import ErrorBoundary from './components/ErrorBoundary';
import ProfileMenu from './components/ProfileMenu';

import { API_BASE } from './api';
import { Workbench, ProjectStage, WiringStage, CodeStage, DebugStage, getConnections } from './components/Workbench';

function firstCompilerIssue(logs, fallback = 'Open Full logs for the compiler output.') {
  const lines = String(logs || '').split(/\r?\n/).map(line => line.trim());
  return lines.find(line => /:\d+(?::\d+)?: (?:fatal )?error:/i.test(line))
    || lines.find(line => /error|not recognized|not found|ENOENT/i.test(line) && !/^exit status/i.test(line))
    || fallback;
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [workspace, setWorkspace] = useState(null);
  const [activeTab, setActiveTab] = useState('prompt');
  const [pinEdit, setPinEdit] = useState(null);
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
  const [boardProfileId, setBoardProfileId] = useState('');
  const [boardProfile, setBoardProfile] = useState(null);
  const [boardDiagnostics, setBoardDiagnostics] = useState(null);
  const [buildStatus, setBuildStatus] = useState(null);
  const [pipelineState, setPipelineState] = useState(null);
  const [pipelineBlockedReason, setPipelineBlockedReason] = useState(null);
  const [compileBlocked, setCompileBlocked] = useState(false);
  const [conversation, setConversation] = useState([]);
  const [recentProjects, setRecentProjects] = useState([]);
  const [projectError, setProjectError] = useState('');
  const [recipeChoices, setRecipeChoices] = useState([]);
  const [compilerError, setCompilerError] = useState('');
  const [hardware, setHardware] = useState('Not tested');
  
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
        setProjectError(data.logs || 'Project generation failed. Check the backend and retry.');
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
        setConversation(payload.promptHistory || []);
        setRecentProjects((prev) => {
          const title =
            payload.intentPlan?.resolvedModules?.join(', ') ||
            payload.workspaceId ||
            'ESP32 workspace';
          const next = [
            { id: payload.workspaceId, title, updatedAt: new Date().toISOString() },
            ...prev.filter((project) => project.id !== payload.workspaceId),
          ];
          return next.slice(0, 5);
        });

        if (!payload.success) {
          setLogs(prev => prev + `\n> Project generation completed with validation issues: ${payload.error || 'Check validation conflicts.'}`);
        } else {
          setLogs(prev => prev + `\n> Workspace updated successfully: ${payload.workspaceId}`);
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

  const handleSubmitPrompt = async (prompt, options = {}) => {
    if (isGenerating || isCompiling || isFlashing) return false;
    setProjectError('');
    setRecipeChoices([]);
    const isUpdate = options.mode === 'update' && workspace;
    const userMessage = {
      role: 'user',
      content: prompt,
      createdAt: new Date().toISOString(),
    };
    setConversation((prev) => [...prev, userMessage]);

    try {
      setIsGenerating(true);
      setBuildStatus(null);
      setLogs((prev) =>
        prev + `\n> ${isUpdate ? 'Applying workspace update' : 'Creating workspace'}: "${prompt}"`
      );
      
      const path = isUpdate ? `/workspace/${workspace}/update` : '/generate-project';
      const res = await axios.post(`${API_BASE}${path}`, { prompt, boardProfileId, componentIds: options.componentIds, recipeId: options.recipeId });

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
        setCompilerError('');
        setHardware('Not tested');
        return true;
      } else {
        setProjectError(res.data.error || 'Could not start project generation.');
        setLogs(prev => prev + `\n> Error: ${res.data.error || 'Failed to initiate pipeline.'}`);
        setIsGenerating(false);
      }
    } catch (err) {
      const message = !err.response || [502, 503, 504].includes(err.response.status) ||
        (import.meta.env.DEV && err.response.status === 500 && err.response.data === '')
        ? 'Could not reach the firmware backend. Start the backend server, then try again.'
        : err.response.data?.error || err.message;
      setProjectError(message);
      setRecipeChoices(err.response?.data?.choices || []);
      setConversation((prev) => [
        ...prev,
        {
          role: 'assistant',
          content: `I could not ${isUpdate ? 'update' : 'create'} the workspace: ${message}`,
          createdAt: new Date().toISOString(),
        },
      ]);
      setLogs((prev) => prev + `\n> Workspace request failed: ${message}`);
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
    setCompilerError('');
    setCompileReady(false);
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
        setCompilerError(firstCompilerIssue(res.data.logs));
        setLogs((prev) => prev + `\n> Compilation failed.`);
      }
    } catch (err) {
      const data = err.response?.data;
      setCompilerError(firstCompilerIssue(data?.logs, data?.details || data?.error || err.message));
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

  const handleLogout = () => {
    setIsAuthenticated(false);
    setWorkspace(null);
    setIntentPlan(null);
    setWiring(null);
    setBoardProfile(null);
    setBoardDiagnostics(null);
    setGpioAllocations({});
    setGpioConflicts([]);
    setBuildStatus(null);
    setPipelineState(null);
    setCompileBlocked(false);
    setPipelineBlockedReason(null);
    setCompileReady(false);
    setFlashPhase(null);
    setFlashError(null);
    setCompilerError('');
    setProjectError('');
    setHardware('Not tested');
    setConversation([]);
    setRecentProjects([]);
    setLogs('');
    setActiveTab('prompt');
  };

  const handleSelectWorkspace = async (workspaceId) => {
    try {
      const res = await axios.get(`${API_BASE}/workspace/${workspaceId}`);
      const data = res.data;
      setWorkspace(workspaceId);
      setCode(data.sourceCode || '');
      setGpioAllocations(data.intentPlan?.gpioAllocations || {});
      setGpioConflicts(data.intentPlan?.validationConflicts || []);
      setBoardProfile(data.intentPlan?.boardProfile || null);
      setBoardDiagnostics(data.intentPlan?.boardDiagnostics || null);
      setBoardProfileId(data.boardProfileId || data.intentPlan?.boardProfile?.id || 'esp32-s3-devkit');
      setCompileReady(data.buildStatus?.compileStatus === 'success');
      setCompileBlocked(data.pipelineState?.canCompile === false);
      setPipelineBlockedReason(data.pipelineState?.fatalReason || null);
      setFlashPhase(data.buildStatus?.flashStatus === 'success' ? 'completed' : null);
      setFlashError(null);
      setCompilerError('');
      setProjectError('');
      setHardware('Not tested');
      setIntentPlan(data.intentPlan || null);
      setWiring(data.wiringPlan || null);
      setBuildStatus(data.buildStatus || null);
      setPipelineState(data.pipelineState || null);
      setConversation(data.promptHistory || []);
      setActiveTab('prompt');
    } catch (err) {
      setLogs((prev) => prev + `\n> Could not open workspace: ${err.message}`);
    }
  };

  const rows = getConnections(wiring, intentPlan);
  const title = conversation.find(message => message.role === 'user')?.content;
  const compileDisabled = !workspace || !code.trim() || isGenerating || isCompiling || isFlashing || compileBlocked;
  const generated = !!intentPlan && !!code.trim();
  const flash = <FlashPanel
    workspaceId={workspace}
    isFlashing={isFlashing}
    setIsFlashing={setIsFlashing}
    setLogs={setLogs}
    flashPhase={flashPhase}
    flashProgress={flashProgress}
    flashError={flashError}
    onFlashRequestError={(message) => {
      setFlashPhase('failed');
      setFlashError(message);
    }}
    serialConnected={serialConnected}
    serialPort={serialPort}
    onReconnectSerial={handleReconnectSerial}
    compileReady={compileReady && !compileBlocked && !isGenerating && !isCompiling}
  />;

  return (
    <ErrorBoundary>
      <Workbench tab={activeTab} navigate={tab => { setPinEdit(null); setActiveTab(tab); }} board={boardProfile} boardId={boardProfileId} workspace={workspace} title={title} busy={isGenerating}
        profile={<ProfileMenu workspaceId={workspace} recentProjects={recentProjects} onSelectWorkspace={handleSelectWorkspace} onLogout={handleLogout} />}>
        {activeTab === 'prompt' && <ProjectStage workspace={workspace} submit={handleSubmitPrompt} busy={isGenerating} boardId={boardProfileId}
          workspaceBoardId={boardProfile?.id} selectBoard={setBoardProfileId} rows={rows} intent={intentPlan} conflicts={gpioConflicts} blocker={pipelineBlockedReason}
          error={projectError} recipeChoices={recipeChoices} messages={conversation} pinEdit={pinEdit} />}
        {activeTab === 'wiring' && <WiringStage rows={rows} conflicts={gpioConflicts} board={boardProfile} boardId={boardProfileId} diagnostics={boardDiagnostics}
          allocations={gpioAllocations} intent={intentPlan} navigate={setActiveTab} editPins={row => { setPinEdit(row); setActiveTab('prompt'); }} />}
        {activeTab === 'editor' && <CodeStage intent={intentPlan} editor={<MonacoEditor code={code} setCode={(value) => {
          setCode(value ?? '');
          setCompileReady(false);
          setBuildStatus(previous => previous ? { ...previous, compileStatus: 'idle', flashStatus: 'idle' } : previous);
          setFlashPhase(null);
          setFlashError(null);
          setCompilerError('');
          setHardware('Not tested');
        }} readOnly={isCompiling || isGenerating || isFlashing} />} compile={handleCompile} compileDisabled={compileDisabled}
          compiling={isCompiling} code={code} generated={generated} error={compilerError || pipelineBlockedReason} logs={logs} navigate={setActiveTab} />}
        {activeTab === 'debug' && <DebugStage build={isCompiling ? 'Compiling…' : compileReady ? 'Compiled successfully' : compilerError ? 'Compilation failed' : compileBlocked ? 'Blocked by project validation' : 'Not compiled'}
          upload={isFlashing ? 'Uploading…' : flashPhase === 'completed' ? 'Uploaded successfully' : flashError ? 'Upload failed' : 'Not uploaded'}
          hardware={hardware} setHardware={setHardware} ledPin={gpioAllocations.LED?.pin} error={compilerError || pipelineBlockedReason}
          flashError={flashError} logs={logs} flash={flash} compileReady={compileReady && !compileBlocked} />}
      </Workbench>
    </ErrorBoundary>
  );
}

export default App;
