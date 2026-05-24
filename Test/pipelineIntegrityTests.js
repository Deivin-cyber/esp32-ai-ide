/**
 * Pipeline integrity tests — stage gating and firmware validation.
 */

const PipelineState = require('../backend/engine/pipelineState');
const aiPipeline = require('../backend/ai/pipeline');

async function run() {
  let passed = 0;
  let failed = 0;

  console.log('\n=== Pipeline Integrity Tests ===\n');

  const empty = PipelineState.validateFirmwareIntegrity('');
  if (!empty.valid && empty.issues.some((i) => i.errorType === 'EMPTY_FIRMWARE')) {
    console.log('PASS: rejects empty firmware');
    passed++;
  } else {
    console.log('FAIL: empty firmware');
    failed++;
  }

  const noSetup = PipelineState.validateFirmwareIntegrity('void loop() {}');
  if (!noSetup.valid) {
    console.log('PASS: rejects missing setup()');
    passed++;
  } else {
    console.log('FAIL: missing setup');
    failed++;
  }

  const valid = PipelineState.validateFirmwareIntegrity(`
#include <Arduino.h>
int x = 0;
void setup() { pinMode(2, OUTPUT); }
void loop() { digitalWrite(2, HIGH); }
`);
  if (valid.valid) {
    console.log('PASS: accepts valid sketch');
    passed++;
  } else {
    console.log('FAIL: valid sketch', valid.issues);
    failed++;
  }

  const blocked = PipelineState.buildPipelineState({
    validationConflicts: [{ severity: 'fatal', message: 'GPIO12 reserved' }],
    sourceCode: '',
    orchestrationSkipped: true,
  });
  if (
    blocked.validation === 'failed' &&
    blocked.assembly === 'skipped' &&
    blocked.compilation === 'blocked' &&
    !blocked.canCompile
  ) {
    console.log('PASS: fatal validation blocks downstream');
    passed++;
  } else {
    console.log('FAIL: pipeline block state', blocked);
    failed++;
  }

  const gate = PipelineState.assertCanCompile({
    hasFatalConflicts: true,
    sourceCode: '',
    pipelineState: blocked,
    intentPlan: { validationConflicts: [{ severity: 'fatal' }] },
  });
  if (!gate.allowed && gate.errorType === 'PIPELINE_BLOCKED') {
    console.log('PASS: assertCanCompile blocks fatal workspace');
    passed++;
  } else {
    console.log('FAIL: compile gate', gate);
    failed++;
  }

  const result = await aiPipeline.processPrompt('create smoke detector', {
    boardProfileId: 'esp32-s3-devkit',
  });
  if (result.pipelineState?.canCompile && result.sourceCode?.includes('void setup()')) {
    console.log('PASS: happy path pipeline allows compile');
    passed++;
  } else {
    console.log('FAIL: happy path', result.pipelineState);
    failed++;
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
  process.exit(failed > 0 ? 1 : 0);
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
