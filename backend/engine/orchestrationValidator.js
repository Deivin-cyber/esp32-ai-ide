/**
 * OrchestrationValidator - Pre-compile dependency and variable checks
 */

const CPP_KEYWORDS = new Set([
  'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'return',
  'true', 'false', 'bool', 'int', 'float', 'double', 'long', 'unsigned', 'const',
  'void', 'char', 'short', 'HIGH', 'LOW', 'INPUT', 'OUTPUT',
  'millis', 'delay', 'digitalWrite', 'digitalRead', 'analogRead', 'Serial', 'pinMode',
]);

class OrchestrationValidator {
  constructor(moduleRegistry, symbolRegistry) {
    this.registry = moduleRegistry;
    this.symbols = symbolRegistry;
  }

  /**
   * Validate that all condition expressions only reference declared variables or condition ids.
   */
  validate(intentPlan, { moduleIds = [], gpioAllocations = {}, generatedCode = null, sourceCode = null } = {}) {
    const issues = [];
    const conditionIds = new Set([
      ...(intentPlan.conditionGraph || []).map((n) => n.id),
      ...(intentPlan.compoundConditions || []).map((n) => n.id),
    ]);

    const declared = this.registry.getDeclaredVariables(moduleIds, gpioAllocations);
    conditionIds.forEach((id) => declared.add(id));

    if (generatedCode?.globals) {
      const globalsText = Array.isArray(generatedCode.globals)
        ? generatedCode.globals.join('\n')
        : String(generatedCode.globals);
      this.registry._parseGlobalVarNames(globalsText).forEach((n) => declared.add(n));
      (globalsText.match(/\b(bool|int|float|unsigned long)\s+(\w+)/g) || []).forEach((m) => {
        const name = m.split(/\s+/).pop();
        if (name) declared.add(name);
      });
    }

    const expressions = [];
    (intentPlan.conditionGraph || []).forEach((n) => {
      expressions.push({ source: `condition:${n.id}`, expression: n.expression, sensor: n.sensor });
    });
    (intentPlan.compoundConditions || []).forEach((n) => {
      expressions.push({ source: `compound:${n.id}`, expression: n.expression });
    });

    const missingVariables = new Set();
    const missingModules = new Set();

    for (const { source, expression, sensor } of expressions) {
      if (!expression) continue;

      const ids = this.registry.extractIdentifiers(expression);
      for (const id of ids) {
        if (CPP_KEYWORDS.has(id)) continue;
        if (conditionIds.has(id)) continue;
        if (declared.has(id)) continue;

        missingVariables.add(id);
        const mod = this.registry.getModuleForVariable(id);
        if (mod && !moduleIds.includes(mod)) {
          missingModules.add(mod);
        }
        issues.push({
          severity: 'fatal',
          errorType: 'MISSING_VARIABLE',
          message: `Undefined variable '${id}' in ${source}`,
          variable: id,
          source,
          requiredModule: mod || null,
        });
      }

      if (sensor && !moduleIds.includes(sensor)) {
        missingModules.add(sensor);
        issues.push({
          severity: 'fatal',
          errorType: 'MISSING_MODULE',
          message: `Condition ${source} requires sensor module '${sensor}' but it was not composed`,
          module: sensor,
          source,
        });
      }
    }

    let symbolValidation = null;
    if (this.symbols && sourceCode) {
      symbolValidation = this.symbols.validateSourceReferences(sourceCode, declared, {
        conditionIds: [...conditionIds],
      });
      if (!symbolValidation.valid) {
        symbolValidation.malformedPinSymbols.forEach(({ used, expected, componentId }) => {
          issues.push({
            severity: 'fatal',
            errorType: 'MALFORMED_PIN_SYMBOL',
            message: `Non-canonical pin symbol '${used}' — use '${expected}' (${componentId})`,
            variable: used,
            expected,
            componentId,
          });
        });
        symbolValidation.unresolvedSymbols.forEach((sym) => {
          if (symbolValidation.malformedPinSymbols.some((m) => m.used === sym)) return;
          issues.push({
            severity: 'fatal',
            errorType: 'UNRESOLVED_SYMBOL',
            message: `Unresolved symbol '${sym}' in generated firmware`,
            variable: sym,
          });
        });
      }
    }

    const valid = issues.filter((i) => i.severity === 'fatal').length === 0;

    return {
      valid,
      issues,
      missingVariables: [...missingVariables],
      missingModules: [...missingModules],
      declaredVariables: [...declared],
      symbolValidation,
    };
  }
}

module.exports = OrchestrationValidator;
