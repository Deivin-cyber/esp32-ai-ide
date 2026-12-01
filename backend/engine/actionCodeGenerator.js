/**
 * ActionCodeGenerator - Converts ActionGraph to executable C++ firmware
 * 
 * Integration point between:
 * - ActionGraph (orchestration)
 * - ActionEmitters (code generation)
 * - TimingOrchestrator (scheduling)
 * - StateManager (state tracking)
 */

const { ActionGraph } = require('./actionGraph');
const { ActionEmitterFactory } = require('./actionEmitters');
const { TimingOrchestrator, StateManager } = require('./timingOrchestrator');

class ActionCodeGenerator {
  constructor() {
    this.graph = null;
    this.timing = new TimingOrchestrator();
    this.state = new StateManager();
    this.emitters = new Map(); // actuator -> emitter instance
    this.generatedCode = {
      includes: [],
      globals: [],
      setup: [],
      loop: []
    };
  }

  /**
   * Generate code from an ActionGraph
   * @param {ActionGraph} actionGraph
   * @param {object} context
   * @param {object} context.composedModules - output from ModuleComposer
   * @param {object} context.intentPlan
   */
  generate(actionGraph, context = {}) {
    if (!(actionGraph instanceof ActionGraph)) {
      throw new Error('Input must be an ActionGraph instance');
    }

    this.graph = actionGraph;
    this.composedModules = context.composedModules || null;
    this.intentPlan = context.intentPlan || null;
    this.symbolRegistry = context.symbolRegistry || null;
    this.emitters = new Map();
    this.generatedCode = {
      includes: [],
      globals: [],
      setup: [],
      loop: []
    };

    const actuators = this._getUniqueActuators();
    for (const actuator of actuators) {
      this.emitters.set(actuator, ActionEmitterFactory.getEmitter(actuator));
    }

    this._generateIncludes();
    this._generateGlobals();
    this._generateSetup();
    this._generateLoop();

    return this.generatedCode;
  }

  /**
   * Get unique actuators from graph
   */
  _getUniqueActuators() {
    const actuators = new Set();
    for (const node of this.graph.nodes.values()) {
      if (node.type === 'action') {
        actuators.add(node.config.actuator);
      }
    }
    return Array.from(actuators);
  }

  /**
   * Generate #include statements
   */
  _generateIncludes() {
    const includes = new Set();
    includes.add('#include <Arduino.h>');

    if (this.composedModules?.includes) {
      this.composedModules.includes.forEach((line) => includes.add(line));
    }

    for (const [actuator, emitter] of this.emitters) {
      const globals = emitter.emitGlobals({});
      globals.forEach(line => {
        if (line.startsWith('#include')) {
          includes.add(line);
        }
      });
    }

    this.generatedCode.includes = Array.from(includes);
  }

  /**
   * Generate global variables
   */
  _generateGlobals() {
    const globals = [];

    if (this.composedModules?.globals?.length) {
      globals.push('// === Sensor / Module Globals ===');
      this.composedModules.globals.forEach((line) => globals.push(line));
      globals.push('');
    }

    // Timing infrastructure
    globals.push('// === Timing Infrastructure ===');
    globals.push('unsigned long lastLoopTime = 0;');
    globals.push('unsigned long loopDuration = 0;');
    globals.push('');

    // State variables
    globals.push('// === State Variables ===');
    this.graph.getStateVariables().forEach(stateVar => {
      const type = stateVar.type || 'bool';
      const value = stateVar.value !== null ? stateVar.value : 'false';
      globals.push(`${type} ${stateVar.name} = ${value};`);
    });
    globals.push('');

    // Actuator-specific globals
    globals.push('// === Actuator Globals ===');
    for (const [actuator, emitter] of this.emitters) {
      const actuatorGlobals = emitter.emitGlobals({});
      actuatorGlobals.forEach(line => {
        if (!line.startsWith('#include')) {
          globals.push(line);
        }
      });
    }

    this.generatedCode.globals = globals;
  }

  /**
   * Generate setup() code
   */
  _generateSetup() {
    const setup = ['Serial.begin(115200);', 'delay(1000);', 'Serial.println("System initializing...");', ''];

    // Actuator-specific setup
    if (this.composedModules?.setup?.length) {
      setup.push('// === Sensor / Module Setup ===');
      this.composedModules.setup.forEach((line) => setup.push(line));
      setup.push('');
    }

    setup.push('// === Actuator Setup ===');
    for (const [actuator, emitter] of this.emitters) {
      const actuatorSetup = emitter.emitSetup({});
      if (actuatorSetup.length > 0) {
        setup.push(`// ${actuator} setup`);
        actuatorSetup.forEach(line => setup.push(line));
        setup.push('');
      }
    }

    setup.push('Serial.println("System initialized.");');

    this.generatedCode.setup = setup;
  }

  /**
   * Generate loop() code
   */
  _generateLoop() {
    const loop = [];

    loop.push('// === Loop Timing ===');
    loop.push('unsigned long loopStart = millis();');
    loop.push('');

    // Sensor reads MUST run before condition evaluation
    if (this.composedModules?.loop?.length) {
      loop.push('// === Sensor / Module Updates ===');
      this.composedModules.loop.forEach((line) => loop.push(line));
      loop.push('');
    }

    // Evaluate condition variables (leaf conditions before compound)
    loop.push('// === Condition Evaluation ===');
    const conditionNodes = Array.from(this.graph.nodes.values()).filter((n) => n.type === 'condition');
    const leafConditions = conditionNodes.filter((n) => !n.config.operator);
    const compoundConditions = conditionNodes.filter((n) => n.config.operator);

    leafConditions.forEach((node) => {
      loop.push(`bool ${node.id} = ${node.config.expression};`);
    });
    compoundConditions.forEach((node) => {
      loop.push(`bool ${node.id} = ${node.config.expression};`);
    });
    loop.push('');

    loop.push('// === Process Triggers ===');
    for (const trigger of this.graph.triggers) {
      loop.push(`// Trigger: ${trigger.id}`);
      const condNode = this.graph.nodes.get(trigger.condition);
      if (condNode) {
        loop.push(`if (${trigger.condition}) {`);

        for (const actionId of trigger.actions) {
          const actionNode = this.graph.nodes.get(actionId);
          if (actionNode && actionNode.type === 'action') {
            const actionCode = this._generateActionCode(actionNode);
            actionCode.forEach((line) => loop.push(`  ${line}`));
          }
        }

        const clearActions = trigger.actions.map(id => this.graph.nodes.get(id)).filter(node => node?.config.clearWhenFalse);
        if (clearActions.length) {
          loop.push('} else {');
          for (const node of clearActions) {
            this._generateActionCode({ ...node, config: { ...node.config, targetValue: 'LOW' } })
              .forEach(line => loop.push(`  ${line}`));
          }
        }
        loop.push('}');
      }
      loop.push('');
    }

    loop.push('');

    for (const node of this.graph.nodes.values()) {
      if (node.type === 'action' && node.config.actionType === 'blink' && !node.dependencies?.length) {
        loop.push(...this._generateActionCode(node));
      }
    }

    // Timing requirements (from TimingOrchestrator)
    loop.push('// === Timing Requirements ===');
    for (const timing of this.graph.getTimingRequirements()) {
      const timerCode = this.timing.generateTimerCode(timing.id, null);
      timerCode.forEach(line => loop.push(line));
      loop.push('');
    }

    // Loop statistics
    loop.push('// === Loop Statistics ===');
    loop.push('loopDuration = millis() - loopStart;');
    loop.push('if (loopDuration > 100) {');
    loop.push('  Serial.print("Warning: slow loop (");');
    loop.push('  Serial.print(loopDuration);');
    loop.push('  Serial.println("ms)");');
    loop.push('}');

    this.generatedCode.loop = loop;
  }

  _resolvePinSymbol(pinName, actuator) {
    if (pinName && this.symbolRegistry?.isPinSymbol(pinName)) return pinName;
    if (pinName && this.symbolRegistry) {
      return this.symbolRegistry.getPinSymbol(pinName);
    }
    if (this.symbolRegistry && actuator) {
      return this.symbolRegistry.getPinSymbol(actuator);
    }
    if (pinName) return pinName;
    return `${String(actuator).toUpperCase()}_PIN`;
  }

  /**
   * Generate code for a single action node
   */
  _generateActionCode(actionNode) {
    const lines = [];
    const config = actionNode.config;
    const actuator = config.actuator;

    if (!this.emitters.has(actuator)) {
      console.warn(`No emitter for actuator: ${actuator}`);
      return lines;
    }

    const emitter = this.emitters.get(actuator);
    const pinSymbol = this._resolvePinSymbol(config.pinName, actuator);

    switch (config.actionType) {
      case 'digitalWrite':
        if (config.targetValue === 'HIGH') {
          const onCode = emitter.emitOn(pinSymbol);
          onCode.forEach(line => lines.push(line));
        } else {
          const offCode = emitter.emitOff(pinSymbol);
          offCode.forEach(line => lines.push(line));
        }
        break;

      case 'blink':
        if (emitter.emitBlink) {
          const blinkCode = emitter.emitBlink(
            pinSymbol,
            config.interval || 500,
            config.duration
          );
          blinkCode.forEach(line => lines.push(line));
        }
        break;

      case 'beep':
        if (emitter.emitBeepForDuration) {
          const beepCode = emitter.emitBeepForDuration(
            pinSymbol,
            config.duration || 1000
          );
          beepCode.forEach(line => lines.push(line));
        }
        break;

      case 'pulse':
        if (emitter.emitPulsePattern) {
          const pulseCode = emitter.emitPulsePattern(
            pinSymbol,
            config.onMs || 100,
            config.offMs || 100,
            config.repeatCount || 3
          );
          pulseCode.forEach(line => lines.push(line));
        }
        break;

      case 'activateWithDuration':
        if (emitter.emitActivateWithDuration) {
          const code = emitter.emitActivateWithDuration(
            pinSymbol,
            config.duration || 5000
          );
          code.forEach(line => lines.push(line));
        }
        break;

      case 'servoMove':
        if (emitter.emitMoveToAngle) {
          const code = emitter.emitMoveToAngle(
            config.pinName || 'servo',
            config.targetAngle || 90,
            config.speed || 60
          );
          code.forEach(line => lines.push(line));
        }
        break;

      case 'displayText':
        if (emitter.emitDisplayText) {
          const code = emitter.emitDisplayText(
            config.text || 'Alert',
            config.line || 0
          );
          code.forEach(line => lines.push(line));
        }
        break;

      case 'sendAlert':
        if (emitter.emitSendAlert) {
          const code = emitter.emitSendAlert(config.message || 'Alert!');
          code.forEach(line => lines.push(line));
        }
        break;

      default:
        console.warn(`Unknown action type: ${config.actionType}`);
    }

    return lines;
  }

  /**
   * Generate complete firmware code
   */
  generateComplete() {
    let code = '';

    // Includes
    code += this.generatedCode.includes.join('\n') + '\n\n';

    // Globals
    code += '// ============== GLOBAL VARIABLES ==============\n';
    code += this.generatedCode.globals.join('\n') + '\n\n';

    // Setup
    code += 'void setup() {\n';
    code += this.generatedCode.setup.map(line => '  ' + line).join('\n') + '\n';
    code += '}\n\n';

    // Loop
    code += 'void loop() {\n';
    code += this.generatedCode.loop.map(line => '  ' + line).join('\n') + '\n';
    code += '}\n';

    return code;
  }

  /**
   * Validate safety of generated code
   */
  validateSafety() {
    const issues = [];

    // Check for blocking delays
    for (const line of this.generatedCode.loop) {
      if (line.includes('delay(') && !line.includes('millis')) {
        issues.push({
          severity: 'error',
          message: `Blocking delay() found: ${line}`,
          line: this.generatedCode.loop.indexOf(line)
        });
      }
    }

    // Validate graph
    const graphValidation = this.graph.validate();
    if (graphValidation.errors.length > 0) {
      graphValidation.errors.forEach(err => {
        issues.push({ severity: 'error', message: err });
      });
    }

    if (graphValidation.warnings.length > 0) {
      graphValidation.warnings.forEach(warn => {
        issues.push({ severity: 'warning', message: warn });
      });
    }

    return issues;
  }

  /**
   * Get code statistics
   */
  getStats() {
    return {
      nodes: this.graph.nodes.size,
      triggers: this.graph.triggers.length,
      stateVariables: this.graph.getStateVariables().length,
      timingRequirements: this.graph.getTimingRequirements().length,
      includedLibraries: this.generatedCode.includes.length,
      lineCount: {
        includes: this.generatedCode.includes.length,
        globals: this.generatedCode.globals.length,
        setup: this.generatedCode.setup.length,
        loop: this.generatedCode.loop.length
      }
    };
  }
}

module.exports = ActionCodeGenerator;
