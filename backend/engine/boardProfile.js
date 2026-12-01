/**
 * BoardProfile — board-aware hardware abstraction for GPIO validation & orchestration.
 */

const fs = require('fs');
const path = require('path');

class BoardProfile {
  constructor(definition) {
    this.definition = definition;
    this.id = definition.id;
    this.name = definition.name;
    this.chip = definition.chip;
    this.fqbn = definition.fqbn;
    this.gpio = definition.gpio || {};
    this.onboard = definition.onboard || {};
    this.uart = definition.uart || {};
    this.i2c = definition.i2c || {};
    this.spi = definition.spi || {};
    this.autoAssignPins = definition.autoAssignPins || [];
    this.availablePins = definition.availablePins || null;
    this.pinAliases = definition.pinAliases || {};
    this.unsupportedPeripherals = definition.unsupportedPeripherals || [];
    this.relaxedValidation = !!definition.relaxedValidation;
    this.adc2WifiConflict = definition.adc2WifiConflict !== false && this.chip === 'ESP32';
  }

  getSummary() {
    return {
      id: this.id,
      name: this.name,
      chip: this.chip,
      fqbn: this.fqbn,
      description: this.definition.description || '',
    };
  }

  getPinConstraints() {
    return {
      min: this.gpio.min ?? 0,
      max: this.gpio.max ?? 48,
      reserved: [...(this.gpio.reserved || [])],
      strapping: [...(this.gpio.strapping || [])],
      inputOnly: [...(this.gpio.inputOnly || [])],
      adc1: [...(this.gpio.adc1 || [])],
      adc2: [...(this.gpio.adc2 || [])],
      pwmCapable: [...(this.gpio.pwmCapable || [])],
      usb: [...(this.gpio.usb || [])],
      jtag: [...(this.gpio.jtag || [])],
      wifiSensitive: [...(this.gpio.wifiSensitive || [])],
    };
  }

  getAllReservedPins() {
    const c = this.getPinConstraints();
    return [...new Set([...c.reserved, ...c.strapping, ...c.usb, ...c.jtag])];
  }

  getUnavailablePins() {
    const c = this.getPinConstraints();
    const unavailable = new Set([...c.reserved, ...c.strapping, ...c.usb, ...c.jtag]);
    if (this.availablePins) {
      for (let p = c.min; p <= c.max; p++) {
        if (!this.availablePins.includes(p)) unavailable.add(p);
      }
    }
    return [...unavailable].sort((a, b) => a - b);
  }

  isValidPin(pin) {
    const c = this.getPinConstraints();
    return pin >= c.min && pin <= c.max;
  }

  isPinAvailable(pin) {
    if (!this.isValidPin(pin)) return false;
    if (this.availablePins && !this.availablePins.includes(pin)) return false;
    const unavailable = this.getAllReservedPins();
    if (unavailable.includes(pin)) return false;
    return true;
  }

  isCompatibleMode(pin, type) {
    const c = this.getPinConstraints();
    if (type === 'input' && c.inputOnly.includes(pin)) return true;
    if (type === 'output' && c.inputOnly.includes(pin)) return false;
    return true;
  }

  getPinCapabilities(pin) {
    const c = this.getPinConstraints();
    const types = [];
    if (c.adc1.includes(pin) || c.adc2.includes(pin)) types.push('ADC');
    if (c.pwmCapable.includes(pin)) types.push('PWM');
    if (c.inputOnly.includes(pin)) types.push('INPUT_ONLY');
    if (c.usb.includes(pin)) types.push('USB');
    if (c.jtag.includes(pin)) types.push('JTAG');
    if (c.strapping.includes(pin)) types.push('STRAPPING');
    return types;
  }

  getSafeAutoAssignPins(type) {
    const pins = this.autoAssignPins.length
      ? this.autoAssignPins
      : this._defaultSafePins();
    return pins.filter((pin) => this.isPinAvailable(pin) && this.isCompatibleMode(pin, type));
  }

  _defaultSafePins() {
    const c = this.getPinConstraints();
    const pins = [];
    for (let i = c.min; i <= c.max; i++) {
      if (this.isPinAvailable(i) && !c.inputOnly.includes(i)) pins.push(i);
    }
    return pins;
  }

  validatePinUsage(pin, type, context = {}) {
    const warnings = [];
    const errors = [];
    const c = this.getPinConstraints();

    if (!this.isValidPin(pin)) {
      errors.push({
        type: 'invalid_board_pin',
        severity: 'fatal',
        pin: `GPIO${pin}`,
        message: `GPIO${pin} is outside valid range for ${this.name} (${c.min}-${c.max})`,
      });
      return { warnings, errors };
    }

    if (this.availablePins && !this.availablePins.includes(pin)) {
      errors.push({
        type: 'unexposed_board_pin',
        severity: 'fatal',
        pin: `GPIO${pin}`,
        message: `GPIO ${pin} is not exposed on ${this.name}. Select a different GPIO.`,
      });
      return { warnings, errors };
    }

    if (c.strapping.includes(pin)) {
      const sev = this.relaxedValidation ? 'warning' : 'fatal';
      (sev === 'fatal' ? errors : warnings).push({
        type: 'strapping_pin',
        severity: sev,
        pin: `GPIO${pin}`,
        message: `GPIO${pin} is a strapping pin on ${this.name}`,
      });
    }

    if (c.reserved.includes(pin) && !c.strapping.includes(pin)) {
      const sev = this.relaxedValidation ? 'warning' : 'fatal';
      (sev === 'fatal' ? errors : warnings).push({
        type: 'reserved_pin',
        severity: sev,
        pin: `GPIO${pin}`,
        message: `GPIO${pin} is reserved on ${this.name}`,
      });
    }

    if (c.usb.includes(pin)) {
      warnings.push({
        type: 'usb_pin_collision',
        severity: 'warning',
        pin: `GPIO${pin}`,
        message: `GPIO${pin} is used by USB on ${this.name}`,
      });
    }

    if (c.jtag.includes(pin)) {
      warnings.push({
        type: 'jtag_pin_collision',
        severity: 'warning',
        pin: `GPIO${pin}`,
        message: `GPIO${pin} is used by JTAG on ${this.name}`,
      });
    }

    if (!this.isCompatibleMode(pin, type)) {
      errors.push({
        type: 'mode_violation',
        severity: 'fatal',
        pin: `GPIO${pin}`,
        message: `GPIO${pin} cannot be used as ${type} on ${this.name}`,
      });
    }

    if (type === 'output' && !c.pwmCapable.includes(pin) && context.requiresPwm) {
      warnings.push({
        type: 'pwm_unavailable',
        severity: 'warning',
        pin: `GPIO${pin}`,
        message: `GPIO${pin} may not support hardware PWM on ${this.name}`,
      });
    }

    if (context.usesWifi && c.adc2.includes(pin) && this.adc2WifiConflict) {
      warnings.push({
        type: 'adc2_wifi_conflict',
        severity: 'warning',
        pin: `GPIO${pin}`,
        message: `GPIO${pin} is ADC2 — reading may fail when WiFi is active on ${this.chip}`,
      });
    }

    if (context.usesWifi && c.wifiSensitive.includes(pin)) {
      warnings.push({
        type: 'wifi_sensitive_pin',
        severity: 'warning',
        pin: `GPIO${pin}`,
        message: `GPIO${pin} is sensitive when WiFi/BT is enabled on ${this.name}`,
      });
    }

    Object.entries(this.onboard).forEach(([key, info]) => {
      if (info.pin === pin) {
        warnings.push({
          type: 'onboard_peripheral_collision',
          severity: 'warning',
          pin: `GPIO${pin}`,
          message: `GPIO${pin} is used by onboard ${key} (${info.label || key})`,
        });
      }
    });

    return { warnings, errors };
  }

  validateFeatures(features = [], resolvedModules = []) {
    const warnings = [];
    const errors = [];

    for (const peripheral of this.unsupportedPeripherals) {
      if (features.includes(peripheral) || resolvedModules.includes(peripheral)) {
        errors.push({
          type: 'unsupported_peripheral',
          severity: 'fatal',
          message: `${peripheral} is not supported on ${this.name}`,
        });
      }
    }

    if (features.includes('WiFi') && this.chip === 'ESP32') {
      warnings.push({
        type: 'adc2_wifi_board_note',
        severity: 'warning',
        message: `${this.name}: avoid ADC2 pins (GPIO0,2,4,12-15,25-27) when using WiFi`,
      });
    }

    return { warnings, errors };
  }
}

class BoardProfileRegistry {
  constructor(dbPath) {
    const resolved = dbPath || path.join(__dirname, '../db/boardProfiles.json');
    this.db = JSON.parse(fs.readFileSync(resolved, 'utf8'));
    this.profiles = new Map();
    for (const def of this.db.profiles || []) {
      this.profiles.set(def.id, new BoardProfile(def));
    }
    this.defaultProfileId = this.db.defaultProfileId || 'esp32-s3-devkit';
  }

  listProfiles() {
    return [...this.profiles.values()].map((p) => ({
      ...p.getSummary(),
      description: p.definition.description,
    }));
  }

  getProfile(profileId) {
    const id = profileId || this.defaultProfileId;
    const profile = this.profiles.get(id);
    if (!profile) {
      throw new Error(`Unknown board profile: ${id}`);
    }
    return profile;
  }

  getDefaultProfile() {
    return this.getProfile(this.defaultProfileId);
  }

  buildDiagnostics(profile, { allocations = {}, conflicts = [], warnings = [], features = [], resolvedModules = [] } = {}) {
    const unavailablePins = profile.getUnavailablePins();
    const reservedResources = profile.getAllReservedPins();
    const onboard = Object.entries(profile.onboard).map(([key, info]) => ({
      id: key,
      pin: info.pin,
      label: info.label || key,
    }));

    return {
      boardProfile: profile.getSummary(),
      reservedResources,
      unavailablePins,
      onboardPeripherals: onboard,
      uart: profile.uart,
      i2c: profile.i2c,
      spi: profile.spi,
      pinAliases: profile.pinAliases,
      allocations,
      conflictCount: conflicts.filter((c) => c.severity === 'fatal').length,
      warningCount: warnings.length,
      capabilityWarnings: warnings,
      features,
      resolvedModules,
    };
  }
}

module.exports = { BoardProfile, BoardProfileRegistry };
