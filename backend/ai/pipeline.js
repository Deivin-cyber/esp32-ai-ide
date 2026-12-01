const fs = require('fs');
const path = require('path');
const ActionGraphBuilder = require('../engine/actionGraphBuilder');
const ActionCodeGenerator = require('../engine/actionCodeGenerator');
const ModuleRegistry = require('../engine/moduleRegistry');
const ModuleComposer = require('../engine/moduleComposer');
const OrchestrationValidator = require('../engine/orchestrationValidator');
const SymbolRegistry = require('../engine/symbolRegistry');
const { ActionEmitterFactory } = require('../engine/actionEmitters');
const codeAssembler = require('../engine/assembler');
const PipelineState = require('../engine/pipelineState');

// Mock AI pipeline for module selection
// In production, this would call an LLM (like Gemini or OpenAI) to map the prompt to modules
class AIPipeline {
  constructor() {
    this.dbPath = path.join(__dirname, '../db/components.json');
    this.componentsDb = JSON.parse(fs.readFileSync(this.dbPath, 'utf8'));
    this.resourceLedger = require('../engine/resourceLedger');
    this.symbolRegistry = new SymbolRegistry(this.componentsDb);
    this.actionGraphBuilder = new ActionGraphBuilder(this.symbolRegistry);
    this.codeGenerator = new ActionCodeGenerator();
    this.moduleRegistry = new ModuleRegistry(this.componentsDb);
    this.moduleComposer = new ModuleComposer(this.componentsDb);
    this.orchestrationValidator = new OrchestrationValidator(this.moduleRegistry, this.symbolRegistry);
    ActionEmitterFactory.symbolRegistry = this.symbolRegistry;
    this.boardProfileRegistry = this.resourceLedger.boardProfileRegistry;
  }

  async processPrompt(prompt, options = {}) {
    const boardProfileId = options.boardProfileId || this.boardProfileRegistry.defaultProfileId;
    const boardProfile = this.boardProfileRegistry.getProfile(boardProfileId);

    console.log(`[AI Pipeline] Processing prompt: "${prompt}" [board: ${boardProfile.name}]`);
    const promptLower = prompt.toLowerCase();

    const result = {
      board: boardProfile.chip,
      boardProfileId: boardProfile.id,
      fqbn: boardProfile.fqbn,
      inputs: [],
      outputs: [],
      features: [],
      pinAssignments: { ...options.previousPins },
    };

    // Keyword based extraction for the sake of the standalone demo
    const availableComponents = this.componentsDb.components;

    availableComponents.forEach(comp => {
      const keywords = comp.name.toLowerCase().split(' ').filter(word => word !== 'sensor').concat(comp.id.toLowerCase());
      const isSelected = (options.projectPlan?.componentIds || options.componentIds)?.includes(comp.id);
      if (options.projectPlan) {
        if (isSelected && comp.type === 'input') result.inputs.push(comp.id);
        if (isSelected && comp.type === 'output') result.outputs.push(comp.id);
        return;
      }
      const isMatch = isSelected || keywords.some(keyword => promptLower.includes(keyword));

      if (isMatch) {
        if (comp.type === 'input' && !result.inputs.includes(comp.id)) result.inputs.push(comp.id);
        if (comp.type === 'output' && !result.outputs.includes(comp.id)) result.outputs.push(comp.id);
      }

      // Additional semantic matches
      if ((promptLower.includes('smoke') || promptLower.includes('gas')) && comp.id === 'MQ2') result.inputs.push(comp.id);
      if (promptLower.includes('temp') && comp.id === 'DHT11') result.inputs.push(comp.id);
      if (promptLower.includes('temperature') && comp.id === 'DHT11') result.inputs.push(comp.id);
      if (promptLower.includes('humidity') && comp.id === 'DHT11') result.inputs.push(comp.id);
      if (promptLower.includes('motion') && comp.id === 'PIR') result.inputs.push(comp.id);
      if ((promptLower.includes('beep') || promptLower.includes('alert') || promptLower.includes('buzzer')) && comp.id === 'Buzzer') result.outputs.push(comp.id);
      if (promptLower.includes('light') && comp.id === 'LED') result.outputs.push(comp.id);
      if ((promptLower.includes('relay') || promptLower.includes('switch')) && comp.id === 'Relay') result.outputs.push(comp.id);
    });

    // Semantic compound phrases
    if (/(smoke|gas)\s+detector|detector.*(smoke|gas)/.test(promptLower)) {
      if (!result.inputs.includes('MQ2')) result.inputs.push('MQ2');
    }
    if (/gas\s+detected|detected.*gas|if\s+gas/.test(promptLower)) {
      if (!result.inputs.includes('MQ2')) result.inputs.push('MQ2');
    }
    if (/motion\s+trigger|triggered.*motion|if\s+motion/.test(promptLower)) {
      if (!result.inputs.includes('PIR')) result.inputs.push('PIR');
    }
    if (/activate\s+buzzer|buzzer\s+on|sound\s+alarm/.test(promptLower)) {
      if (!result.outputs.includes('Buzzer')) result.outputs.push('Buzzer');
    }
    if (/blink.*led|led.*blink/.test(promptLower)) {
      if (!result.outputs.includes('LED')) result.outputs.push('LED');
    }

    // Parse explicit pin assignments (e.g., "gas sensor to pin 5", "buzzer to pin 5")
    const pinAssignmentRegex = /\b(gas sensor|mq2|buzzer|led|relay|pir|dht11|motion sensor|temp sensor)\s+(?:(?:to|on|at)\s+)?(?:(?:gpio|pin)\s*)?(\d+)\b/gi;
    let match;
    while ((match = pinAssignmentRegex.exec(promptLower)) !== null) {
      const componentName = match[1].toLowerCase();
      const pin = parseInt(match[2]);
      
      let componentId = null;
      if (componentName.includes('gas') || componentName.includes('mq2')) componentId = 'MQ2';
      else if (componentName.includes('buzzer')) componentId = 'Buzzer';
      else if (componentName.includes('led') || componentName.includes('light')) componentId = 'LED';
      else if (componentName.includes('relay')) componentId = 'Relay';
      else if (componentName.includes('pir') || componentName.includes('motion')) componentId = 'PIR';
      else if (componentName.includes('dht') || componentName.includes('temp')) componentId = 'DHT11';
      
      if (componentId && (!options.projectPlan || options.projectPlan.componentIds.includes(componentId))) {
        result.pinAssignments[componentId] = pin;
        // Ensure the component is included
        if (!result.inputs.includes(componentId) && !result.outputs.includes(componentId)) {
          const comp = this.getComponentById(componentId);
          if (comp?.type === 'input') result.inputs.push(componentId);
          if (comp?.type === 'output') result.outputs.push(componentId);
        }
      }
    }

    // Deduplicate
    result.inputs = [...new Set(result.inputs)];
    result.outputs = [...new Set(result.outputs)];

    // If nothing matched, provide a basic fallback or empty
    if (result.inputs.length === 0 && result.outputs.length === 0) {
      result.outputs.push('LED'); // Default basic component
    }

    // Determine features (e.g. WiFi if mentioned)
    if (promptLower.includes('wifi')) {
      result.features.push('WiFi');
    }

    result.resolvedModules = [...new Set([...result.inputs, ...result.outputs])];
    result.intentPlan = this.buildIntentPlan(options.projectPlan?.behavior.kind === 'motion-alarm' ? 'motion detected' : prompt, result);
    if (options.projectPlan) result.intentPlan.projectPlan = options.projectPlan;

    // Resolve module dependencies from condition variables (e.g. gasValue -> MQ2)
    const moduleResolution = this.moduleRegistry.resolveModules(
      result.intentPlan,
      result.inputs,
      result.outputs
    );
    result.inputs = moduleResolution.inputs;
    result.outputs = moduleResolution.outputs;
    result.resolvedModules = moduleResolution.modules;
    result.intentPlan.resolvedModules = moduleResolution.modules;
    result.intentPlan.orchestrationDiagnostics = this.moduleRegistry.buildDiagnostics(
      result.intentPlan,
      moduleResolution
    );

    console.log('[AI Pipeline] Orchestration diagnostics:', JSON.stringify(result.intentPlan.orchestrationDiagnostics, null, 2));

    // GPIO Resource Allocation and Validation (after dependency-resolved modules)
    const resourceResult = this.resourceLedger.allocateResources(result.resolvedModules, {
      policyMode: 'prototype',
      pinAssignments: result.pinAssignments,
      boardProfile,
      features: result.features,
      useBoardDefaults: Boolean(options.projectPlan?.recipeId),
    });
    result.intentPlan.gpioAllocations = resourceResult.allocations;
    result.intentPlan.validationConflicts = [
      ...resourceResult.conflicts,
      ...resourceResult.warnings.map((w) => ({ ...w, errorType: w.type })),
    ];
    result.intentPlan.reservedPins = resourceResult.reservedPins;
    result.intentPlan.unavailablePins = resourceResult.unavailablePins;
    result.intentPlan.policyMode = resourceResult.policyMode;
    result.intentPlan.boardProfile = resourceResult.boardProfile;
    result.intentPlan.boardDiagnostics = resourceResult.boardDiagnostics;
    result.fqbn = boardProfile.fqbn;

    const fatalBeforeOrchestration = PipelineState.hasFatalConflicts(
      result.intentPlan.validationConflicts
    );

    if (fatalBeforeOrchestration) {
      console.error(
        '[AI Pipeline] Fatal validation conflicts — skipping orchestration and assembly'
      );
      result.sourceCode = '';
      result.pipelineState = PipelineState.buildPipelineState({
        validationConflicts: result.intentPlan.validationConflicts,
        sourceCode: '',
        orchestrationSkipped: true,
      });
      result.hasFatalConflicts = true;
      result.success = false;
      result.wiringPlan = this.buildWiringPlan(result);
      return result;
    }

    // Build ActionGraph for orchestration
    let actionGraphError = null;
    try {
      const actionGraph = this.actionGraphBuilder.build(
        prompt,
        result.intentPlan,
        result.inputs,
        result.outputs
      );

      const { snapshot } = require('../engine/actionGraph');
      result.intentPlan.actionGraphSnapshot = snapshot(actionGraph);
      result.intentPlan.actionGraphSummary = this.actionGraphBuilder.getSummary();

      const composedModules = this.moduleComposer.compose(result.resolvedModules, {
        gpioAllocations: result.intentPlan.gpioAllocations,
        validationConflicts: result.intentPlan.validationConflicts,
        boardProfile: result.intentPlan.boardProfile,
      });

      const generatedActionCode = this.codeGenerator.generate(actionGraph, {
        composedModules,
        intentPlan: result.intentPlan,
        symbolRegistry: this.symbolRegistry,
      });

      const generatorStats = this.codeGenerator.getStats ? this.codeGenerator.getStats() : {};
      generatedActionCode.lineCount = generatorStats.lineCount || generatedActionCode.lineCount || {};
      result.intentPlan.generatedActionCode = generatedActionCode;
      result.intentPlan.generatorStats = generatorStats;
      result.intentPlan.composedModules = composedModules.composedModuleIds;

      const sourceCode = codeAssembler.assemble(result);
      result.sourceCode = sourceCode;

      result.intentPlan.symbolDiagnostics = this.symbolRegistry.buildDiagnostics(result.intentPlan, {
        moduleIds: composedModules.composedModuleIds,
        gpioAllocations: result.intentPlan.gpioAllocations,
        generatedCode: generatedActionCode,
        sourceCode,
        boardProfile: result.intentPlan.boardProfile,
        boardDiagnostics: result.intentPlan.boardDiagnostics,
      });

      console.log('[AI Pipeline] Symbol diagnostics:', JSON.stringify(result.intentPlan.symbolDiagnostics, null, 2));

      const orchestrationValidation = this.orchestrationValidator.validate(result.intentPlan, {
        moduleIds: composedModules.composedModuleIds,
        gpioAllocations: result.intentPlan.gpioAllocations,
        generatedCode: generatedActionCode,
        sourceCode,
      });
      result.intentPlan.orchestrationValidation = orchestrationValidation;

      if (!orchestrationValidation.valid) {
        console.error('[AI Pipeline] Orchestration validation failed:', orchestrationValidation.issues);
        result.intentPlan.validationConflicts = [
          ...(result.intentPlan.validationConflicts || []),
          ...orchestrationValidation.issues.map((issue) => ({
            severity: issue.severity,
            message: issue.message,
            errorType: issue.errorType,
            variable: issue.variable,
            module: issue.module,
          })),
        ];
      }

      result.intentPlan.safetyIssues = this.codeGenerator.validateSafety
        ? this.codeGenerator.validateSafety()
        : [];
    } catch (err) {
      console.error('[AI Pipeline] Error building ActionGraph:', err.message);
      actionGraphError = err.message;
      result.intentPlan.actionGraphError = err.message;
      result.intentPlan.actionGraphSnapshot = null;
      result.sourceCode = '';
    }

    result.pipelineState = PipelineState.buildPipelineState({
      validationConflicts: result.intentPlan.validationConflicts,
      orchestrationValidation: result.intentPlan.orchestrationValidation,
      sourceCode: result.sourceCode || '',
      actionGraphError,
    });
    result.hasFatalConflicts =
      PipelineState.hasFatalConflicts(result.intentPlan.validationConflicts) ||
      !result.pipelineState.integrityValid;
    result.success = !result.hasFatalConflicts && result.pipelineState.canCompile;

    if (!result.pipelineState.canCompile) {
      result.sourceCode = '';
    }

    result.wiringPlan = this.buildWiringPlan(result);

    console.log('[AI Pipeline] Pipeline state:', result.pipelineState);
    console.log(`[AI Pipeline] GPIO Allocations:`, result.intentPlan.gpioAllocations);
    console.log(`[AI Pipeline] Validation Conflicts:`, result.intentPlan.validationConflicts);
    return result;
  }

  getComponentById(id) {
    return this.componentsDb.components.find(component => component.id === id);
  }

  getComponentName(id) {
    const component = this.getComponentById(id);
    return component?.name || id;
  }

  buildIntentPlan(prompt, result) {
    const promptLower = prompt.toLowerCase();
    const conditionNodes = [];
    const compoundConditions = [];
    const generatedExpressions = [];
    const resolvedModules = result.resolvedModules;
    const sensors = result.inputs.map(id => this.getComponentName(id));
    const outputs = result.outputs.map(id => this.getComponentName(id));

    const addCondition = (id, label, expression, sensor) => {
      conditionNodes.push({
        id,
        label,
        expression,
        type: 'sensorCondition',
        sensor
      });
    };

    if (result.inputs.includes('MQ2') && /(gas|smoke)/.test(promptLower)) {
      addCondition('gasAlarm', 'Gas detected', 'gasValue > 400', 'MQ2');
    }

    if (result.inputs.includes('PIR') && /(motion|movement|trigger)/.test(promptLower)) {
      addCondition('motionDetected', 'Motion detected', 'motionState == HIGH', 'PIR');
    }

    const tempMatch = promptLower.match(/(?:temp|temperature)\s*(?:>|above)\s*(\d+)/);
    if (result.inputs.includes('DHT11') && tempMatch) {
      const threshold = tempMatch[1];
      addCondition('temperatureAlarm', `Temperature > ${threshold}`, `t > ${threshold}`, 'DHT11');
    }

    const humidityMatch = promptLower.match(/humidity\s*(?:>|above)\s*(\d+)/);
    if (result.inputs.includes('DHT11') && humidityMatch) {
      const threshold = humidityMatch[1];
      addCondition('humidityAlarm', `Humidity > ${threshold}`, `h > ${threshold}`, 'DHT11');
    }

    if (promptLower.includes('temperature') && !tempMatch && result.inputs.includes('DHT11')) {
      addCondition('temperatureAlarm', 'Temperature condition', 't > 25', 'DHT11');
    }

    if (promptLower.includes('humidity') && !humidityMatch && result.inputs.includes('DHT11')) {
      addCondition('humidityAlarm', 'Humidity condition', 'h > 60', 'DHT11');
    }

    const hasAnd = /\band\b/.test(promptLower);
    const hasOr = /\bor\b/.test(promptLower);
    const operator = hasOr && !hasAnd ? 'OR' : 'AND';
    const operatorSymbol = operator === 'OR' ? '||' : '&&';

    if (conditionNodes.length > 1) {
      const expression = conditionNodes.map(node => node.id).join(` ${operatorSymbol} `);
      const label = conditionNodes.map(node => node.label).join(` ${operator} `);
      compoundConditions.push({
        id: 'ALERT_CONDITION',
        label,
        operator,
        expression,
        inputs: conditionNodes.map(node => node.id)
      });
      generatedExpressions.push(`bool ALERT_CONDITION = ${expression};`);
    }

    conditionNodes.forEach((node) => {
      generatedExpressions.unshift(`bool ${node.id} = ${node.expression};`);
    });

    return {
      sensors,
      outputs,
      conditions: conditionNodes.map(node => node.label),
      compoundConditions,
      conditionGraph: conditionNodes,
      generatedExpressions,
      resolvedModules,
      features: result.features
    };
  }

  buildWiringPlan(result) {
    return [...new Set([...result.inputs, ...result.outputs])].map((id) => {
      const comp = this.getComponentById(id);
      const allocation = result.intentPlan?.gpioAllocations?.[id];
      const pinValue = allocation ? allocation.pin : 'N/A';
      return {
        componentId: id,
        component: comp?.name || id,
        pin: comp?.id ? `${comp.id} pin` : 'N/A',
        esp32Pin: pinValue,
        requestedPin: result.pinAssignments?.[id],
        description: comp?.type === 'input' ? 'Sensor input' : 'Output actuator',
        allocated: !!allocation
      };
    });
  }
}

module.exports = new AIPipeline();
