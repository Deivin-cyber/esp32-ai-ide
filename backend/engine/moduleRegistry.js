/**
 * ModuleRegistry - Maps condition variables to hardware modules from components.json
 */

const CPP_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return',
  'true', 'false', 'bool', 'int', 'float', 'double', 'long', 'unsigned', 'const',
  'void', 'char', 'short', 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'and', 'or', 'not',
  'millis', 'delay', 'digitalWrite', 'digitalRead', 'analogRead', 'Serial', 'pinMode',
  'println', 'print', 'begin', 'WiFi', 'WL_CONNECTED',
]);

class ModuleRegistry {
  constructor(componentsDb) {
    this.components = componentsDb.components || [];
    this.moduleById = new Map(this.components.map((c) => [c.id, c]));
    this.varToModule = new Map();
    this._indexProvidedVariables();
  }

  _indexProvidedVariables() {
    for (const comp of this.components) {
      const explicit = comp.providedVariables || [];
      explicit.forEach((name) => this.varToModule.set(name, comp.id));

      if (comp.globalVars) {
        this._parseGlobalVarNames(comp.globalVars).forEach((name) => {
          if (!this.varToModule.has(name)) {
            this.varToModule.set(name, comp.id);
          }
        });
      }
    }
  }

  _parseGlobalVarNames(globalVars) {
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

  getComponent(id) {
    return this.moduleById.get(id) || null;
  }

  extractIdentifiers(expression) {
    if (!expression || typeof expression !== 'string') return [];
    const ids = expression.match(/\b([a-zA-Z_][a-zA-Z0-9_]*)\b/g) || [];
    return [...new Set(ids)];
  }

  getModuleForVariable(varName) {
    return this.varToModule.get(varName) || null;
  }

  /**
   * Resolve all modules required by conditions, explicit sensors, and I/O lists.
   */
  resolveModules(intentPlan, inputs = [], outputs = []) {
    const moduleIds = new Set([...inputs, ...outputs]);
    const conditionIds = new Set();
    const referencedVariables = new Set();
    const variableToModule = {};

    (intentPlan.conditionGraph || []).forEach((node) => {
      conditionIds.add(node.id);
      if (node.sensor) moduleIds.add(node.sensor);

      this.extractIdentifiers(node.expression).forEach((id) => {
        if (conditionIds.has(id)) return;
        if (CPP_KEYWORDS.has(id)) return;

        referencedVariables.add(id);
        const mod = this.getModuleForVariable(id);
        if (mod) {
          moduleIds.add(mod);
          variableToModule[id] = mod;
        }
      });
    });

    (intentPlan.compoundConditions || []).forEach((compound) => {
      conditionIds.add(compound.id);
      this.extractIdentifiers(compound.expression).forEach((id) => {
        if (conditionIds.has(id)) return;
        if (CPP_KEYWORDS.has(id)) return;
        referencedVariables.add(id);
        const mod = this.getModuleForVariable(id);
        if (mod) {
          moduleIds.add(mod);
          variableToModule[id] = mod;
        }
      });
    });

    (intentPlan.generatedExpressions || []).forEach((expr) => {
      this.extractIdentifiers(expr).forEach((id) => {
        if (conditionIds.has(id)) return;
        if (CPP_KEYWORDS.has(id)) return;
        referencedVariables.add(id);
        const mod = this.getModuleForVariable(id);
        if (mod) {
          moduleIds.add(mod);
          variableToModule[id] = mod;
        }
      });
    });

    const resolvedInputs = [];
    const resolvedOutputs = [];

    for (const id of moduleIds) {
      const comp = this.getComponent(id);
      if (!comp) continue;
      if (comp.type === 'input' && !resolvedInputs.includes(id)) resolvedInputs.push(id);
      if (comp.type === 'output' && !resolvedOutputs.includes(id)) resolvedOutputs.push(id);
    }

    return {
      modules: [...moduleIds],
      inputs: resolvedInputs,
      outputs: resolvedOutputs,
      referencedVariables: [...referencedVariables],
      variableToModule,
      includedModules: [...moduleIds].filter((id) => this.moduleById.has(id)),
    };
  }

  getDeclaredVariables(moduleIds, gpioAllocations = {}) {
    const declared = new Set();
    for (const id of moduleIds) {
      const comp = this.getComponent(id);
      if (!comp) continue;

      let globalVarsStr = comp.globalVars || '';
      const allocation = gpioAllocations[id];
      if (allocation) {
        globalVarsStr = globalVarsStr.replace(/PIN\s*=\s*\d+/g, `PIN = ${allocation.pin}`);
      }

      this._parseGlobalVarNames(globalVarsStr).forEach((n) => declared.add(n));
      (comp.providedVariables || []).forEach((n) => declared.add(n));
    }
    return declared;
  }

  buildDiagnostics(intentPlan, resolution) {
    const conditionIds = new Set([
      ...(intentPlan.conditionGraph || []).map((n) => n.id),
      ...(intentPlan.compoundConditions || []).map((n) => n.id),
    ]);

    const missingReferences = [];
    for (const varName of resolution.referencedVariables) {
      if (conditionIds.has(varName)) continue;
      if (!resolution.variableToModule[varName]) {
        missingReferences.push(varName);
      }
    }

    return {
      includedModules: resolution.includedModules,
      inputs: resolution.inputs,
      outputs: resolution.outputs,
      referencedVariables: resolution.referencedVariables,
      variableToModule: resolution.variableToModule,
      conditionDependencies: (intentPlan.conditionGraph || []).map((n) => ({
        id: n.id,
        expression: n.expression,
        sensor: n.sensor || null,
      })),
      missingReferences,
    };
  }
}

module.exports = ModuleRegistry;
