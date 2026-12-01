/**
 * ActionGraphBuilder - Converts intent plan to ActionGraph
 * 
 * Integration layer between:
 * - AIPipeline (intent detection)
 * - ActionGraph (orchestration)
 * - CodeAssembler (firmware generation)
 */

const { ActionGraph } = require('./actionGraph');

class ActionGraphBuilder {
  constructor(symbolRegistry) {
    this.graph = null;
    this.symbols = symbolRegistry;
  }

  _actionId(outputId) {
    return this.symbols.getActionNodeId(outputId);
  }

  _pinSymbol(outputId) {
    return this.symbols.getPinSymbol(outputId);
  }

  /**
   * Build ActionGraph from intent plan
   */
  build(prompt, intentPlan, inputs, outputs) {
    this.graph = new ActionGraph();

    // Create condition nodes from intent plan
    this._createConditionNodes(intentPlan);

    // Create action nodes based on outputs
    this._createActionNodes(intentPlan, outputs);

    // Link conditions to actions
    this._linkConditionsToActions(intentPlan, outputs);

    // Detect timing requirements from prompt
    const behavior = intentPlan.projectPlan?.behavior;
    if (behavior?.kind === 'blink') {
      const action = this.graph.nodes.get(this._actionId('LED'));
      Object.assign(action.config, { actionType: 'blink', interval: behavior.intervalMs, defaultBehavior: false });
    } else if (behavior?.kind === 'motion-alarm') {
      const action = this.graph.nodes.get(this._actionId('Buzzer'));
      Object.assign(action.config, { clearWhenFalse: true, defaultBehavior: false });
    } else {
      this._detectTimingRequirements(prompt, outputs);
    }

    // Detect state management needs
    this._detectStateNeeds(prompt, outputs);

    return this.graph;
  }

  /**
   * Create condition nodes from the condition graph
   */
  _createConditionNodes(intentPlan) {
    if (!intentPlan.conditionGraph) return;

    for (const condNode of intentPlan.conditionGraph) {
      this.graph.createCondition(
        condNode.id,
        condNode.expression,
        { label: condNode.label, type: condNode.type }
      );
    }

    // Create compound condition nodes
    if (intentPlan.compoundConditions) {
      for (const compound of intentPlan.compoundConditions) {
        this.graph.createCondition(
          compound.id,
          compound.expression,
          { label: compound.label, operator: compound.operator }
        );
      }
    }
  }

  /**
   * Create action nodes from resolved modules
   */
  _createActionNodes(intentPlan, outputs) {
    for (const outputId of outputs) {
      const actionId = this._actionId(outputId);
      const pinName = this._pinSymbol(outputId);

      this.graph.createAction(
        actionId,
        outputId,
        'digitalWrite',
        'HIGH',
        { pinName, defaultBehavior: true }
      );
    }
  }

  /**
   * Link conditions to actions (primary orchestration)
   */
  _linkConditionsToActions(intentPlan, outputs) {
    // If we have a compound condition, link it to all actions
    if (intentPlan.compoundConditions && intentPlan.compoundConditions.length > 0) {
      const primaryCompound = intentPlan.compoundConditions[0];
      
      for (const output of outputs) {
        const actionId = this._actionId(output);
        this.graph.linkNodes(primaryCompound.id, actionId);
      }
    }
    // Otherwise, if we have individual conditions, create a trigger chain
    else if (intentPlan.conditionGraph && intentPlan.conditionGraph.length > 0) {
      const primaryCondition = intentPlan.conditionGraph[0];
      
      for (const output of outputs) {
        const actionId = this._actionId(output);
        this.graph.linkNodes(primaryCondition.id, actionId);
      }
    }

    // Create triggers array for easier access
    this.graph.triggers = [];
    for (const output of outputs) {
      const actionId = this._actionId(output);
      const conditionId = intentPlan.compoundConditions?.[0]?.id ||
                         intentPlan.conditionGraph?.[0]?.id;
      
      if (conditionId) {
        this.graph.triggers.push({
          id: `trigger_${output}`,
          condition: conditionId,
          actions: [actionId]
        });
      }
    }
  }

  /**
   * Detect timing requirements from prompt
   */
  _detectTimingRequirements(prompt, outputs) {
    const promptLower = prompt.toLowerCase();

    // Pattern: "for N seconds/ms"
    const durationMatch = promptLower.match(/for\s+(\d+)\s*(second|sec|s|millisecond|ms)\b/i);
    if (durationMatch?.[1] && durationMatch[2]) {
      const value = parseInt(durationMatch[1], 10);
      const unit = durationMatch[2].toLowerCase();
      const durationMs = unit.includes('m') ? value : value * 1000;

      for (const output of outputs) {
        const actionId = this._actionId(output);
        const delayId = this.symbols.getDelayNodeId(output);
        this.graph.createDelay(delayId, durationMs);

        // Link: condition -> action -> delay for auto-off
        if (this.graph.nodes.has(actionId)) {
          const actionNode = this.graph.nodes.get(actionId);
          actionNode.config.duration = durationMs;
          actionNode.config.autoOff = true;
        }
      }
    }

    // Pattern: "blink every N seconds/ms" (requires numeric interval)
    const blinkMatch = promptLower.match(/(?:blink|flash|toggle).*?(\d+)\s*(second|sec|s|millisecond|ms|hz)\b/i);
    if (blinkMatch?.[1] && blinkMatch[2]) {
      const value = parseInt(blinkMatch[1], 10);
      const unit = blinkMatch[2].toLowerCase();
      const intervalMs = unit.includes('m') ? value : (unit.includes('hz') ? 1000 / value : value * 1000);

      for (const output of outputs) {
        if (output === 'LED' || output.includes('LED')) {
          const actionId = this._actionId(output);
          if (this.graph.nodes.has(actionId)) {
            const actionNode = this.graph.nodes.get(actionId);
            actionNode.config.pinName = this._pinSymbol(output);
            actionNode.config.actionType = 'blink';
            actionNode.config.interval = intervalMs;
          }
        }
      }
    }

    // Pattern: "buzzer for N seconds" or "beep for N ms" (must include duration)
    const beepMatch = promptLower.match(/\b(?:beep|buzz(?:er)?|sound)\s+(?:for\s+)?(\d+)\s*(second|sec|s|millisecond|ms)\b/i);
    if (beepMatch?.[1] && beepMatch[2]) {
      const value = parseInt(beepMatch[1], 10);
      const unit = beepMatch[2].toLowerCase();
      const durationMs = unit.includes('m') ? value : value * 1000;

      for (const output of outputs) {
        if (output === 'Buzzer' || output.includes('Buzzer')) {
          const actionId = this._actionId(output);
          if (this.graph.nodes.has(actionId)) {
            const actionNode = this.graph.nodes.get(actionId);
            actionNode.config.pinName = this._pinSymbol(output);
            actionNode.config.actionType = 'beep';
            actionNode.config.duration = durationMs;
          }
        }
      }
    }

    // Pattern: "pulse N times" with optional on/off timing
    const pulseMatch = promptLower.match(/pulse|tap|vibrate\s+(\d+)\s*times?/i);
    if (pulseMatch) {
      const repeatCount = parseInt(pulseMatch[1]);

      for (const output of outputs) {
        if (output === 'Buzzer' || output === 'Relay') {
          const actionId = this._actionId(output);
          if (this.graph.nodes.has(actionId)) {
            const actionNode = this.graph.nodes.get(actionId);
            actionNode.config.pinName = this._pinSymbol(output);
            actionNode.config.actionType = 'pulse';
            actionNode.config.onMs = 100;
            actionNode.config.offMs = 100;
            actionNode.config.repeatCount = repeatCount;
          }
        }
      }
    }
  }

  /**
   * Detect state management needs from prompt
   */
  _detectStateNeeds(prompt, outputs) {
    const promptLower = prompt.toLowerCase();

    // Pattern: "cooldown" or "wait after"
    if (promptLower.includes('cooldown') || promptLower.match(/wait|pause\s+(\d+)\s*(second|sec|s)/i)) {
      const cooldownMatch = promptLower.match(/(\d+)\s*(second|sec|s|millisecond|ms)/);
      if (cooldownMatch) {
        const value = parseInt(cooldownMatch[1]);
        const unit = cooldownMatch[2].toLowerCase();
        const cooldownMs = unit.includes('m') ? value : value * 1000;

        for (const output of outputs) {
          const stateVar = this.symbols.getOutputStateVar(output, 'cooldown_active');
          this.graph.createStateNode(
            this.symbols.getStateNodeId(output, 'cooldown'),
            stateVar,
            `${stateVar} = true`,
            { type: 'bool', initialValue: false }
          );
        }
      }
    }

    // Pattern: "debounce" or "ignore glitches"
    if (promptLower.includes('debounce') || promptLower.includes('glitch') || promptLower.includes('spike')) {
      for (const output of outputs) {
        const stateVar = this.symbols.getOutputStateVar(output, 'debounce');
        this.graph.createStateNode(
          this.symbols.getStateNodeId(output, 'debounce'),
          stateVar,
          `${stateVar} = millis()`,
          { type: 'unsigned long', initialValue: 0 }
        );
      }
    }

    // Pattern: "only once" or "one-shot"
    if (promptLower.includes('once') || promptLower.includes('one-shot') || promptLower.includes('one time')) {
      for (const output of outputs) {
        const stateVar = this.symbols.getOutputStateVar(output, 'fired');
        this.graph.createStateNode(
          this.symbols.getStateNodeId(output, 'oneshot'),
          stateVar,
          `${stateVar} = true`,
          { type: 'bool', initialValue: false }
        );
      }
    }

    // Pattern: "latch" or "stay on"
    if (promptLower.includes('latch') || promptLower.includes('stay on') || promptLower.includes('remain on')) {
      for (const output of outputs) {
        const stateVar = this.symbols.getOutputStateVar(output, 'latched');
        this.graph.createStateNode(
          this.symbols.getStateNodeId(output, 'latch'),
          stateVar,
          `${stateVar} = true`,
          { type: 'bool', initialValue: false }
        );
      }
    }
  }

  /**
   * Enhance action with timing information
   */
  addTimingToAction(actionId, durationMs) {
    const action = this.graph.nodes.get(actionId);
    if (!action) return;

    action.config.duration = durationMs;
    action.config.autoOff = true;
    action.metadata.safety.requiresState = true;
  }

  /**
   * Add debouncing to a condition
   */
  addDebounceToCondition(conditionId, debounceMs) {
    const condition = this.graph.nodes.get(conditionId);
    if (!condition) return;

    // Wrap condition expression with debounce logic
    const originalExpr = condition.config.expression;
    condition.config.expression = `debounced_${conditionId}`;
    condition.metadata.debounce = debounceMs;
  }

  /**
   * Get graph summary
   */
  getSummary() {
    return {
      nodes: this.graph.nodes.size,
      conditions: Array.from(this.graph.nodes.values()).filter(n => n.type === 'condition').length,
      actions: Array.from(this.graph.nodes.values()).filter(n => n.type === 'action').length,
      stateVariables: this.graph.getStateVariables().length,
      triggers: this.graph.triggers.length,
      timing: this.graph.getTimingRequirements().length
    };
  }
}

module.exports = ActionGraphBuilder;
