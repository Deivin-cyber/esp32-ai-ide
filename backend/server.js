const express = require('express');
const cors = require('cors');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs-extra');

const aiPipeline = require('./ai/pipeline');
const codeAssembler = require('./engine/assembler');
const compiler = require('./compiler/arduino');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// In-memory store for sessions/workspaces
const workspaces = {};

// 1. Generate Project from Prompt
app.post('/api/generate-project', async (req, res) => {
  try {
    const { prompt } = req.body;
    if (!prompt) return res.status(400).json({ error: "Prompt is required" });

    // Step 1: AI Pipeline understands prompt
    const aiResult = await aiPipeline.processPrompt(prompt);
    
    // Step 2: Code Assembly
    const sourceCode = codeAssembler.assemble(aiResult);

    // Create a new workspace ID
    const workspaceId = `esp32_project_${uuidv4().replace(/-/g, '').substring(0, 8)}`;
    
    workspaces[workspaceId] = {
      id: workspaceId,
      aiResult,
      sourceCode,
      status: 'generated',
      logs: ''
    };

    res.json({
      success: true,
      workspaceId,
      sourceCode,
      aiResult
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "Generation failed", details: error.message });
  }
});

// 2. Compile Project
app.post('/api/compile', async (req, res) => {
  try {
    const { workspaceId, modifiedCode } = req.body;
    const workspace = workspaces[workspaceId];
    
    if (!workspace) return res.status(404).json({ error: "Workspace not found" });

    // Update code if user modified it in IDE
    if (modifiedCode) {
      workspace.sourceCode = modifiedCode;
    }

    workspace.status = 'compiling';
    
    // Start compilation
    const compileResult = await compiler.compile(workspaceId, workspace.sourceCode);
    
    workspace.status = compileResult.success ? 'compiled' : 'failed';
    workspace.logs = compileResult.logs;
    workspace.binPath = compileResult.binPath;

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

app.listen(PORT, () => {
  console.log(`Backend server running on http://localhost:${PORT}`);
});
