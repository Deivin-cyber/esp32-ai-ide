const fs = require('fs');
const path = require('path');
const { BoardProfileRegistry } = require('./boardProfile');

class ResourceLedger {
  constructor() {
    this.dbPath = path.join(__dirname, '../db/components.json');
    this.componentsDb = JSON.parse(fs.readFileSync(this.dbPath, 'utf8'));
    this.boardProfileRegistry = new BoardProfileRegistry();

    this.allocations = new Map();
    this.conflicts = [];
    this.warnings = [];
    this.policyMode = 'prototype';
    this.boardProfile = null;
  }

  /**
   * Allocate GPIO resources for components (board-aware).
   * @param {Array} componentIds
   * @param {Object} options - { policyMode, pinAssignments, boardProfile, boardProfileId, features }
   */
  allocateResources(componentIds, options = {}) {
    this.policyMode = options.policyMode || 'prototype';
    this.allocations.clear();
    this.conflicts = [];
    this.warnings = [];

    this.boardProfile =
      options.boardProfile ||
      this.boardProfileRegistry.getProfile(options.boardProfileId);

    const profile = this.boardProfile;
    const constraints = profile.getPinConstraints();
    const features = options.features || [];

    const featureValidation = profile.validateFeatures(features, componentIds);
    this._mergeIssues(featureValidation.errors, this.conflicts);
    this._mergeIssues(featureValidation.warnings, this.warnings);

    const allocations = {};

    const orderedIds = options.useBoardDefaults
      ? [...componentIds.filter(id => options.pinAssignments?.[id] !== undefined), ...componentIds.filter(id => options.pinAssignments?.[id] === undefined)]
      : componentIds;
    for (const componentId of orderedIds) {
      const component = this.componentsDb.components.find((c) => c.id === componentId);
      if (!component) continue;

      let pin = options.pinAssignments?.[componentId];
      if (pin === undefined && !options.useBoardDefaults) {
        pin = this.extractPinFromComponent(component);
        if (profile.availablePins && !profile.availablePins.includes(pin)) pin = undefined;
      }

      const context = {
        usesWifi: features.includes('WiFi'),
        requiresPwm: component.type === 'output' && /LED|Buzzer|Relay/.test(componentId),
      };

      if (pin !== null && pin !== undefined) {
        const allocation = this.allocatePin(componentId, pin, component.type, context);
        if (allocation) allocations[componentId] = allocation;
      } else if (this.policyMode === 'prototype') {
        const autoAllocation = this.autoAssignPin(componentId, component.type, context);
        if (autoAllocation) allocations[componentId] = autoAllocation;
      } else {
        this.addConflict({
          type: 'missing_pin_assignment',
          severity: 'fatal',
          pin: null,
          owners: [componentId],
          message: `No pin assigned for ${componentId} in strict mode`,
        });
      }
    }

    const boardDiagnostics = this.boardProfileRegistry.buildDiagnostics(profile, {
      allocations,
      conflicts: this.conflicts,
      warnings: this.warnings,
      features,
      resolvedModules: componentIds,
    });

    return {
      allocations,
      conflicts: this.conflicts,
      warnings: this.warnings,
      reservedPins: profile.getAllReservedPins(),
      unavailablePins: profile.getUnavailablePins(),
      policyMode: this.policyMode,
      boardProfile: profile.getSummary(),
      boardDiagnostics,
      pinConstraints: constraints,
    };
  }

  _mergeIssues(issues, target) {
    for (const issue of issues || []) {
      target.push(issue);
    }
  }

  extractPinFromComponent(component) {
    const pinMatch = component.globalVars?.match(/PIN\s*=\s*(\d+)/);
    return pinMatch ? parseInt(pinMatch[1], 10) : null;
  }

  allocatePin(componentId, pin, type, context = {}) {
    const profile = this.boardProfile;
    const pinNum = typeof pin === 'number' ? pin : parseInt(pin, 10);

    if (!profile.isValidPin(pinNum)) {
      this.addConflict({
        type: 'invalid_pin',
        severity: 'fatal',
        pin: `GPIO${pinNum}`,
        owners: [componentId],
        boardProfileId: profile.id,
        message: `GPIO${pinNum} is not available on ${profile.name}`,
      });
      return null;
    }

    const validation = profile.validatePinUsage(pinNum, type, context);
    this._mergeIssues(validation.errors, this.conflicts);
    this._mergeIssues(validation.warnings, this.warnings);

    if (validation.errors.length > 0 && !profile.relaxedValidation) {
      return null;
    }

    if (!profile.isPinAvailable(pinNum) && !profile.relaxedValidation) {
      const alreadyFatal = this.conflicts.some(
        (c) => c.pin === `GPIO${pinNum}` && c.severity === 'fatal'
      );
      if (!alreadyFatal) {
        this.addConflict({
          type: 'reserved_pin',
          severity: 'fatal',
          pin: `GPIO${pinNum}`,
          owners: [componentId],
          boardProfileId: profile.id,
          message: `GPIO${pinNum} is reserved/unavailable on ${profile.name}`,
        });
      }
      return null;
    }

    if (!profile.isCompatibleMode(pinNum, type)) {
      this.addConflict({
        type: 'mode_violation',
        severity: 'fatal',
        pin: `GPIO${pinNum}`,
        owners: [componentId],
        boardProfileId: profile.id,
        message: `GPIO${pinNum} cannot be used as ${type} on ${profile.name}`,
      });
      return null;
    }

    if (this.allocations.has(pinNum)) {
      const existing = this.allocations.get(pinNum);
      this.addConflict({
        type: 'duplicate_assignment',
        severity: 'fatal',
        pin: `GPIO${pinNum}`,
        owners: [existing.componentId, componentId],
        boardProfileId: profile.id,
        message: `GPIO${pinNum} is already assigned to ${existing.componentId}`,
      });
      return null;
    }

    const allocation = {
      pin: pinNum,
      componentId,
      mode: type,
      type: profile.getPinCapabilities(pinNum),
      boardProfileId: profile.id,
    };

    this.allocations.set(pinNum, allocation);
    return allocation;
  }

  addConflict(conflict) {
    this.conflicts.push(conflict);
  }

  hasFatalConflicts() {
    return this.conflicts.some((c) => c.severity === 'fatal');
  }

  autoAssignPin(componentId, type, context = {}) {
    const profile = this.boardProfile;
    const safePins = profile.getSafeAutoAssignPins(type);
    const eligiblePins = safePins.filter(pin => !profile.validatePinUsage(pin, type, context).errors.length);
    const preferredPins = eligiblePins.filter(pin => {
      const validation = profile.validatePinUsage(pin, type, context);
      return !validation.errors.length && !validation.warnings.length;
    });

    for (const pin of new Set([...preferredPins, ...eligiblePins])) {
      if (!this.allocations.has(pin)) {
        const allocation = this.allocatePin(componentId, pin, type, context);
        if (allocation) return allocation;
      }
    }

    this.addConflict({
      type: 'no_available_pins',
      severity: 'fatal',
      pin: null,
      owners: [componentId],
      boardProfileId: profile.id,
      message: `No available safe pins for ${componentId} on ${profile.name}`,
    });
    return null;
  }
}

module.exports = new ResourceLedger();
