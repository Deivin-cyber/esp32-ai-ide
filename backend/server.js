const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs-extra');

const aiPipeline = require('./ai/pipeline');
const codeAssembler = require('./engine/assembler');
const compiler = require('./compiler/arduino');
const { listSerialPorts } = require('./services/serialPorts');
const esp32Flasher = require('./flasher/esp32Flasher').Esp32Flasher;
const serialMonitor = require('./services/serialMonitor');
const PipelineState = require('./engine/pipelineState');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// In-memory store for sessions/workspaces
const workspaces = {};
const clients = {};
/** @type {Set<string>} workspaceIds with an active flash job */
const activeFlashJobs = new Set();

const defaultBuildStatus = () => ({
  intentParsed: 'idle',
  depsResolved: 'idle',
  firmwareGenerated: 'idle',
  compileStatus: 'idle',
  flashStatus: 'idle',
});

// Helper to send SSE events
const sendSSE = (workspaceId, data) => {
  if (clients[workspaceId]) {
    clients[workspaceId].write(`data: ${JSON.stringify(data)}\n\n`);
  }
};

// List board profiles
app.get('/api/board-profiles', (_req, res) => {
  try {
    const { BoardProfileRegistry } = require('./engine/boardProfile');
    const registry = new BoardProfileRegistry();
    res.json({ success: true, defaultProfileId: registry.defaultProfileId, profiles: registry.listProfiles() });
  } catch (error) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// 1. Generate Project from Prompt
app.post('/api/generate-project', async (req, res) => {
  try {
    const { prompt, boardProfileId } = req.body;
    if (!prompt) return res.status(400).json({ error: "Prompt is required" });

    const workspaceId = `esp32_project_${uuidv4().replace(/-/g, '').substring(0, 8)}`;
    
    workspaces[workspaceId] = {
      id: workspaceId,
      status: 'pending',
      buildStatus: {
        ...defaultBuildStatus(),
        intentParsed: 'pending',
      }
    };

    // Respond immediately to let frontend subscribe to SSE
    res.status(200).json({ workspaceId, success: true });

    // Start async pipeline
    setImmediate(async () => {
      try {
        const timeoutPromise = new Promise((_, reject) => setTimeout(() => reject(new Error("Pipeline timeout")), 30000));
        
        // Stage 1: AI Intent Analysis
        sendSSE(workspaceId, { type: 'status', buildStatus: workspaces[workspaceId].buildStatus, logs: `> Analyzing intent for: "${prompt}"` });
        
        const aiResult = await Promise.race([
          aiPipeline.processPrompt(prompt, { boardProfileId }),
          timeoutPromise
        ]);

        if (!aiResult) throw new Error('AI pipeline returned no result');
        
        workspaces[workspaceId].buildStatus.intentParsed = 'success';
        workspaces[workspaceId].buildStatus.depsResolved = 'pending';
        workspaces[workspaceId].aiResult = aiResult;
        
        const intentPlan = aiResult.intentPlan || {};
        const validationConflicts = Array.isArray(intentPlan.validationConflicts)
          ? intentPlan.validationConflicts
          : [];
        const pipelineState =
          aiResult.pipelineState ||
          PipelineState.buildPipelineState({
            validationConflicts,
            orchestrationValidation: intentPlan.orchestrationValidation,
            sourceCode: aiResult.sourceCode || '',
            actionGraphError: intentPlan.actionGraphError,
          });
        const hasFatalConflicts =
          aiResult.hasFatalConflicts ?? PipelineState.hasFatalConflicts(validationConflicts);
        const canCompile = pipelineState.canCompile;

        sendSSE(workspaceId, {
          type: 'status',
          buildStatus: workspaces[workspaceId].buildStatus,
          logs: `> Resolving dependencies and allocating GPIOs...`,
        });

        await new Promise((r) => setTimeout(r, 1000));
        workspaces[workspaceId].buildStatus.depsResolved = 'success';

        let sourceCode = '';
        if (!canCompile) {
          const reason =
            pipelineState.fatalReason || 'Fatal orchestration failure';
          sendSSE(workspaceId, {
            type: 'status',
            buildStatus: workspaces[workspaceId].buildStatus,
            logs: `> ${reason}. Pipeline halted — compile and flash blocked.`,
          });
        } else {
          workspaces[workspaceId].buildStatus.firmwareGenerated = 'pending';
          sendSSE(workspaceId, {
            type: 'status',
            buildStatus: workspaces[workspaceId].buildStatus,
            logs: `> Generating firmware source code...`,
          });

          await new Promise((r) => setTimeout(r, 500));
          sourceCode = aiResult.sourceCode || codeAssembler.assemble(aiResult);

          const integrity = PipelineState.validateFirmwareIntegrity(sourceCode);
          if (!integrity.valid) {
            pipelineState.assembly = PipelineState.STATUS.FAILED;
            pipelineState.compilation = PipelineState.STATUS.BLOCKED;
            pipelineState.flashing = PipelineState.STATUS.BLOCKED;
            pipelineState.canCompile = false;
            pipelineState.canFlash = false;
            pipelineState.integrityIssues = integrity.issues;
            pipelineState.fatalReason =
              integrity.issues.find((i) => i.severity === 'fatal')?.message ||
              'Firmware integrity check failed';
            sourceCode = '';
            sendSSE(workspaceId, {
              type: 'status',
              logs: `> Firmware integrity validation failed. Compile blocked.`,
            });
          } else {
            sendSSE(workspaceId, {
              type: 'status',
              logs: `> Firmware generated and validated successfully.`,
            });
          }
        }

        workspaces[workspaceId].buildStatus = PipelineState.toBuildStatus(
          pipelineState,
          workspaces[workspaceId].buildStatus
        );

        const wiringPlan = aiResult.wiringPlan || null;
        const generationSuccess = canCompile && sourceCode.trim().length > 0;

        Object.assign(workspaces[workspaceId], {
          intentPlan,
          wiringPlan,
          sourceCode,
          fqbn: aiResult.fqbn,
          boardProfileId: aiResult.boardProfileId,
          pipelineState,
          status: generationSuccess ? 'generated' : 'conflicts',
          hasFatalConflicts: !generationSuccess,
        });

        const finalResponse = {
          success: generationSuccess,
          error: generationSuccess
            ? undefined
            : pipelineState.fatalReason || 'Pipeline validation failed',
          workspaceId,
          sourceCode,
          code: sourceCode,
          aiResult,
          intentPlan,
          wiring: wiringPlan,
          gpioAllocations: intentPlan.gpioAllocations || {},
          validationConflicts,
          reservedPins: intentPlan.reservedPins || [],
          policyMode: intentPlan.policyMode || 'prototype',
          boardProfile: intentPlan.boardProfile || aiResult.boardProfileId,
          boardDiagnostics: intentPlan.boardDiagnostics || null,
          unavailablePins: intentPlan.unavailablePins || [],
          fqbn: aiResult.fqbn,
          pipelineState,
          buildStatus: workspaces[workspaceId].buildStatus,
        };

        sendSSE(workspaceId, { type: 'done', payload: finalResponse });
      } catch (err) {
        console.error('[Pipeline Error]', err);
        const failedState = PipelineState.buildPipelineState({
          validationConflicts: [],
          sourceCode: '',
          actionGraphError: err.message,
        });
        failedState.validation = PipelineState.STATUS.FAILED;
        failedState.orchestration = PipelineState.STATUS.FAILED;
        failedState.assembly = PipelineState.STATUS.SKIPPED;
        failedState.compilation = PipelineState.STATUS.BLOCKED;
        failedState.flashing = PipelineState.STATUS.BLOCKED;
        failedState.canCompile = false;
        failedState.fatalReason = err.message;

        workspaces[workspaceId].buildStatus = PipelineState.toBuildStatus(
          failedState,
          workspaces[workspaceId].buildStatus
        );
        workspaces[workspaceId].pipelineState = failedState;
        workspaces[workspaceId].hasFatalConflicts = true;
        workspaces[workspaceId].sourceCode = '';
        workspaces[workspaceId].status = 'failed';

        sendSSE(workspaceId, {
          type: 'error',
          error: err.message,
          pipelineState: failedState,
          buildStatus: workspaces[workspaceId].buildStatus,
          logs: `> Pipeline failed: ${err.message}. Compile and flash blocked.`,
        });
      }
    });

  } catch (error) {
    console.error(error);
    return res.status(500).json({ success: false, error: 'Generation initialization failed', details: error.message });
  }
});

// SSE Stream Endpoint
app.get('/api/stream/:workspaceId', (req, res) => {
  const { workspaceId } = req.params;
  
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');

  // If the workspace doesn't exist, we send an error and close
  if (!workspaces[workspaceId]) {
    res.write(`data: ${JSON.stringify({ type: 'error', error: 'Workspace not found' })}\n\n`);
    res.end();
    return;
  }

  clients[workspaceId] = res;

  // Send initial connected state
  res.write(`data: ${JSON.stringify({ type: 'connected', logs: '> Connected to orchestration stream...' })}\n\n`);

  req.on('close', () => {
    delete clients[workspaceId];
  });
});

// 2. Compile Project
app.post('/api/compile', async (req, res) => {
  console.log(`[Compile API] Request URL: ${req.originalUrl}`);
  console.log(`[Compile API] Method: ${req.method}`);
  console.log(`[Compile API] Payload keys:`, Object.keys(req.body));
  
  try {
    const { workspaceId, modifiedCode } = req.body;
    console.log(`[Compile API] Received workspaceId: ${workspaceId}`);
    
    const workspace = workspaces[workspaceId];

    if (!workspace) {
      console.log(`[Compile API] Error: Workspace lookup failed for ${workspaceId}`);
      return res.status(404).json({
        stage: 'compile',
        errorType: 'WORKSPACE_NOT_FOUND',
        workspaceId: workspaceId || 'undefined',
        route: '/api/compile',
        httpStatus: 404,
        error: 'Workspace not found',
      });
    }

    const compileGate = PipelineState.assertCanCompile(workspace);
    if (!compileGate.allowed) {
      workspace.buildStatus = PipelineState.toBuildStatus(
        workspace.pipelineState || {
          validation: 'failed',
          orchestration: 'skipped',
          assembly: 'skipped',
          compilation: 'blocked',
          flashing: 'blocked',
        },
        workspace.buildStatus
      );
      workspace.buildStatus.compileStatus = 'blocked';
      sendSSE(workspaceId, {
        type: 'status',
        buildStatus: workspace.buildStatus,
        logs: `> Compile blocked: ${compileGate.error}`,
      });
      return res.status(compileGate.httpStatus).json({
        success: false,
        stage: 'compile',
        errorType: compileGate.errorType,
        error: compileGate.error,
        pipelineState: compileGate.pipelineState || workspace.pipelineState,
        integrityIssues: compileGate.integrityIssues,
      });
    }

    // Determine expected path for logging
    const expectedPath = path.join(__dirname, 'workspaces', workspaceId);
    console.log(`[Compile API] Resolved workspace path: ${expectedPath}`);

    // Update code if user modified it in IDE
    if (modifiedCode) {
      workspace.sourceCode = modifiedCode;
    }

    workspace.status = 'compiling';
    workspace.buildStatus.compileStatus = 'pending';
    sendSSE(workspaceId, { type: 'status', buildStatus: workspace.buildStatus, logs: '> Starting compilation...' });
    
    // Start compilation with a timeout wrapping if desired, but arduino compiler handles it usually
    const compileResult = await compiler.compile(workspaceId, workspace.sourceCode, {
      fqbn: workspace.fqbn,
    });
    
    workspace.status = compileResult.success ? 'compiled' : 'failed';
    workspace.buildStatus.compileStatus = compileResult.success ? 'success' : 'error';
    workspace.logs = compileResult.logs;
    workspace.binPath = compileResult.binPath;

    sendSSE(workspaceId, { type: 'status', buildStatus: workspace.buildStatus, logs: `> Compilation ${compileResult.success ? 'succeeded' : 'failed'}.` });

    res.json({
      success: compileResult.success,
      logs: compileResult.logs
    });

  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Compilation failed", details: error.message });
  }
});

// 3. Download / Get Firmware
app.get('/api/firmware/:workspaceId', async (req, res) => {
  const workspaceId = req.params.workspaceId;
  const workspace = workspaces[workspaceId];
  
  if (!workspace || !workspace.binPath) {
    return res.status(404).json({ error: "Firmware not found or not compiled yet" });
  }

  if (!fs.existsSync(workspace.binPath)) {
    return res.status(404).json({ error: "Bin file is missing on server" });
  }

  // Send the binary file
  res.download(workspace.binPath, 'firmware.bin');
});

// 4. Get Workspace Data
app.get('/api/workspace/:workspaceId', (req, res) => {
  const workspace = workspaces[req.params.workspaceId];
  if (!workspace) return res.status(404).json({ error: "Not found" });
  res.json(workspace);
});

// 5. List serial ports
app.get('/api/ports', async (_req, res) => {
  try {
    const ports = await listSerialPorts();
    res.json({ success: true, ports });
  } catch (error) {
    console.error('[Ports API]', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// 6. Flash firmware (async; progress via SSE)
app.post('/api/flash', async (req, res) => {
  const { workspaceId, port } = req.body;

  if (!workspaceId || !port) {
    return res.status(400).json({
      success: false,
      errorType: 'INVALID_REQUEST',
      error: 'workspaceId and port are required',
    });
  }

  const workspace = workspaces[workspaceId];
  if (!workspace) {
    return res.status(404).json({
      success: false,
      errorType: 'WORKSPACE_NOT_FOUND',
      error: 'Workspace not found',
    });
  }

  const flashGate = PipelineState.assertCanFlash(workspace);
  if (!flashGate.allowed) {
    return res.status(flashGate.httpStatus).json({
      success: false,
      errorType: flashGate.errorType,
      error: flashGate.error,
      pipelineState: flashGate.pipelineState || workspace.pipelineState,
    });
  }

  if (!workspace.binPath || workspace.buildStatus?.compileStatus !== 'success') {
    return res.status(400).json({
      success: false,
      errorType: 'INVALID_FIRMWARE',
      error: 'Firmware not compiled. Run compile before flashing.',
    });
  }

  if (activeFlashJobs.has(workspaceId)) {
    return res.status(409).json({
      success: false,
      errorType: 'FLASH_IN_PROGRESS',
      error: 'A flash operation is already in progress for this workspace.',
    });
  }

  activeFlashJobs.add(workspaceId);
  workspace.status = 'flashing';
  workspace.buildStatus.flashStatus = 'pending';
  workspace.flashPhase = 'connecting';
  workspace.flashPort = port;

  sendSSE(workspaceId, {
    type: 'flash',
    phase: 'connecting',
    buildStatus: workspace.buildStatus,
    logs: `> Starting flash to ${port}...`,
  });

  res.json({ success: true, accepted: true, workspaceId, port });

  setImmediate(async () => {
    try {
      await serialMonitor.stopSerialMonitor(workspaceId);

      await esp32Flasher.flash({
        workspaceId,
        port,
        binPath: workspace.binPath,
        onPhase: (phase, meta = {}) => {
          workspace.flashPhase = phase;
          sendSSE(workspaceId, {
            type: 'flash',
            phase,
            progress: meta.progress,
            buildStatus: workspace.buildStatus,
          });
        },
        onLog: (line) => {
          sendSSE(workspaceId, { type: 'flash', phase: workspace.flashPhase, logs: line });
        },
      });

      workspace.status = 'flashed';
      workspace.buildStatus.flashStatus = 'success';
      workspace.flashPhase = 'completed';

      sendSSE(workspaceId, {
        type: 'flash',
        phase: 'completed',
        buildStatus: workspace.buildStatus,
        logs: '> Flash completed. Starting serial monitor...',
      });

      await startSerialMonitorForWorkspace(workspaceId, port);
    } catch (err) {
      console.error('[Flash API]', err);
      workspace.status = 'compiled';
      workspace.buildStatus.flashStatus = 'error';
      workspace.flashPhase = 'failed';

      sendSSE(workspaceId, {
        type: 'flash',
        phase: 'failed',
        error: err.message,
        errorType: err.errorType || 'FLASH_FAILED',
        buildStatus: workspace.buildStatus,
        logs: `> Flash failed: ${err.message}`,
      });
    } finally {
      activeFlashJobs.delete(workspaceId);
    }
  });
});

async function startSerialMonitorForWorkspace(workspaceId, portPath) {
  const workspace = workspaces[workspaceId];
  if (!workspace) return;

  try {
    await serialMonitor.startSerialMonitor(workspaceId, portPath, {
      baudRate: 115200,
      onData: (text) => {
        sendSSE(workspaceId, { type: 'serial', data: text });
      },
      onError: (err) => {
        sendSSE(workspaceId, {
          type: 'serial',
          event: 'error',
          error: err.message,
          errorType: err.errorType || 'SERIAL_MONITOR_ERROR',
        });
      },
      onDisconnect: () => {
        workspace.serialMonitorConnected = false;
        sendSSE(workspaceId, {
          type: 'serial',
          event: 'disconnected',
          logs: '> Serial monitor disconnected.',
        });
      },
    });

    workspace.serialMonitorConnected = true;
    workspace.serialMonitorPort = portPath;
    sendSSE(workspaceId, {
      type: 'serial',
      event: 'connected',
      port: portPath,
      logs: `> Serial monitor connected on ${portPath} @ 115200`,
    });
  } catch (err) {
    sendSSE(workspaceId, {
      type: 'serial',
      event: 'error',
      error: err.message,
      errorType: err.errorType || 'SERIAL_MONITOR_ERROR',
      logs: `> Could not open serial monitor: ${err.message}`,
    });
  }
}

// 7. Serial monitor control
app.post('/api/serial-monitor/start', async (req, res) => {
  const { workspaceId, port, baudRate } = req.body;
  const workspace = workspaces[workspaceId];

  if (!workspace) {
    return res.status(404).json({ success: false, error: 'Workspace not found' });
  }

  const portPath = port || workspace.flashPort || workspace.serialMonitorPort;
  if (!portPath) {
    return res.status(400).json({
      success: false,
      errorType: 'MISSING_PORT',
      error: 'No serial port specified',
    });
  }

  try {
    await startSerialMonitorForWorkspace(workspaceId, portPath);
    res.json({ success: true, port: portPath, baudRate: baudRate || 115200 });
  } catch (err) {
    res.status(500).json({
      success: false,
      error: err.message,
      errorType: err.errorType || 'SERIAL_MONITOR_ERROR',
    });
  }
});

app.post('/api/serial-monitor/stop', async (req, res) => {
  const { workspaceId } = req.body;
  const workspace = workspaces[workspaceId];

  if (!workspace) {
    return res.status(404).json({ success: false, error: 'Workspace not found' });
  }

  await serialMonitor.stopSerialMonitor(workspaceId);
  workspace.serialMonitorConnected = false;

  sendSSE(workspaceId, {
    type: 'serial',
    event: 'stopped',
    logs: '> Serial monitor stopped.',
  });

  res.json({ success: true });
});

app.get('/api/serial-monitor/status/:workspaceId', (req, res) => {
  const workspace = workspaces[req.params.workspaceId];
  if (!workspace) {
    return res.status(404).json({ success: false, error: 'Workspace not found' });
  }

  res.json({
    success: true,
    connected: serialMonitor.isMonitorActive(req.params.workspaceId),
    port: serialMonitor.getMonitorPort(req.params.workspaceId) || workspace.serialMonitorPort || null,
  });
});

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
