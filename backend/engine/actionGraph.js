/**
 * ActionGraph Engine - Deterministic action orchestration
 * 
 * Architecture:
 * - ActionGraph: DAG of action nodes
 * - ActionNode: Represents a single action or trigger
 * - ActionEmitter: Generates C++ code for each action type
 * - StateManager: Tracks persistent automation states
 * - TimingOrchestrator: Manages time-based scheduling without blocking delays
 */

class ActionNode {
  constructor(id, type, config = {}) {
    this.id = id;
    this.type = type; // 'action', 'condition', 'delay', 'loop', 'state', 'trigger'
    this.config = config;
    this.dependencies = []; // IDs of nodes that must execute before this
    this.dependents = []; // IDs of nodes that depend on this
    this.metadata = {
      createdAt: Date.now(),
      safety: {
        isBlocking: false,
        requiresState: false,
        conflictsWith: []
      }
    };
  }

  addDependency(nodeId) {
    if (!this.dependencies.includes(nodeId)) {
      this.dependencies.push(nodeId);
    }
  }

  addDependent(nodeId) {
    if (!this.dependents.includes(nodeId)) {
      this.dependents.push(nodeId);
    }
  }

  validate() {
    const errors = [];
    
    // Type validation
    const validTypes = ['action', 'condition', 'delay', 'loop', 'state', 'trigger'];
    if (!validTypes.includes(this.type)) {
      errors.push(`Invalid node type: ${this.type}`);
    }

    // Config validation based on type
    switch (this.type) {
      case 'action':
        if (!this.config.actuator) errors.push('Action must specify actuator');
        break;
      case 'delay':
        if (typeof this.config.duration !== 'number') errors.push('Delay must specify duration');
        break;
      case 'condition':
        if (!this.config.expression) errors.push('Condition must specify expression');
        break;
    }

    return errors;
  }
}

class ActionGraph {
  constructor() {
    this.nodes = new Map(); // id -> ActionNode
    this.stateVariables = new Map(); // name -> { type, value }
    this.timing = new Map(); // timerName -> { duration, condition, actions }
    this.triggers = []; // External events that start action chains
  }

  addNode(node) {
    if (this.nodes.has(node.id)) {
      throw new Error(`Node with id ${node.id} already exists`);
    }
    
    const errors = node.validate();
    if (errors.length > 0) {
      throw new Error(`Invalid action node: ${errors.join(', ')}`);
    }

    this.nodes.set(node.id, node);
    return node;
  }

  /**
   * Create and add an action node
   */
  createAction(id, actuator, actionType, targetValue, config = {}) {
    const node = new ActionNode(id, 'action', {
      actuator,
      actionType, // 'digitalWrite', 'pulse', 'tone', 'servo_move', etc.
      targetValue,
      ...config
    });
    return this.addNode(node);
  }

  /**
   * Create and add a condition node
   */
  createCondition(id, expression, metadata = {}) {
    const node = new ActionNode(id, 'condition', { expression });
    node.metadata = { ...node.metadata, ...metadata };
    return this.addNode(node);
  }

  /**
   * Create and add a delay node (non-blocking, millis-based)
   */
  createDelay(id, duration, metadata = {}) {
    const node = new ActionNode(id, 'delay', { duration });
    node.metadata = { ...node.metadata, ...metadata };
    // Mark as non-blocking since we use millis() internally
    node.metadata.safety.isBlocking = false;
    return this.addNode(node);
  }

  /**
   * Create a timing orchestrator node
   */
  createTimer(id, duration, trigger, actions, config = {}) {
    const node = new ActionNode(id, 'loop', {
      duration,
      trigger,
      actions,
      ...config
    });
    node.metadata.safety.requiresState = true;
    this.timing.set(id, {
      duration,
      trigger,
      actions
    });
    return this.addNode(node);
  }

  /**
   * Create a state management node
   */
  createStateNode(id, stateVarName, updateExpression, config = {}) {
    const node = new ActionNode(id, 'state', {
      stateVar: stateVarName,
      updateExpression,
      ...config
    });
    node.metadata.safety.requiresState = true;
    this.stateVariables.set(stateVarName, {
      type: config.type || 'bool',
      value: config.initialValue || null
    });
    return this.addNode(node);
  }

  /**
   * Link nodes with dependencies
   */
  linkNodes(fromNodeId, toNodeId) {
    const fromNode = this.nodes.get(fromNodeId);
    const toNode = this.nodes.get(toNodeId);

    if (!fromNode || !toNode) {
      throw new Error(`One or both nodes not found: ${fromNodeId}, ${toNodeId}`);
    }

    fromNode.addDependent(toNodeId);
    toNode.addDependency(fromNodeId);
  }

  /**
   * Create a trigger chain: condition -> action chain
   */
  createTriggerChain(triggerId, conditionExpression, actionIds) {
    const condNode = this.createCondition(`${triggerId}_cond`, conditionExpression);
    
    for (let i = 0; i < actionIds.length; i++) {
      if (i === 0) {
        this.linkNodes(condNode.id, actionIds[i]);
      } else {
        this.linkNodes(actionIds[i - 1], actionIds[i]);
      }
    }

    this.triggers.push({
      id: triggerId,
      condition: condNode.id,
      actions: actionIds
    });

    return { condNode, actionIds };
  }

  /**
   * Topologically sort nodes for execution order
   */
  topologicalSort() {
    const sorted = [];
    const visited = new Set();
    const visiting = new Set();

    const visit = (nodeId) => {
      if (visited.has(nodeId)) return;
      if (visiting.has(nodeId)) {
        throw new Error(`Circular dependency detected at node ${nodeId}`);
      }

      visiting.add(nodeId);
      const node = this.nodes.get(nodeId);

      for (const depId of node.dependencies) {
        visit(depId);
      }

      visiting.delete(nodeId);
      visited.add(nodeId);
      sorted.push(node);
    };

    for (const nodeId of this.nodes.keys()) {
      visit(nodeId);
    }

    return sorted;
  }

  /**
   * Validate entire graph for safety
   */
  validate() {
    const errors = [];
    const warnings = [];

    // Check for cycles
    try {
      this.topologicalSort();
    } catch (e) {
      errors.push(e.message);
    }

    // Check for blocking delays
    for (const node of this.nodes.values()) {
      if (node.type === 'delay' && node.metadata.safety.isBlocking) {
        warnings.push(`Node ${node.id}: Using blocking delay() - should use millis()-based scheduling`);
      }
    }

    // Check for conflicting actuator ownership
    const actuatorOwners = new Map();
    for (const node of this.nodes.values()) {
      if (node.type === 'action') {
        const actuator = node.config.actuator;
        if (!actuatorOwners.has(actuator)) {
          actuatorOwners.set(actuator, []);
        }
        actuatorOwners.get(actuator).push(node.id);
      }
    }

    for (const [actuator, nodeIds] of actuatorOwners) {
      if (nodeIds.length > 1) {
        warnings.push(`Actuator '${actuator}' is controlled by multiple nodes: ${nodeIds.join(', ')}`);
      }
    }

    return { errors, warnings };
  }

  /**
   * Get all actions that depend on a condition
   */
  getActionsForCondition(conditionId) {
    const condition = this.nodes.get(conditionId);
    if (!condition || condition.type !== 'condition') {
      return [];
    }
    return condition.dependents.map(id => this.nodes.get(id));
  }

  /**
   * Get state variables needed for this graph
   */
  getStateVariables() {
    return Array.from(this.stateVariables.entries()).map(([name, info]) => ({
      name,
      ...info
    }));
  }

  /**
   * Get timing requirements
   */
  getTimingRequirements() {
    return Array.from(this.timing.entries()).map(([id, config]) => ({
      id,
      ...config
    }));
  }
}

module.exports = {
  ActionNode,
  ActionGraph
};

/**
 * Create a JSON-serializable snapshot of an ActionGraph instance
 * Returns plain objects/arrays only (no Maps, no methods)
 */
function toSnapshot(graph) {
  if (!graph) return { nodes: [], edges: [], timers: [], stateVariables: [], triggers: [], stats: {} };

  const nodes = [];
  for (const [id, node] of graph.nodes) {
    nodes.push({
      id: node.id,
      type: node.type,
      config: node.config || {},
      dependencies: Array.isArray(node.dependencies) ? [...node.dependencies] : (node.dependencies || []),
      dependents: Array.isArray(node.dependents) ? [...node.dependents] : (node.dependents || []),
      metadata: node.metadata || {}
    });
  }

  const edges = [];
  nodes.forEach(n => {
    (n.dependencies || []).forEach(dep => edges.push({ from: dep, to: n.id }));
  });

  const timers = (typeof graph.getTimingRequirements === 'function') ? graph.getTimingRequirements() : [];
  const stateVariables = (typeof graph.getStateVariables === 'function') ? graph.getStateVariables() : [];
  const triggers = Array.isArray(graph.triggers) ? graph.triggers : [];

  const stats = {
    nodes: graph.nodes ? graph.nodes.size : nodes.length,
    actions: nodes.filter(n => n.type === 'action').length,
    conditions: nodes.filter(n => n.type === 'condition').length,
    timing: timers.length,
    stateVariables: stateVariables.length,
    triggers: triggers.length
  };

  return {
    nodes,
    edges,
    timers,
    stateVariables,
    triggers,
    stats
  };
}

// Export snapshot helper
module.exports.snapshot = toSnapshot;
