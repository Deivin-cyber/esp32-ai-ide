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

const componentCatalog = require('./db/components.json').components;
const { planProject } = require('./ai/projectPlanner');
const { appendFile } = require('node:fs/promises');

const componentAliases = {
  MQ2: ['mq2', 'gas', 'smoke', 'smoke detector', 'gas sensor'],
  DHT11: ['dht11', 'temperature', 'temp', 'humidity'],
  PIR: ['pir', 'motion', 'movement', 'motion sensor'],
  Buzzer: ['buzzer', 'alarm', 'beep', 'sound'],
  LED: ['led', 'light', 'lamp'],
  Relay: ['relay', 'switch'],
};

const getComponentName = (id) => componentCatalog.find((component) => component.id === id)?.name || id;

const moduleNames = (moduleIds = []) =>
  moduleIds.map((id) => getComponentName(id)).filter(Boolean).join(', ') || 'LED';

const detectMentionedComponents = (text) => {
  const lower = String(text || '').toLowerCase();
  return componentCatalog
    .filter((component) => {
      const aliases = componentAliases[component.id] || [
        component.id.toLowerCase(),
        component.name.toLowerCase(),
      ];
      return aliases.some((alias) => lower.includes(alias));
    })
    .map((component) => component.id);
};

const diffLists = (before = [], after = []) => ({
  added: after.filter((item) => !before.includes(item)),
  removed: before.filter((item) => !after.includes(item)),
  unchanged: after.filter((item) => before.includes(item)),
});

const createAssistantSummary = ({ success, modulesDiff, featureDiff, instruction }) => {
  const changes = [];
  if (modulesDiff.added.length) changes.push(`added ${moduleNames(modulesDiff.added)}`);
  if (modulesDiff.removed.length) changes.push(`removed ${moduleNames(modulesDiff.removed)}`);
  if (featureDiff.added.length) changes.push(`enabled ${featureDiff.added.join(', ')}`);
  if (featureDiff.removed.length) changes.push(`removed ${featureDiff.removed.join(', ')}`);

  if (!success) {
    return {
      message: 'I found orchestration issues while applying that update. Review the validation panel before compiling.',
      reasoningSummary: `The update "${instruction}" was parsed and checked against GPIO, board, and pipeline rules.`,
      suggestions: ['Adjust GPIO assignments', 'Choose another board profile', 'Ask me to simplify the project'],
    };
  }

  const changeText = changes.length ? changes.join('; ') : 'kept the orchestration plan stable';
  return {
    message: `Updated the workspace: ${changeText}.`,
    reasoningSummary: 'I preserved the current workspace, recalculated modules, GPIO allocations, wiring, and pipeline state, then compared the revision against the previous plan.',
    suggestions: ['Add Telegram alerts', 'Show the wiring plan', 'Compile the current firmware'],
  };
};

const buildIncrementalPrompt = (workspace, instruction) => {
  const lower = String(instruction || '').toLowerCase();
  const previousModules =
    workspace.intentPlan?.resolvedModules ||
    workspace.aiResult?.resolvedModules ||
    [];
  const modules = new Set(previousModules);
  const mentioned = detectMentionedComponents(instruction);
  const isRemoval = /\b(remove|without|delete|disable|drop)\b/.test(lower);
  const isExplicitRegeneration = /\b(regenerate|start over|from scratch|new project)\b/.test(lower);
  const features = new Set(workspace.intentPlan?.features || []);

  if (isExplicitRegeneration) {
    return {
      prompt: instruction,
      previousModules,
      previousFeatures: [...features],
      updateMode: 'full-regeneration-requested',
    };
  }

  mentioned.forEach((componentId) => {
    if (isRemoval) {
      modules.delete(componentId);
    } else {
      modules.add(componentId);
    }
  });

  if (/\b(telegram|wifi|wi-fi|wireless|alert|notification)\b/.test(lower)) {
    features.add(lower.includes('telegram') ? 'Telegram alerts' : 'WiFi');
  }

  const retainedModules = [...modules];
  const featureText = [...features].length ? ` Include ${[...features].join(', ')}.` : '';
  const prompt = [
    `Build an ESP32-S3 project with ${moduleNames(retainedModules)}.`,
    featureText,
    `Keep the existing workspace intent and apply this incremental update: ${instruction}`,
  ].join(' ');

  return {
    prompt,
    previousModules,
    previousFeatures: workspace.intentPlan?.features || [],
    updateMode: 'incremental',
  };
};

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
app.get('/api/components', (_req, res) => {
  res.json(componentCatalog.map(({ id, name, type }) => ({ id, name, type })));
});

app.post('/api/component-requests', async (req, res) => {
  const { name, reason } = req.body || {};
  if (typeof name !== 'string' || !name.trim() || name.length > 120 ||
      typeof reason !== 'string' || !reason.trim() || reason.length > 1000) {
    return res.status(400).json({ error: 'Enter a part name (up to 120 characters) and a reason (up to 1000 characters).' });
  }
  try {
    const directory = path.join(__dirname, 'workspaces');
    await fs.ensureDir(directory);
    await appendFile(path.join(directory, 'component-requests.jsonl'), JSON.stringify({ name: name.trim(), reason: reason.trim(), createdAt: new Date().toISOString() }) + '\n');
    res.status(201).json({ success: true });
  } catch (error) {
    console.error('[Component request]', error);
    res.status(500).json({ error: 'Could not save the component request.' });
  }
});

app.post('/api/generate-project', async (req, res) => {
  try {
    const { prompt, boardProfileId, componentIds, recipeId } = req.body;
    if (typeof prompt !== 'string' || !prompt.trim()) return res.status(400).json({ error: 'Prompt is required' });
    const projectPlan = planProject({ prompt, boardProfileId, componentIds, recipeId });
    if (projectPlan.error) return res.status(422).json(projectPlan);

    const workspaceId = `esp32_project_${uuidv4().replace(/-/g, '').substring(0, 8)}`;
    
    workspaces[workspaceId] = {
      id: workspaceId,
      status: 'pending',
      revision: 1,
      promptHistory: [
        {
          role: 'user',
          content: prompt,
          mode: 'initial',
          createdAt: new Date().toISOString(),
        },
      ],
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
          aiPipeline.processPrompt(prompt, { boardProfileId, projectPlan }),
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

        const initialAssistant = createAssistantSummary({
          success: generationSuccess,
          modulesDiff: { added: intentPlan.resolvedModules || [], removed: [], unchanged: [] },
          featureDiff: { added: intentPlan.features || [], removed: [], unchanged: [] },
          instruction: prompt,
        });
        workspaces[workspaceId].promptHistory.push({
          role: 'assistant',
          content: generationSuccess
            ? `Generated ${moduleNames(intentPlan.resolvedModules || [])} firmware for this workspace.`
            : initialAssistant.message,
          reasoningSummary: initialAssistant.reasoningSummary,
          suggestions: ['Add Telegram alerts', 'Show wiring details', 'Compile the firmware'],
          createdAt: new Date().toISOString(),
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
          promptHistory: workspaces[workspaceId].promptHistory,
          assistant: workspaces[workspaceId].promptHistory[workspaces[workspaceId].promptHistory.length - 1],
          revision: workspaces[workspaceId].revision,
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

// 1b. Incrementally update an existing workspace from a conversational instruction
app.post('/api/workspace/:workspaceId/update', async (req, res) => {
  const { workspaceId } = req.params;
  const { prompt, boardProfileId, componentIds, recipeId } = req.body;
  const workspace = workspaces[workspaceId];

  if (!workspace) {
    return res.status(404).json({ success: false, error: 'Workspace not found' });
  }
  if (typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ success: false, error: 'Prompt is required' });
  }

  const previousPlan = workspace.intentPlan?.projectPlan || (workspace.intentPlan?.resolvedModules?.length
    ? { recipeId: null, componentIds: workspace.intentPlan.resolvedModules, behavior: { kind: 'manual' } }
    : null);
  const boardId = boardProfileId || workspace.boardProfileId;
  const projectPlan = planProject({ prompt, boardProfileId: boardId, componentIds, recipeId, previousPlan });
  if (projectPlan.error) return res.status(422).json(projectPlan);
  const previousPins = boardId === workspace.boardProfileId
    ? {
        ...Object.fromEntries(Object.entries(workspace.intentPlan?.gpioAllocations || {}).map(([id, allocation]) => [id, allocation.pin])),
        ...Object.fromEntries((workspace.wiringPlan || [])
          .filter(row => row.componentId && row.requestedPin != null)
          .map(row => [row.componentId, row.requestedPin])),
      }
    : {};
  const updateContext = buildIncrementalPrompt(workspace, prompt);
  workspace.status = 'updating';
  workspace.buildStatus = {
    ...defaultBuildStatus(),
    intentParsed: 'pending',
  };
  workspace.revision = (workspace.revision || 1) + 1;
  workspace.promptHistory = [
    ...(workspace.promptHistory || []),
    {
      role: 'user',
      content: prompt,
      mode: updateContext.updateMode,
      createdAt: new Date().toISOString(),
    },
  ];

  res.status(202).json({
    success: true,
    workspaceId,
    revision: workspace.revision,
    updateMode: updateContext.updateMode,
  });

  setImmediate(async () => {
    try {
      const timeoutPromise = new Promise((_, reject) =>
        setTimeout(() => reject(new Error('Pipeline timeout')), 30000)
      );

      sendSSE(workspaceId, {
        type: 'status',
        buildStatus: workspace.buildStatus,
        logs: `> Applying workspace update: "${prompt}"`,
      });

      const aiResult = await Promise.race([
        aiPipeline.processPrompt(prompt, {
          boardProfileId: boardId,
          projectPlan,
          previousPins,
        }),
        timeoutPromise,
      ]);

      if (!aiResult) throw new Error('AI pipeline returned no result');

      workspace.buildStatus.intentParsed = 'success';
      workspace.buildStatus.depsResolved = 'pending';
      workspace.aiResult = aiResult;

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
      const canCompile = pipelineState.canCompile;

      sendSSE(workspaceId, {
        type: 'status',
        buildStatus: workspace.buildStatus,
        logs: '> Revalidating dependencies, GPIO allocations, and orchestration state...',
      });

      await new Promise((r) => setTimeout(r, 350));
      workspace.buildStatus.depsResolved = 'success';

      let sourceCode = '';
      if (!canCompile) {
        sendSSE(workspaceId, {
          type: 'status',
          buildStatus: workspace.buildStatus,
          logs: `> ${pipelineState.fatalReason || 'Fatal orchestration failure'}. Compile and flash remain blocked.`,
        });
      } else {
        workspace.buildStatus.firmwareGenerated = 'pending';
        sendSSE(workspaceId, {
          type: 'status',
          buildStatus: workspace.buildStatus,
          logs: '> Updating firmware source for this workspace revision...',
        });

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
            integrity.issues.find((issue) => issue.severity === 'fatal')?.message ||
            'Firmware integrity check failed';
          sourceCode = '';
          sendSSE(workspaceId, {
            type: 'status',
            logs: '> Firmware integrity validation failed. Compile blocked.',
          });
        } else {
          sendSSE(workspaceId, {
            type: 'status',
            logs: '> Workspace revision validated successfully.',
          });
        }
      }

      workspace.buildStatus = PipelineState.toBuildStatus(pipelineState, workspace.buildStatus);

      const wiringPlan = aiResult.wiringPlan || null;
      const generationSuccess = pipelineState.canCompile && sourceCode.trim().length > 0;
      const modulesDiff = diffLists(updateContext.previousModules, intentPlan.resolvedModules || []);
      const featureDiff = diffLists(updateContext.previousFeatures, intentPlan.features || []);
      const assistant = createAssistantSummary({
        success: generationSuccess,
        modulesDiff,
        featureDiff,
        instruction: prompt,
      });
      const orchestrationDiff = {
        modules: modulesDiff,
        features: featureDiff,
        updateMode: updateContext.updateMode,
        revision: workspace.revision,
      };

      workspace.promptHistory.push({
        role: 'assistant',
        content: assistant.message,
        reasoningSummary: assistant.reasoningSummary,
        suggestions: assistant.suggestions,
        orchestrationDiff,
        createdAt: new Date().toISOString(),
      });

      Object.assign(workspace, {
        intentPlan,
        wiringPlan,
        sourceCode,
        fqbn: aiResult.fqbn,
        boardProfileId: aiResult.boardProfileId,
        pipelineState,
        status: generationSuccess ? 'generated' : 'conflicts',
        hasFatalConflicts: !generationSuccess,
        orchestrationDiff,
      });

      sendSSE(workspaceId, {
        type: 'done',
        payload: {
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
          buildStatus: workspace.buildStatus,
          promptHistory: workspace.promptHistory,
          orchestrationDiff,
          assistant,
          revision: workspace.revision,
          updateMode: updateContext.updateMode,
        },
      });
    } catch (err) {
      console.error('[Workspace Update Error]', err);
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

      workspace.buildStatus = PipelineState.toBuildStatus(failedState, workspace.buildStatus);
      workspace.pipelineState = failedState;
      workspace.hasFatalConflicts = true;
      workspace.status = 'failed';

      sendSSE(workspaceId, {
        type: 'error',
        error: err.message,
        pipelineState: failedState,
        buildStatus: workspace.buildStatus,
        logs: `> Workspace update failed: ${err.message}. Compile and flash blocked.`,
      });
    }
  });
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

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`Backend server running on http://localhost:${PORT}`);
  });
}

module.exports = app;
