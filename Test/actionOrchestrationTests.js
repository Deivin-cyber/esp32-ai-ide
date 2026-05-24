/**
 * Action Orchestration Engine - Comprehensive Test Suite
 * 
 * Tests cover:
 * - ActionGraph construction and validation
 * - Action and condition node creation
 * - Timing orchestration (non-blocking delays)
 * - State management
 * - Code generation
 * - Safety validation
 * - Integration scenarios
 */

const { ActionNode, ActionGraph } = require('../backend/engine/actionGraph');
const { TimingOrchestrator, StateManager } = require('../backend/engine/timingOrchestrator');
const ActionCodeGenerator = require('../backend/engine/actionCodeGenerator');
const ActionGraphBuilder = require('../backend/engine/actionGraphBuilder');
const { ActionEmitterFactory } = require('../backend/engine/actionEmitters');

class ActionOrchestrationTests {
  constructor() {
    this.testResults = [];
    this.passCount = 0;
    this.failCount = 0;
  }

  /**
   * Test: ActionGraph creation
   */
  testActionGraphCreation() {
    console.log('\n=== Test: ActionGraph Creation ===');
    try {
      const graph = new ActionGraph();
      
      // Create condition
      const cond = graph.createCondition('gasDetected', 'gasValue > 400');
      console.assert(cond.type === 'condition', 'Condition type incorrect');
      
      // Create action
      const action = graph.createAction('buzzAct', 'Buzzer', 'digitalWrite', 'HIGH');
      console.assert(action.type === 'action', 'Action type incorrect');
      
      // Link nodes
      graph.linkNodes(cond.id, action.id);
      console.assert(cond.dependents.includes(action.id), 'Node linking failed');
      
      this.pass('ActionGraph creation');
      return true;
    } catch (err) {
      this.fail('ActionGraph creation', err.message);
      return false;
    }
  }

  /**
   * Test: Complex condition expressions
   */
  testComplexConditions() {
    console.log('\n=== Test: Complex Conditions ===');
    try {
      const graph = new ActionGraph();
      
      // Create multiple conditions
      const cond1 = graph.createCondition('gasAlarm', 'gasValue > 400');
      const cond2 = graph.createCondition('motionDetected', 'motionState == HIGH');
      
      // Create compound condition
      const compound = graph.createCondition(
        'ALERT',
        'gasAlarm && motionDetected'
      );
      
      graph.linkNodes(cond1.id, compound.id);
      graph.linkNodes(cond2.id, compound.id);
      
      console.assert(compound.dependencies.length === 2, 'Compound condition dependencies not set');
      
      this.pass('Complex conditions');
      return true;
    } catch (err) {
      this.fail('Complex conditions', err.message);
      return false;
    }
  }

  /**
   * Test: Timing orchestration - one-shot timer
   */
  testOneShotTimer() {
    console.log('\n=== Test: One-Shot Timer ===');
    try {
      const timing = new TimingOrchestrator();
      
      // Create timer for 1000ms
      const timer = timing.createDelay('test_timer', 1000);
      console.assert(timer.type === 'oneshot', 'Timer type incorrect');
      
      // Start timer
      timing.start('test_timer');
      console.assert(timer.active, 'Timer not started');
      
      // Check after 500ms (should not be complete)
      timer.startTime = Date.now() - 500;
      const result = timing.updateAll();
      console.assert(!timer.completed, 'Timer completed too early');
      
      // Check after 1100ms (should be complete)
      timer.startTime = Date.now() - 1100;
      timing.updateAll();
      console.assert(timer.completed, 'Timer did not complete');
      
      this.pass('One-shot timer');
      return true;
    } catch (err) {
      this.fail('One-shot timer', err.message);
      return false;
    }
  }

  /**
   * Test: Timing orchestration - repeat timer
   */
  testRepeatTimer() {
    console.log('\n=== Test: Repeat Timer ===');
    try {
      const timing = new TimingOrchestrator();
      
      // Create timer that repeats every 100ms, max 5 times
      const timer = timing.createRepeatTimer('repeat_timer', 100, 5);
      timing.start('repeat_timer');
      
      // Simulate 5 ticks
      for (let i = 0; i < 5; i++) {
        timer.lastTick = Date.now() - (i * 100 + 150);
        const result = timing.updateAll();
        console.assert(timer.iterations === i + 1, `Iteration ${i + 1} failed`);
      }
      
      console.assert(!timer.active, 'Timer should be inactive after max iterations');
      
      this.pass('Repeat timer');
      return true;
    } catch (err) {
      this.fail('Repeat timer', err.message);
      return false;
    }
  }

  /**
   * Test: Debounce timer
   */
  testDebounceTimer() {
    console.log('\n=== Test: Debounce Timer ===');
    try {
      const timing = new TimingOrchestrator();
      
      const timer = timing.createDebounce('debounce_test', 200);
      timing.start('debounce_test');
      
      // Simulate activity within debounce window
      timer.lastTrigger = Date.now() - 50; // Only 50ms ago
      let result = timing.updateAll();
      console.assert(!timer.triggered, 'Debounce triggered too early');
      
      // Simulate inactivity beyond debounce window
      timer.lastTrigger = Date.now() - 250; // 250ms ago (beyond 200ms window)
      result = timing.updateAll();
      console.assert(timer.triggered, 'Debounce did not trigger');
      
      this.pass('Debounce timer');
      return true;
    } catch (err) {
      this.fail('Debounce timer', err.message);
      return false;
    }
  }

  /**
   * Test: Cooldown timer
   */
  testCooldownTimer() {
    console.log('\n=== Test: Cooldown Timer ===');
    try {
      const timing = new TimingOrchestrator();
      
      const timer = timing.createCooldown('cooldown_test', 500);
      timing.start('cooldown_test');
      
      console.assert(!timer.canFire, 'Should not be able to fire during cooldown');
      
      // After cooldown expires
      timer.startTime = Date.now() - 600;
      timing.updateAll();
      console.assert(timer.canFire, 'Should be able to fire after cooldown');
      
      this.pass('Cooldown timer');
      return true;
    } catch (err) {
      this.fail('Cooldown timer', err.message);
      return false;
    }
  }

  /**
   * Test: State management
   */
  testStateManagement() {
    console.log('\n=== Test: State Management ===');
    try {
      const state = new StateManager();
      
      // Initialize variables
      state.initVariable('buzzer_active', false, 'bool');
      state.initVariable('trigger_count', 0, 'int');
      
      // Set state
      state.setState('buzzer_active', true);
      console.assert(state.getState('buzzer_active') === true, 'State not set');
      
      // Watch for changes
      let changedValue = null;
      state.watch('trigger_count', (newVal, oldVal) => {
        changedValue = newVal;
      });
      
      state.setState('trigger_count', 5);
      console.assert(changedValue === 5, 'State watcher not triggered');
      
      // History tracking
      const history = state.getHistory('trigger_count');
      console.assert(history.length > 0, 'History not tracked');
      
      this.pass('State management');
      return true;
    } catch (err) {
      this.fail('State management', err.message);
      return false;
    }
  }

  /**
   * Test: Action emitters
   */
  testActionEmitters() {
    console.log('\n=== Test: Action Emitters ===');
    try {
      const actuators = ['LED', 'Buzzer', 'Relay', 'Servo', 'OLED', 'Telegram', 'WiFi'];
      
      for (const actuator of actuators) {
        const emitter = ActionEmitterFactory.getEmitter(actuator);
        console.assert(emitter, `Emitter not found for ${actuator}`);
        
        // Check that emitter has required methods
        console.assert(typeof emitter.emitGlobals === 'function', `${actuator} missing emitGlobals`);
        console.assert(typeof emitter.emitSetup === 'function', `${actuator} missing emitSetup`);
        console.assert(typeof emitter.validate === 'function', `${actuator} missing validate`);
      }
      
      this.pass('Action emitters');
      return true;
    } catch (err) {
      this.fail('Action emitters', err.message);
      return false;
    }
  }

  /**
   * Test: LED blink code generation
   */
  testLEDBlinkGeneration() {
    console.log('\n=== Test: LED Blink Code Generation ===');
    try {
      const emitter = ActionEmitterFactory.getEmitter('LED');
      
      // Generate blink code
      const blinkCode = emitter.emitBlink('LED_PIN', 500, 5000);
      
      console.assert(Array.isArray(blinkCode), 'Blink code not array');
      console.assert(blinkCode.length > 0, 'Blink code empty');
      console.assert(blinkCode.some(line => line.includes('millis')), 'No millis() based scheduling');
      console.assert(!blinkCode.some(line => line.includes('delay(')), 'Found blocking delay');
      
      this.pass('LED blink code generation');
      return true;
    } catch (err) {
      this.fail('LED blink code generation', err.message);
      return false;
    }
  }

  /**
   * Test: Buzzer pulse code generation
   */
  testBuzzerPulseGeneration() {
    console.log('\n=== Test: Buzzer Pulse Code Generation ===');
    try {
      const emitter = ActionEmitterFactory.getEmitter('Buzzer');
      
      // Generate pulse code
      const pulseCode = emitter.emitPulsePattern('BUZZER_PIN', 100, 100, 3);
      
      console.assert(Array.isArray(pulseCode), 'Pulse code not array');
      console.assert(pulseCode.length > 0, 'Pulse code empty');
      console.assert(pulseCode.some(line => line.includes('millis')), 'No millis() based scheduling');
      
      this.pass('Buzzer pulse code generation');
      return true;
    } catch (err) {
      this.fail('Buzzer pulse code generation', err.message);
      return false;
    }
  }

  /**
   * Test: ActionCodeGenerator
   */
  testActionCodeGenerator() {
    console.log('\n=== Test: Action Code Generator ===');
    try {
      const graph = new ActionGraph();
      const cond = graph.createCondition('gasAlarm', 'gasValue > 400');
      const action = graph.createAction('buzzAct', 'Buzzer', 'beep', 'HIGH', {
        duration: 1000,
        pinName: 'BUZZER_PIN'
      });
      graph.linkNodes(cond.id, action.id);
      graph.triggers.push({
        id: 'trigger_buzz',
        condition: cond.id,
        actions: [action.id]
      });
      
      const generator = new ActionCodeGenerator();
      const code = generator.generate(graph);
      
      console.assert(code.includes, 'Generated code missing includes');
      console.assert(code.globals, 'Generated code missing globals');
      console.assert(code.setup, 'Generated code missing setup');
      console.assert(code.loop, 'Generated code missing loop');
      
      const complete = generator.generateComplete();
      console.assert(typeof complete === 'string', 'Complete code not string');
      console.assert(complete.includes('void setup()'), 'Missing setup function');
      console.assert(complete.includes('void loop()'), 'Missing loop function');
      
      this.pass('Action code generator');
      return true;
    } catch (err) {
      this.fail('Action code generator', err.message);
      return false;
    }
  }

  /**
   * Test: Safety validation
   */
  testSafetyValidation() {
    console.log('\n=== Test: Safety Validation ===');
    try {
      const graph = new ActionGraph();
      const cond = graph.createCondition('trigger', 'x > 5');
      const action = graph.createAction('act', 'LED', 'digitalWrite', 'HIGH');
      graph.linkNodes(cond.id, action.id);
      
      const generator = new ActionCodeGenerator();
      generator.generate(graph);
      
      const issues = generator.validateSafety();
      console.assert(Array.isArray(issues), 'Safety validation should return array');
      
      // Verify no blocking delays in generated code
      const hasBlockingDelay = issues.some(issue => 
        issue.message.includes('delay(') && !issue.message.includes('millis')
      );
      console.assert(!hasBlockingDelay, 'Found blocking delays');
      
      this.pass('Safety validation');
      return true;
    } catch (err) {
      this.fail('Safety validation', err.message);
      return false;
    }
  }

  /**
   * Test: ActionGraphBuilder integration
   */
  testActionGraphBuilder() {
    console.log('\n=== Test: ActionGraphBuilder Integration ===');
    try {
      const builder = new ActionGraphBuilder();
      
      const intentPlan = {
        conditionGraph: [
          { id: 'gasAlarm', label: 'Gas detected', expression: 'gasValue > 400', type: 'sensorCondition' }
        ],
        compoundConditions: [],
        sensors: ['MQ2'],
        outputs: ['Buzzer']
      };
      
      const graph = builder.build(
        'beep buzzer for 2 seconds',
        intentPlan,
        ['MQ2'],
        ['Buzzer']
      );
      
      console.assert(graph instanceof ActionGraph, 'Builder did not return ActionGraph');
      console.assert(graph.nodes.size > 0, 'Graph has no nodes');
      
      const summary = builder.getSummary();
      console.assert(summary.conditions > 0, 'No conditions in summary');
      console.assert(summary.actions > 0, 'No actions in summary');
      
      this.pass('ActionGraphBuilder integration');
      return true;
    } catch (err) {
      this.fail('ActionGraphBuilder integration', err.message);
      return false;
    }
  }

  /**
   * Test: Timing requirements detection
   */
  testTimingDetection() {
    console.log('\n=== Test: Timing Requirements Detection ===');
    try {
      const builder = new ActionGraphBuilder();
      
      // Test "for N seconds"
      const graph1 = builder.build(
        'activate buzzer for 3 seconds',
        { conditionGraph: [], compoundConditions: [], sensors: [], outputs: [] },
        [],
        ['Buzzer']
      );
      
      const buzzerAction = Array.from(graph1.nodes.values())
        .find(n => n.type === 'action' && n.config.actuator === 'Buzzer');
      console.assert(buzzerAction.config.duration === 3000, 'Duration not set correctly');
      
      // Test "blink every N ms"
      const graph2 = builder.build(
        'blink LED every 500ms',
        { conditionGraph: [], compoundConditions: [], sensors: [], outputs: [] },
        [],
        ['LED']
      );
      
      const ledAction = Array.from(graph2.nodes.values())
        .find(n => n.type === 'action' && n.config.actuator === 'LED');
      console.assert(ledAction.config.actionType === 'blink', 'Action type not blink');
      console.assert(ledAction.config.interval === 500, 'Interval not set correctly');
      
      this.pass('Timing requirements detection');
      return true;
    } catch (err) {
      this.fail('Timing requirements detection', err.message);
      return false;
    }
  }

  /**
   * Test: Topological sort
   */
  testTopologicalSort() {
    console.log('\n=== Test: Topological Sort ===');
    try {
      const graph = new ActionGraph();
      
      const cond1 = graph.createCondition('cond1', 'a > 5');
      const cond2 = graph.createCondition('cond2', 'b > 10');
      const compound = graph.createCondition('compound', 'cond1 && cond2');
      const action1 = graph.createAction('act1', 'LED', 'digitalWrite', 'HIGH');
      const action2 = graph.createAction('act2', 'Buzzer', 'digitalWrite', 'HIGH');
      
      graph.linkNodes(cond1.id, compound.id);
      graph.linkNodes(cond2.id, compound.id);
      graph.linkNodes(compound.id, action1.id);
      graph.linkNodes(action1.id, action2.id);
      
      const sorted = graph.topologicalSort();
      
      console.assert(sorted.length === 6, 'Not all nodes sorted');
      console.assert(sorted[0].id === 'cond1' || sorted[0].id === 'cond2', 'Conditions should be first');
      console.assert(sorted[sorted.length - 1].id === 'act2', 'Action2 should be last');
      
      this.pass('Topological sort');
      return true;
    } catch (err) {
      this.fail('Topological sort', err.message);
      return false;
    }
  }

  /**
   * Test: Circular dependency detection
   */
  testCircularDependencyDetection() {
    console.log('\n=== Test: Circular Dependency Detection ===');
    try {
      const graph = new ActionGraph();
      
      const node1 = graph.createCondition('n1', 'a');
      const node2 = graph.createCondition('n2', 'b');
      const node3 = graph.createCondition('n3', 'c');
      
      // Create cycle: n1 -> n2 -> n3 -> n1
      graph.linkNodes(node1.id, node2.id);
      graph.linkNodes(node2.id, node3.id);
      graph.linkNodes(node3.id, node1.id);
      
      let errorThrown = false;
      try {
        graph.topologicalSort();
      } catch (err) {
        errorThrown = err.message.includes('Circular');
      }
      
      console.assert(errorThrown, 'Circular dependency not detected');
      
      this.pass('Circular dependency detection');
      return true;
    } catch (err) {
      this.fail('Circular dependency detection', err.message);
      return false;
    }
  }

  /**
   * Helper: Record passing test
   */
  pass(testName) {
    this.passCount++;
    console.log(`✓ PASS: ${testName}`);
    this.testResults.push({ name: testName, status: 'PASS' });
  }

  /**
   * Helper: Record failing test
   */
  fail(testName, errorMessage) {
    this.failCount++;
    console.log(`✗ FAIL: ${testName}`);
    console.log(`  Error: ${errorMessage}`);
    this.testResults.push({ name: testName, status: 'FAIL', error: errorMessage });
  }

  /**
   * Run all tests
   */
  runAll() {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log('║  ACTION ORCHESTRATION ENGINE - TEST SUITE              ║');
    console.log('╚════════════════════════════════════════════════════════╝');

    this.testActionGraphCreation();
    this.testComplexConditions();
    this.testOneShotTimer();
    this.testRepeatTimer();
    this.testDebounceTimer();
    this.testCooldownTimer();
    this.testStateManagement();
    this.testActionEmitters();
    this.testLEDBlinkGeneration();
    this.testBuzzerPulseGeneration();
    this.testActionCodeGenerator();
    this.testSafetyValidation();
    this.testActionGraphBuilder();
    this.testTimingDetection();
    this.testTopologicalSort();
    this.testCircularDependencyDetection();

    this.printSummary();
  }

  /**
   * Print test summary
   */
  printSummary() {
    console.log('\n╔════════════════════════════════════════════════════════╗');
    console.log(`║  TEST SUMMARY: ${this.passCount} PASSED, ${this.failCount} FAILED         ║`);
    console.log('╚════════════════════════════════════════════════════════╝\n');

    if (this.failCount === 0) {
      console.log('🎉 ALL TESTS PASSED! 🎉\n');
    }

    return {
      total: this.passCount + this.failCount,
      passed: this.passCount,
      failed: this.failCount,
      results: this.testResults
    };
  }
}

// Export for testing
if (typeof module !== 'undefined' && module.exports) {
  module.exports = ActionOrchestrationTests;
}

// Run tests if executed directly
if (require.main === module) {
  const tester = new ActionOrchestrationTests();
  tester.runAll();
}
