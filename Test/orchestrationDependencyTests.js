/**
 * Orchestration dependency + symbol canonicalization tests
 */

const path = require('path');
const aiPipeline = require('../backend/ai/pipeline');
const codeAssembler = require('../backend/engine/assembler');
const fs = require('fs');

const componentsDb = JSON.parse(
  fs.readFileSync(path.join(__dirname, '../backend/db/components.json'), 'utf8')
);

/** Wrong-case pin symbols (canonical: ALL_CAPS component id + _PIN). */
const MALFORMED_PIN_PATTERN = /\b(Buzzer|Led)_PIN\b/;

const PROMPTS = [
  {
    name: 'smoke detector',
    prompt: 'create smoke detector',
    requiredVars: ['gasValue', 'MQ2_PIN'],
    requiredModules: ['MQ2'],
  },
  {
    name: 'gas and motion buzzer',
    prompt: 'if gas detected and motion detected activate buzzer',
    requiredVars: ['gasValue', 'BUZZER_PIN', 'motionState'],
    requiredModules: ['MQ2', 'PIR', 'Buzzer'],
    requiresCompound: true,
  },
  {
    name: 'motion relay',
    prompt: 'motion triggered relay',
    requiredVars: ['motionState', 'RELAY_PIN'],
    requiredModules: ['PIR', 'Relay'],
  },
  {
    name: 'blink led',
    prompt: 'blink led every 500ms',
    requiredVars: ['LED_PIN'],
    requiredModules: ['LED'],
    forbiddenVars: ['gasValue', 'motionState'],
  },
  {
    name: 'explicit LED GPIO',
    prompt: 'Create a project with an LED on GPIO 4',
    requiredVars: ['LED_PIN = 4;'],
    requiredModules: ['LED'],
    expectedLedPin: 4,
  },
];

function assertCanonicalPins(source) {
  const malformed = source.match(MALFORMED_PIN_PATTERN);
  return malformed ? malformed[0] : null;
}

async function runTests() {
  let passed = 0;
  let failed = 0;

  console.log('\n=== Orchestration Dependency + Symbol Tests ===\n');

  for (const test of PROMPTS) {
    try {
      const result = await aiPipeline.processPrompt(test.prompt, {
        boardProfileId: 'esp32-s3-devkit',
      });
      const source = result.sourceCode || codeAssembler.assemble(result) || '';
      if (!result.pipelineState?.canCompile) {
        console.log(`FAIL: ${test.name} - pipeline blocked: ${result.pipelineState?.fatalReason}`);
        failed++;
        continue;
      }
      const validation = result.intentPlan?.orchestrationValidation;
      const symbolDiag = result.intentPlan?.symbolDiagnostics;

      const missingVars = test.requiredVars.filter((v) => !source.includes(v));
      const missingMods = test.requiredModules.filter(
        (m) =>
          !(result.intentPlan?.composedModules || []).includes(m) &&
          !result.inputs.includes(m) &&
          !result.outputs.includes(m)
      );

      const malformedPin = assertCanonicalPins(source);
      const usesCanonicalBuzzer =
        !test.requiredVars.includes('BUZZER_PIN') || source.includes('digitalWrite(BUZZER_PIN');
      const symbolValid = symbolDiag?.referenceValidation?.valid !== false;
      const validationOk = !validation || validation.valid;
      const hasCompound =
        !test.requiresCompound || source.includes('ALERT_CONDITION') || source.includes('gasAlarm');
      const ledPinMatches = test.expectedLedPin === undefined || (
        result.intentPlan?.gpioAllocations?.LED?.pin === test.expectedLedPin &&
        result.wiringPlan?.some(row => Number(row.esp32Pin) === test.expectedLedPin)
      );

      const ok =
        missingVars.length === 0 &&
        missingMods.length === 0 &&
        !malformedPin &&
        usesCanonicalBuzzer &&
        symbolValid &&
        validationOk &&
        hasCompound &&
        ledPinMatches;

      if (ok) {
        console.log(`PASS: ${test.name}`);
        passed++;
      } else {
        console.log(`FAIL: ${test.name}`);
        if (missingVars.length) console.log('  missing vars:', missingVars);
        if (missingMods.length) console.log('  missing modules:', missingMods);
        if (malformedPin) console.log('  malformed pin symbol:', malformedPin);
        if (!usesCanonicalBuzzer) console.log('  missing digitalWrite(BUZZER_PIN');
        if (!symbolValid) console.log('  symbol issues:', symbolDiag?.referenceValidation);
        if (!validationOk) console.log('  validation issues:', validation?.issues);
        if (!hasCompound) console.log('  missing compound condition');
        if (!ledPinMatches) console.log('  LED allocation and wiring do not match the requested pin');
        failed++;
      }
    } catch (err) {
      console.log(`FAIL: ${test.name} - ${err.message}`);
      failed++;
    }
  }

  console.log(`\nResults: ${passed} passed, ${failed} failed\n`);
  process.exit(failed > 0 ? 1 : 0);
}

runTests();
