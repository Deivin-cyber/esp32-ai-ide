/**
 * SymbolRegistry - Single canonical source for orchestration identifiers.
 *
 * Pin symbols are derived from components.json globalVars (e.g. BUZZER_PIN).
 * All layers MUST resolve pins through getPinSymbol(componentId).
 */

const CPP_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return',
  'true', 'false', 'bool', 'int', 'float', 'double', 'long', 'unsigned', 'const',
  'void', 'char', 'short', 'static', 'boolean',
  'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'boolean', 'and', 'or', 'not',
  'millis', 'delay', 'digitalWrite', 'digitalRead', 'analogRead', 'Serial', 'pinMode',
  'println', 'print', 'begin', 'WiFi', 'WL_CONNECTED', 'setup', 'loop', 'millis',
  'DHT', 'DHT11', 'F', 'WL_CONNECTED',
]);

class SymbolRegistry {
  constructor(componentsDb) {
    this.components = componentsDb.components || [];
    this.moduleById = new Map(this.components.map((c) => [c.id, c]));
    /** @type {Map<string, string>} componentId -> canonical pin symbol */
    this.pinSymbolByComponent = new Map();
    /** @type {Map<string, string>} pin symbol -> componentId */
    this.componentByPinSymbol = new Map();
    /** @type {Map<string, string>} componentId -> primary state variable */
    this.stateSymbolByComponent = new Map();
    /** @type {Map<string, string>} state/pin variable -> componentId */
    this.varToModule = new Map();

    this._indexSymbols();
  }

  _indexSymbols() {
    for (const comp of this.components) {
      const pinSymbol = this._extractPinSymbolFromGlobals(comp.globalVars) || this._canonicalPinFallback(comp.id);
      this.pinSymbolByComponent.set(comp.id, pinSymbol);
      this.componentByPinSymbol.set(pinSymbol, comp.id);

      const stateSymbol = this._extractPrimaryStateSymbol(comp);
      if (stateSymbol) {
        this.stateSymbolByComponent.set(comp.id, stateSymbol);
      }

      (comp.providedVariables || []).forEach((v) => this.varToModule.set(v, comp.id));
      this.parseGlobalVarNames(comp.globalVars || '').forEach((v) => {
        if (!this.varToModule.has(v)) this.varToModule.set(v, comp.id);
      });
      if (pinSymbol) this.varToModule.set(pinSymbol, comp.id);
    }
  }

  _isTrackedOrchestrationSymbol(id, conditionIds) {
    if (conditionIds.has(id)) return true;
    if (/_PIN$/i.test(id)) return true;
    if (this.varToModule.has(id)) return true;
    return false;
  }

  _canonicalPinFallback(componentId) {
    return `${String(componentId).toUpperCase()}_PIN`;
  }

  _extractPinSymbolFromGlobals(globalVars) {
    if (!globalVars) return null;
    const pinDecl = globalVars.match(/const\s+int\s+(\w+)\s*=/);
    if (pinDecl) return pinDecl[1];
    const definePin = globalVars.match(/#define\s+(\w+PIN)\b/);
    if (definePin) return definePin[1];
    return null;
  }

  _extractPrimaryStateSymbol(comp) {
    const provided = comp.providedVariables || [];
    const fromProvided = provided.find((v) => !/_PIN$/i.test(v) && v !== 'DHTTYPE');
    if (fromProvided) return fromProvided;

    if (!comp.globalVars) return null;
    const names = this.parseGlobalVarNames(comp.globalVars);
    return names.find((n) => !/_PIN$/i.test(n) && n !== 'DHTTYPE') || null;
  }

  parseGlobalVarNames(globalVars) {
    const names = [];
    const declRegex = /(?:^|\n)\s*(?:const\s+)?(?:int|float|double|long|unsigned|bool|char)\s+(\w+)/g;
    const defineRegex = /#define\s+(\w+)/g;
    let m;
    while ((m = declRegex.exec(globalVars)) !== null) names.push(m[1]);
    while ((m = defineRegex.exec(globalVars)) !== null) names.push(m[1]);
    if (/DHT\s+(\w+)\s*\(/.test(globalVars)) {
      const dht = globalVars.match(/DHT\s+(\w+)\s*\(/);
      if (dht) names.push(dht[1]);
    }
    return names;
  }

  getComponent(componentId) {
    return this.moduleById.get(componentId) || null;
  }

  /** Canonical GPIO pin constant for a component (e.g. Buzzer -> BUZZER_PIN). */
  getPinSymbol(componentId) {
    if (!componentId) return null;
    if (this.pinSymbolByComponent.has(componentId)) {
      return this.pinSymbolByComponent.get(componentId);
    }
    return this._canonicalPinFallback(componentId);
  }

  /** Primary sensor state variable (e.g. MQ2 -> gasValue). */
  getStateSymbol(componentId) {
    return this.stateSymbolByComponent.get(componentId) || null;
  }

  /** Condition bool identifier (stable graph id). */
  getConditionSymbol(conditionId) {
    return conditionId;
  }

  /** Action graph node id for an output component. */
  getActionNodeId(componentId) {
    return `action_${String(componentId).toLowerCase()}`;
  }

  getDelayNodeId(componentId) {
    return `delay_${componentId}`;
  }

  getStateNodeId(componentId, suffix) {
    return `state_${componentId}_${suffix}`;
  }

  getOutputStateVar(componentId, suffix) {
    return `${String(componentId).toLowerCase()}_${suffix}`;
  }

  /**
   * Local prefix for timer/static vars in emitters (BUZZER_PIN -> buzzerPin).
   */
  getLocalPrefix(pinSymbol) {
    if (!pinSymbol) return 'pin';
    return pinSymbol.replace(/_PIN$/i, 'Pin').toLowerCase();
  }

  getTimerSymbol(pinSymbol, suffix = 'Timer') {
    return `${this.getLocalPrefix(pinSymbol)}${suffix}`;
  }

  isPinSymbol(identifier) {
    return this.componentByPinSymbol.has(identifier);
  }

  getComponentForPinSymbol(pinSymbol) {
    return this.componentByPinSymbol.get(pinSymbol) || null;
  }

  getAllPinSymbols() {
    return [...this.pinSymbolByComponent.values()];
  }

  getDeclaredSymbolsForModules(moduleIds, gpioAllocations = {}) {
    const declared = new Set();

    for (const moduleId of moduleIds) {
      const comp = this.getComponent(moduleId);
      if (!comp) continue;

      let globalVarsStr = comp.globalVars || '';
      const allocation = gpioAllocations[moduleId];
      if (allocation && globalVarsStr) {
        globalVarsStr = globalVarsStr.replace(/PIN\s*=\s*\d+/g, `PIN = ${allocation.pin}`);
      }

      this.parseGlobalVarNames(globalVarsStr).forEach((n) => declared.add(n));
      (comp.providedVariables || []).forEach((n) => declared.add(n));

      const pin = this.getPinSymbol(moduleId);
      if (pin) declared.add(pin);
    }

    return declared;
  }

  _stripCommentsAndStrings(text) {
    return text
      .replace(/^\s*#.*$/gm, '')
      .replace(/\/\/.*$/gm, '')
      .replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/"(?:\\.|[^"\\])*"/g, '""')
      .replace(/'(?:\\.|[^'\\])*'/g, "''");
  }

  extractIdentifiers(text) {
    if (!text || typeof text !== 'string') return [];
    const codeOnly = this._stripCommentsAndStrings(text);
    return [...new Set(codeOnly.match(/\b([a-zA-Z_][a-zA-Z0-9_]*)\b/g) || [])];
  }

  /**
   * Validate that all identifiers in source resolve to declared symbols.
   */
  validateSourceReferences(sourceCode, declaredSymbols, { conditionIds = [] } = {}) {
    const declared = new Set(declaredSymbols);
    const conditionIdSet = new Set(conditionIds);
    conditionIdSet.forEach((id) => declared.add(id));

    const referenced = this.extractIdentifiers(sourceCode);
    const generatedSymbols = [...declared];
    const referencedSymbols = [];
    const unresolvedSymbols = [];
    const malformedPinSymbols = [];

    const declaredPins = new Set(this.getAllPinSymbols().filter((p) => declared.has(p)));

    for (const id of referenced) {
      if (CPP_KEYWORDS.has(id)) continue;
      if (/^action_/i.test(id)) continue;
      if (/^delay_/i.test(id)) continue;
      if (/^state_/i.test(id)) continue;
      if (/^trigger_/i.test(id)) continue;
      if (/^pulseStarted_/i.test(id)) continue;
      if (/^blinkStarted_/i.test(id)) continue;
      if (/^beepStarted_/i.test(id)) continue;
      if (/^activated_/i.test(id)) continue;

      if (!this._isTrackedOrchestrationSymbol(id, conditionIdSet)) continue;

      referencedSymbols.push(id);

      if (declared.has(id)) continue;

      if (/_PIN$/i.test(id) && !declared.has(id)) {
        for (const [compId, canonical] of this.pinSymbolByComponent) {
          if (id === `${compId}_PIN` && canonical !== id && declared.has(canonical)) {
            malformedPinSymbols.push({ used: id, expected: canonical, componentId: compId });
            unresolvedSymbols.push(id);
            break;
          }
        }
        if (malformedPinSymbols.some((m) => m.used === id)) continue;
      }

      unresolvedSymbols.push(id);
    }

    return {
      valid: unresolvedSymbols.length === 0 && malformedPinSymbols.length === 0,
      generatedSymbols,
      referencedSymbols: [...new Set(referencedSymbols)],
      unresolvedSymbols: [...new Set(unresolvedSymbols)],
      malformedPinSymbols,
    };
  }

  buildDiagnostics(intentPlan, {
    moduleIds = [],
    gpioAllocations = {},
    sourceCode = null,
    generatedCode = null,
    boardProfile = null,
    boardDiagnostics = null,
  } = {}) {
    const pinSymbols = {};
    const stateSymbols = {};
    for (const id of moduleIds) {
      pinSymbols[id] = this.getPinSymbol(id);
      const state = this.getStateSymbol(id);
      if (state) stateSymbols[id] = state;
    }

    const conditionSymbols = (intentPlan?.conditionGraph || []).map((n) => ({
      id: n.id,
      symbol: this.getConditionSymbol(n.id),
      expression: n.expression,
    }));

    const declared = this.getDeclaredSymbolsForModules(moduleIds, gpioAllocations);
    (intentPlan?.conditionGraph || []).forEach((n) => declared.add(n.id));
    (intentPlan?.compoundConditions || []).forEach((n) => declared.add(n.id));

    if (generatedCode?.globals) {
      const globalsText = Array.isArray(generatedCode.globals)
        ? generatedCode.globals.join('\n')
        : String(generatedCode.globals);
      this.parseGlobalVarNames(globalsText).forEach((n) => declared.add(n));
    }

    let referenceValidation = { valid: true, unresolvedSymbols: [], malformedPinSymbols: [] };
    if (sourceCode) {
      referenceValidation = this.validateSourceReferences(sourceCode, declared, {
        conditionIds: [
          ...(intentPlan?.conditionGraph || []).map((n) => n.id),
          ...(intentPlan?.compoundConditions || []).map((n) => n.id),
        ],
      });
    }

    return {
      pinSymbols,
      stateSymbols,
      conditionSymbols,
      declaredSymbols: [...declared],
      referenceValidation,
      boardProfile: boardProfile || intentPlan?.boardProfile || null,
      boardDiagnostics: boardDiagnostics || intentPlan?.boardDiagnostics || null,
    };
  }
}

module.exports = SymbolRegistry;
