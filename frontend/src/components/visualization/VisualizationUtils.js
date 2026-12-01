/**
 * VisualizationUtils.js
 * Shared utilities for orchestration visualization
 * - Pin layout calculations
 * - Pin state classification
 * - Color/styling mappings
 * - Data transformation helpers
 */

// ESP32-S3 DevKit physical pin layout (48 GPIO pins)
const ESP32_S3_LAYOUT = {
  rows: 2,
  pinsPerRow: 24,
  pins: [
    // Top row (left side to right)
    { num: 0, row: 0, col: 0, type: 'strapping', label: 'GPIO0' },
    { num: 1, row: 0, col: 1, type: 'gpio', label: 'GPIO1' },
    { num: 2, row: 0, col: 2, type: 'gpio', label: 'GPIO2' },
    { num: 3, row: 0, col: 3, type: 'strapping', label: 'GPIO3' },
    { num: 4, row: 0, col: 4, type: 'gpio', label: 'GPIO4' },
    { num: 5, row: 0, col: 5, type: 'gpio', label: 'GPIO5' },
    { num: 6, row: 0, col: 6, type: 'gpio', label: 'GPIO6' },
    { num: 7, row: 0, col: 7, type: 'gpio', label: 'GPIO7' },
    { num: 8, row: 0, col: 8, type: 'gpio', label: 'GPIO8' },
    { num: 9, row: 0, col: 9, type: 'gpio', label: 'GPIO9' },
    { num: 10, row: 0, col: 10, type: 'gpio', label: 'GPIO10' },
    { num: 11, row: 0, col: 11, type: 'gpio', label: 'GPIO11' },
    { num: 12, row: 0, col: 12, type: 'gpio', label: 'GPIO12' },
    { num: 13, row: 0, col: 13, type: 'gpio', label: 'GPIO13' },
    { num: 14, row: 0, col: 14, type: 'gpio', label: 'GPIO14' },
    { num: 15, row: 0, col: 15, type: 'gpio', label: 'GPIO15' },
    { num: 16, row: 0, col: 16, type: 'gpio', label: 'GPIO16' },
    { num: 17, row: 0, col: 17, type: 'gpio', label: 'GPIO17' },
    { num: 18, row: 0, col: 18, type: 'gpio', label: 'GPIO18' },
    { num: 19, row: 0, col: 19, type: 'usb', label: 'GPIO19' },
    { num: 20, row: 0, col: 20, type: 'usb', label: 'GPIO20' },
    { num: 21, row: 0, col: 21, type: 'gpio', label: 'GPIO21' },
    { num: 22, row: 0, col: 22, type: 'gpio', label: 'GPIO22' },
    { num: 23, row: 0, col: 23, type: 'gpio', label: 'GPIO23' },
    // Bottom row (right to left for realistic board layout)
    { num: 47, row: 1, col: 23, type: 'gpio', label: 'GPIO47' },
    { num: 48, row: 1, col: 22, type: 'gpio', label: 'GPIO48' },
    { num: 46, row: 1, col: 21, type: 'strapping', label: 'GPIO46' },
    { num: 45, row: 1, col: 20, type: 'strapping', label: 'GPIO45' },
    { num: 44, row: 1, col: 19, type: 'uart', label: 'GPIO44' },
    { num: 43, row: 1, col: 18, type: 'uart', label: 'GPIO43' },
    { num: 42, row: 1, col: 17, type: 'jtag', label: 'GPIO42' },
    { num: 41, row: 1, col: 16, type: 'jtag', label: 'GPIO41' },
    { num: 40, row: 1, col: 15, type: 'jtag', label: 'GPIO40' },
    { num: 39, row: 1, col: 14, type: 'jtag', label: 'GPIO39' },
    { num: 38, row: 1, col: 13, type: 'inputOnly', label: 'GPIO38' },
    { num: 37, row: 1, col: 12, type: 'inputOnly', label: 'GPIO37' },
    { num: 36, row: 1, col: 11, type: 'inputOnly', label: 'GPIO36' },
    { num: 35, row: 1, col: 10, type: 'inputOnly', label: 'GPIO35' },
    { num: 34, row: 1, col: 9, type: 'inputOnly', label: 'GPIO34' },
    { num: 33, row: 1, col: 8, type: 'gpio', label: 'GPIO33' },
    { num: 32, row: 1, col: 7, type: 'gpio', label: 'GPIO32' },
    { num: 31, row: 1, col: 6, type: 'reserved', label: 'GPIO31' },
    { num: 30, row: 1, col: 5, type: 'reserved', label: 'GPIO30' },
    { num: 29, row: 1, col: 4, type: 'reserved', label: 'GPIO29' },
    { num: 28, row: 1, col: 3, type: 'reserved', label: 'GPIO28' },
    { num: 27, row: 1, col: 2, type: 'reserved', label: 'GPIO27' },
    { num: 26, row: 1, col: 1, type: 'gpio', label: 'GPIO26' },
    { num: 25, row: 1, col: 0, type: 'gpio', label: 'GPIO25' },
  ],
};

// Mapping of board profile to layout
const BOARD_LAYOUTS = {
  'esp32-s3-devkit': ESP32_S3_LAYOUT,
};

/**
 * Get pin layout for a board profile
 */
export function getBoardLayout(boardProfileId = 'esp32-s3-devkit') {
  return BOARD_LAYOUTS[boardProfileId] || ESP32_S3_LAYOUT;
}

/**
 * Classify pin state based on allocations and board diagnostics
 */
export function getPinState(pinNum, gpioAllocations = {}, boardProfile = {}, boardDiagnostics = {}) {
  const reserved = boardProfile.gpio?.reserved || [];
  const unavailable = boardDiagnostics?.unavailablePins || [];
  const conflicted = boardDiagnostics?.conflictedPins || [];

  if (reserved.includes(pinNum)) {
    return 'reserved';
  }
  if (conflicted.includes(pinNum)) {
    return 'conflict';
  }
  if (unavailable.includes(pinNum)) {
    return 'unavailable';
  }
  if (gpioAllocations[pinNum]) {
    return 'allocated';
  }
  return 'available';
}

/**
 * Get visual properties for pin state
 */
export function getPinStateVisuals(state) {
  const visuals = {
    reserved: {
      bgColor: 'bg-gray-700',
      borderColor: 'border-gray-600',
      textColor: 'text-gray-300',
      icon: '🔒',
      tooltip: 'Reserved - Boot/JTAG/USB/WiFi'
    },
    allocated: {
      bgColor: 'bg-emerald-600',
      borderColor: 'border-emerald-500',
      textColor: 'text-white',
      icon: '✓',
      tooltip: 'Allocated to component'
    },
    conflict: {
      bgColor: 'bg-red-600',
      borderColor: 'border-red-500',
      textColor: 'text-white',
      icon: '⚠',
      tooltip: 'Pin conflict detected'
    },
    unavailable: {
      bgColor: 'bg-orange-600',
      borderColor: 'border-orange-500',
      textColor: 'text-white',
      icon: '⊗',
      tooltip: 'Unavailable due to board settings'
    },
    available: {
      bgColor: 'bg-slate-700',
      borderColor: 'border-slate-600',
      textColor: 'text-slate-300',
      icon: '○',
      tooltip: 'Available for allocation'
    }
  };
  return visuals[state] || visuals.available;
}

/**
 * Get pin type-specific color
 */
export function getPinTypeColor(pinType) {
  const colors = {
    gpio: 'from-blue-400 to-blue-600',
    adc1: 'from-green-400 to-green-600',
    adc2: 'from-amber-400 to-amber-600',
    pwm: 'from-purple-400 to-purple-600',
    uart: 'from-pink-400 to-pink-600',
    spi: 'from-indigo-400 to-indigo-600',
    i2c: 'from-cyan-400 to-cyan-600',
    usb: 'from-red-400 to-red-600',
    jtag: 'from-orange-400 to-orange-600',
    inputOnly: 'from-gray-400 to-gray-600',
    strapping: 'from-yellow-400 to-yellow-600',
    reserved: 'from-gray-500 to-gray-700',
  };
  return colors[pinType] || colors.gpio;
}

/**
 * Transform GPIO allocations to render-friendly format
 */
export function formatGPIOAllocation(allocation) {
  if (!allocation) return null;
  return {
    component: allocation.component || 'Unknown',
    reason: allocation.reason || '',
    pinType: allocation.pinType || 'gpio',
    capability: allocation.capability || '',
  };
}

/**
 * Generate node layout for DAG visualization using force-directed layout hint
 */
export function calculateNodePositions(nodes = [], edges = [], containerWidth = 1000, containerHeight = 600) {
  const positions = {};
  
  if (!Array.isArray(nodes) || nodes.length === 0) {
    return positions;
  }

  // Group nodes by type (sources, logic, targets)
  const sources = nodes.filter(n => n.type === 'sensor' || n.type === 'input');
  const logic = nodes.filter(n => n.type === 'condition' || n.type === 'timer');
  const targets = nodes.filter(n => n.type === 'action' || n.type === 'output');
  const others = nodes.filter(n => !sources.includes(n) && !logic.includes(n) && !targets.includes(n));

  const groups = [sources, logic, targets, others];
  const colWidth = containerWidth / Math.max(groups.length, 1);
  let nodeIndex = 0;

  groups.forEach((group, groupIdx) => {
    const rowHeight = containerHeight / Math.max(group.length + 1, 1);
    group.forEach((node, rowIdx) => {
      positions[node.id] = {
        x: colWidth * groupIdx + colWidth / 2,
        y: rowHeight * (rowIdx + 1),
      };
    });
  });

  return positions;
}

/**
 * Extract meaningful explanations from validation data
 */
export function extractAllocationReasoning(gpioAllocation, boardProfile, validationConflicts = []) {
  if (!gpioAllocation) return null;

  const reasons = [];
  
  // Add capability match reason
  if (gpioAllocation.capability) {
    reasons.push(`✓ ${gpioAllocation.capability} capable`);
  }

  // Add availability reason
  const reserved = boardProfile?.gpio?.reserved || [];
  if (!reserved.includes(gpioAllocation.pin)) {
    reasons.push('✓ Not reserved for system use');
  }

  // Add conflict check
  const hasConflict = validationConflicts?.some(c => c.pin === gpioAllocation.pin);
  if (!hasConflict) {
    reasons.push('✓ No allocation conflicts detected');
  }

  return reasons;
}

/**
 * Format board diagnostics for display
 */
export function formatBoardDiagnostics(boardDiagnostics = {}, boardProfile = {}) {
  return {
    reservedPins: boardDiagnostics.reservedPins || [],
    unavailablePins: boardDiagnostics.unavailablePins || [],
    adcRestrictions: boardDiagnostics.adcRestrictions || [],
    conflictedPins: boardDiagnostics.conflictedPins || [],
    warnings: boardDiagnostics.warnings || [],
    capabilities: boardProfile.gpio || {},
  };
}

/**
 * Map pipeline stage to UI label and icon
 */
export function getPipelineStageVisuals(stageName) {
  const stages = {
    validation: {
      label: 'Validation',
      description: 'GPIO / Board Check',
      icon: '✓',
      color: 'from-emerald-400 to-emerald-600',
    },
    orchestration: {
      label: 'Orchestration',
      description: 'Build Action Graph',
      icon: '◆',
      color: 'from-blue-400 to-blue-600',
    },
    assembly: {
      label: 'Firmware Assembly',
      description: 'Generate Code',
      icon: '⚙',
      color: 'from-purple-400 to-purple-600',
    },
    compilation: {
      label: 'Compilation',
      description: 'Arduino Compile',
      icon: '🔨',
      color: 'from-orange-400 to-orange-600',
    },
    flashing: {
      label: 'Flash',
      description: 'Flash to Device',
      icon: '⚡',
      color: 'from-red-400 to-red-600',
    },
  };
  return stages[stageName] || { label: stageName, icon: '•', color: 'from-gray-400 to-gray-600' };
}

/**
 * Transform action graph to node/edge format for visualization
 */
export function transformActionGraphToDAG(intentPlan = {}) {
  const nodes = [];
  const edges = [];
  const nodeMap = new Map();

  // Extract components from resolved modules
  const modules = intentPlan.resolvedModules || [];
  modules.forEach(mod => {
    const id = mod.id || mod;
    const allocation = intentPlan.gpioAllocations?.[id];
    const label = mod.name || id;
    nodeMap.set(id, {
      id,
      label: Number.isInteger(allocation?.pin) ? `${label} · GPIO ${allocation.pin}` : label,
      type: mod.type || (allocation?.mode === 'output' ? 'output' : 'component'),
      data: mod,
    });
    nodes.push(nodeMap.get(id));
  });

  // Extract conditions and create logic nodes
  const conditions = intentPlan.compoundConditions || [];
  conditions.forEach(cond => {
    if (!nodeMap.has(cond.id)) {
      const node = {
        id: cond.id,
        label: cond.expression || cond.label || 'Condition',
        type: 'condition',
        data: cond,
      };
      nodeMap.set(cond.id, node);
      nodes.push(node);
    }
  });

  // Create edges from action graph
  const actionGraph = intentPlan.actionGraph || [];
  actionGraph.forEach(action => {
    if (action.source && action.target) {
      edges.push({
        id: `${action.source}->${action.target}`,
        source: action.source,
        target: action.target,
        label: action.label || '',
      });
    }
  });

  return { nodes, edges };
}

/**
 * Detect pin type capabilities from board profile
 */
export function detectPinCapabilities(pinNum, boardProfile = {}) {
  const gpio = boardProfile.gpio || {};
  const capabilities = [];

  if (gpio.pwmCapable?.includes(pinNum)) capabilities.push('PWM');
  if (gpio.adc1?.includes(pinNum)) capabilities.push('ADC1');
  if (gpio.adc2?.includes(pinNum)) capabilities.push('ADC2');
  if (gpio.inputOnly?.includes(pinNum)) capabilities.push('Input Only');
  if (!gpio.inputOnly?.includes(pinNum)) capabilities.push('Output');
  if (gpio.jtag?.includes(pinNum)) capabilities.push('JTAG');
  if (gpio.uart?.includes(pinNum)) capabilities.push('UART');

  return capabilities;
}
