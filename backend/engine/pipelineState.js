/**
 * PipelineState — deterministic stage gating for the firmware build pipeline.
 *
 * Stages: validation → orchestration → assembly → compilation → flashing
 * Terminal failure at any stage blocks all downstream stages.
 */

const STAGE = {
  VALIDATION: 'validation',
  ORCHESTRATION: 'orchestration',
  ASSEMBLY: 'assembly',
  COMPILATION: 'compilation',
  FLASHING: 'flashing',
};

const STATUS = {
  IDLE: 'idle',
  PENDING: 'pending',
  SUCCESS: 'success',
  FAILED: 'failed',
  SKIPPED: 'skipped',
  BLOCKED: 'blocked',
};

function getFatalConflicts(validationConflicts = []) {
  return (validationConflicts || []).filter((c) => c.severity === 'fatal');
}

function hasFatalConflicts(validationConflicts = []) {
  return getFatalConflicts(validationConflicts).length > 0;
}

/**
 * Validate assembled firmware before compile.
 */
function validateFirmwareIntegrity(sourceCode) {
  const issues = [];
  const code = typeof sourceCode === 'string' ? sourceCode : '';

  if (!code.trim()) {
    issues.push({
      severity: 'fatal',
      errorType: 'EMPTY_FIRMWARE',
      message: 'Firmware source is empty',
    });
    return { valid: false, issues };
  }

  if (!/void\s+setup\s*\(\s*\)/.test(code)) {
    issues.push({
      severity: 'fatal',
      errorType: 'MISSING_SETUP',
      message: 'Generated firmware is missing void setup()',
    });
  }

  if (!/void\s+loop\s*\(\s*\)/.test(code)) {
    issues.push({
      severity: 'fatal',
      errorType: 'MISSING_LOOP',
      message: 'Generated firmware is missing void loop()',
    });
  }

  if (code.trim().length < 80) {
    issues.push({
      severity: 'fatal',
      errorType: 'FIRMWARE_TOO_SHORT',
      message: 'Generated firmware is too short to be valid',
    });
  }

  if (!/#include\s+[<"]/.test(code)) {
    issues.push({
      severity: 'warning',
      errorType: 'MISSING_INCLUDES',
      message: 'No #include directives found in firmware',
    });
  }

  const hasGlobals =
    /(?:^|\n)\s*(?:const\s+)?(?:int|float|bool|unsigned|char|#define)\s+\w+/m.test(code) ||
    /(?:^|\n)\s*\/\/\s*---.*Globals/m.test(code);
  if (!hasGlobals) {
    issues.push({
      severity: 'warning',
      errorType: 'MISSING_GLOBALS',
      message: 'No global variable declarations detected',
    });
  }

  const fatal = issues.filter((i) => i.severity === 'fatal');
  return { valid: fatal.length === 0, issues };
}

function primaryFailureReason(fatalConflicts, integrityIssues, actionGraphError) {
  if (fatalConflicts.length > 0) {
    return fatalConflicts[0].message || 'Fatal validation conflict';
  }
  const fatalIntegrity = (integrityIssues || []).filter((i) => i.severity === 'fatal');
  if (fatalIntegrity.length > 0) {
    return fatalIntegrity[0].message;
  }
  if (actionGraphError) {
    return `Orchestration error: ${actionGraphError}`;
  }
  return null;
}

/**
 * Build explicit pipeline state from pipeline result.
 */
function buildPipelineState({
  validationConflicts = [],
  orchestrationValidation = null,
  sourceCode = '',
  actionGraphError = null,
  orchestrationSkipped = false,
} = {}) {
  const fatalConflicts = getFatalConflicts(validationConflicts);
  const orchestrationFatal =
    orchestrationValidation && orchestrationValidation.valid === false
      ? (orchestrationValidation.issues || []).filter((i) => i.severity === 'fatal')
      : [];

  const allFatals = [...fatalConflicts, ...orchestrationFatal];
  const validationFailed = allFatals.length > 0;

  let orchestration = STATUS.SUCCESS;
  if (orchestrationSkipped || validationFailed) {
    orchestration = validationFailed ? STATUS.SKIPPED : STATUS.FAILED;
  } else if (actionGraphError) {
    orchestration = STATUS.FAILED;
  }

  let assembly = STATUS.IDLE;
  let integrity = { valid: true, issues: [] };

  if (validationFailed || orchestration === STATUS.FAILED) {
    assembly = STATUS.SKIPPED;
  } else if (orchestrationSkipped) {
    assembly = STATUS.SKIPPED;
  } else {
    integrity = validateFirmwareIntegrity(sourceCode);
    if (!integrity.valid) {
      assembly = STATUS.FAILED;
    } else if (sourceCode && sourceCode.trim()) {
      assembly = STATUS.SUCCESS;
    } else {
      assembly = STATUS.FAILED;
      integrity.issues.push({
        severity: 'fatal',
        errorType: 'EMPTY_FIRMWARE',
        message: 'Assembly produced no firmware source',
      });
      integrity.valid = false;
    }
  }

  const upstreamFailed =
    validationFailed ||
    orchestration === STATUS.FAILED ||
    assembly === STATUS.FAILED ||
    assembly === STATUS.SKIPPED;

  const compilation =
    upstreamFailed ? STATUS.BLOCKED : STATUS.IDLE;
  const flashing =
    upstreamFailed ? STATUS.BLOCKED : STATUS.IDLE;

  const fatalReason = primaryFailureReason(
    allFatals,
    integrity.issues,
    actionGraphError
  );

  return {
    validation: validationFailed ? STATUS.FAILED : STATUS.SUCCESS,
    orchestration,
    assembly,
    compilation,
    flashing,
    canCompile: compilation !== STATUS.BLOCKED && assembly === STATUS.SUCCESS,
    canFlash: flashing !== STATUS.BLOCKED,
    fatalReason,
    fatalConflicts: allFatals,
    integrityIssues: integrity.issues,
    integrityValid: integrity.valid,
  };
}

function canCompile(workspaceOrState) {
  const ps = workspaceOrState?.pipelineState || workspaceOrState;
  if (!ps) return false;
  return ps.canCompile === true;
}

function canFlash(workspaceOrState) {
  const ps = workspaceOrState?.pipelineState || workspaceOrState;
  if (!ps) return false;
  return ps.canFlash === true && ps.compilation === STATUS.SUCCESS;
}

function assertCanCompile(workspace) {
  if (!workspace) {
    return {
      allowed: false,
      httpStatus: 404,
      errorType: 'WORKSPACE_NOT_FOUND',
      error: 'Workspace not found',
      stage: STAGE.COMPILATION,
    };
  }

  if (workspace.hasFatalConflicts || hasFatalConflicts(workspace.intentPlan?.validationConflicts)) {
    return {
      allowed: false,
      httpStatus: 422,
      errorType: 'PIPELINE_BLOCKED',
      error: workspace.pipelineState?.fatalReason || 'Generation failed: fatal validation errors',
      stage: STAGE.COMPILATION,
      pipelineState: workspace.pipelineState,
    };
  }

  if (!canCompile(workspace)) {
    const integrity = validateFirmwareIntegrity(workspace.sourceCode);
    return {
      allowed: false,
      httpStatus: 422,
      errorType: 'PIPELINE_BLOCKED',
      error:
        workspace.pipelineState?.fatalReason ||
        integrity.issues.find((i) => i.severity === 'fatal')?.message ||
        'Compilation blocked: firmware generation did not complete successfully',
      stage: STAGE.COMPILATION,
      pipelineState: workspace.pipelineState,
      integrityIssues: integrity.issues,
    };
  }

  const integrity = validateFirmwareIntegrity(workspace.sourceCode);
  if (!integrity.valid) {
    return {
      allowed: false,
      httpStatus: 422,
      errorType: 'INVALID_FIRMWARE',
      error: integrity.issues.find((i) => i.severity === 'fatal')?.message || 'Invalid firmware source',
      stage: STAGE.COMPILATION,
      integrityIssues: integrity.issues,
    };
  }

  return { allowed: true };
}

function assertCanFlash(workspace) {
  if (!workspace) {
    return {
      allowed: false,
      httpStatus: 404,
      errorType: 'WORKSPACE_NOT_FOUND',
      error: 'Workspace not found',
      stage: STAGE.FLASHING,
    };
  }

  const compileBlock = assertCanCompile(workspace);
  if (!compileBlock.allowed) {
    return {
      ...compileBlock,
      stage: STAGE.FLASHING,
      error: 'Flash blocked: firmware must compile successfully first',
    };
  }

  if (workspace.buildStatus?.compileStatus !== 'success' || !workspace.binPath) {
    return {
      allowed: false,
      httpStatus: 422,
      errorType: 'PIPELINE_BLOCKED',
      error: 'Flash blocked: compile firmware before flashing',
      stage: STAGE.FLASHING,
      pipelineState: workspace.pipelineState,
    };
  }

  if (!canFlash(workspace) && workspace.pipelineState?.flashing === STATUS.BLOCKED) {
    return {
      allowed: false,
      httpStatus: 422,
      errorType: 'PIPELINE_BLOCKED',
      error: workspace.pipelineState?.fatalReason || 'Flash blocked by pipeline state',
      stage: STAGE.FLASHING,
      pipelineState: workspace.pipelineState,
    };
  }

  return { allowed: true };
}

/** Map pipelineState into buildStatus fields for SSE / frontend. */
function toBuildStatus(pipelineState, existing = {}) {
  return {
    ...existing,
    intentParsed: existing.intentParsed || 'success',
    depsResolved: existing.depsResolved || 'success',
    validationStatus: pipelineState.validation,
    orchestrationStatus: pipelineState.orchestration,
    firmwareGenerated:
      pipelineState.assembly === STATUS.SUCCESS
        ? 'success'
        : pipelineState.assembly === STATUS.SKIPPED
          ? 'skipped'
          : pipelineState.assembly === STATUS.FAILED
            ? 'error'
            : 'idle',
    compileStatus:
      pipelineState.compilation === STATUS.BLOCKED
        ? 'blocked'
        : existing.compileStatus || 'idle',
    flashStatus:
      pipelineState.flashing === STATUS.BLOCKED
        ? 'blocked'
        : existing.flashStatus || 'idle',
    pipelineState,
  };
}

module.exports = {
  STAGE,
  STATUS,
  getFatalConflicts,
  hasFatalConflicts,
  validateFirmwareIntegrity,
  buildPipelineState,
  canCompile,
  canFlash,
  assertCanCompile,
  assertCanFlash,
  toBuildStatus,
};
