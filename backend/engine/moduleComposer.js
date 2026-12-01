/**
 * ModuleComposer - Injects component globals, setup, and loop code into generated firmware
 */

class ModuleComposer {
  constructor(componentsDb) {
    this.components = componentsDb.components || [];
    this.moduleById = new Map(this.components.map((c) => [c.id, c]));
  }

  /**
   * Compose firmware fragments for a set of module IDs.
   * @param {string[]} moduleIds
   * @param {object} options
   * @param {object} options.gpioAllocations
   * @param {string[]} options.validationConflicts - fatal conflict owners to skip
   */
  compose(moduleIds, { gpioAllocations = {}, validationConflicts = [], boardProfile = null } = {}) {
    if (boardProfile) {
      console.log(`[ModuleComposer] Board profile: ${boardProfile.name || boardProfile.id}`);
    }
    const includes = [];
    const globals = [];
    const setup = [];
    const loop = [];
    const composedModuleIds = [];

    const fatalOwners = new Set();
    (validationConflicts || [])
      .filter((c) => c.severity === 'fatal')
      .forEach((c) => (c.owners || []).forEach((o) => fatalOwners.add(o)));

    for (const moduleId of moduleIds) {
      const comp = this.moduleById.get(moduleId);
      if (!comp) continue;
      if (fatalOwners.has(moduleId)) {
        console.warn(`[ModuleComposer] Skipping ${moduleId} due to fatal GPIO conflict`);
        continue;
      }

      composedModuleIds.push(moduleId);

      if (comp.libraries) {
        comp.libraries.forEach((lib) => {
          const inc = lib.startsWith('#include') ? lib : `#include ${lib}`;
          if (!includes.includes(inc)) includes.push(inc);
        });
      }

      let globalVarsStr = comp.globalVars || '';
      const allocation = gpioAllocations[moduleId];
      if (allocation && globalVarsStr) {
        globalVarsStr = globalVarsStr.replace(/PIN\s*=\s*\d+/g, `PIN = ${allocation.pin}`);
        globalVarsStr = globalVarsStr.replace(/(#define[ \t]+\w*PIN[ \t]+)\d+\b/g, (_, declaration) => declaration + allocation.pin);
      }
      if (globalVarsStr) globals.push(`// --- ${comp.name} (${moduleId}) ---`, globalVarsStr);

      if (comp.setupCode) setup.push(`// ${moduleId} setup`, comp.setupCode);

      if (comp.loopCode) loop.push(`// ${moduleId} read/update`, comp.loopCode);
    }

    return {
      includes,
      globals,
      setup,
      loop,
      composedModuleIds,
    };
  }
}

module.exports = ModuleComposer;
