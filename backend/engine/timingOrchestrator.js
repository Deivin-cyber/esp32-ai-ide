/**
 * TimingOrchestrator - Non-blocking time-based scheduling
 * 
 * Replaces blocking delay() with millis()-based state machines
 * Supports:
 * - One-shot delays
 * - Repeating timers
 * - Debouncing
 * - Cooldowns
 * - Event sequencing
 */

class TimingOrchestrator {
  constructor() {
    this.timers = new Map(); // timerName -> { startTime, duration, callback, active, type }
    this.schedules = new Map(); // scheduleId -> { timers: [], activeIndex, completed }
  }

  /**
   * Create a one-shot delay timer
   */
  createDelay(timerId, durationMs, onComplete = null) {
    const timer = {
      id: timerId,
      type: 'oneshot',
      duration: durationMs,
      startTime: null,
      active: false,
      completed: false,
      callback: onComplete,
      createdAt: Date.now()
    };
    this.timers.set(timerId, timer);
    return timer;
  }

  /**
   * Create a repeating timer
   */
  createRepeatTimer(timerId, intervalMs, maxIterations = null, onTick = null) {
    const timer = {
      id: timerId,
      type: 'repeat',
      interval: intervalMs,
      startTime: null,
      lastTick: null,
      active: false,
      iterations: 0,
      maxIterations,
      callback: onTick,
      createdAt: Date.now()
    };
    this.timers.set(timerId, timer);
    return timer;
  }

  /**
   * Create a debounce timer (waits for N ms of inactivity)
   */
  createDebounce(timerId, debounceMs, onTrigger = null) {
    const timer = {
      id: timerId,
      type: 'debounce',
      duration: debounceMs,
      startTime: null,
      lastTrigger: Date.now(),
      active: false,
      triggered: false,
      callback: onTrigger,
      createdAt: Date.now()
    };
    this.timers.set(timerId, timer);
    return timer;
  }

  /**
   * Create a cooldown timer (prevents action for N ms)
   */
  createCooldown(timerId, cooldownMs) {
    const timer = {
      id: timerId,
      type: 'cooldown',
      duration: cooldownMs,
      startTime: null,
      active: false,
      canFire: true,
      createdAt: Date.now()
    };
    this.timers.set(timerId, timer);
    return timer;
  }

  /**
   * Start a timer
   */
  start(timerId) {
    const timer = this.timers.get(timerId);
    if (!timer) {
      throw new Error(`Timer not found: ${timerId}`);
    }
    
    timer.active = true;
    timer.startTime = Date.now();
    
    if (timer.type === 'repeat') {
      timer.lastTick = Date.now();
      timer.iterations = 0;
    } else if (timer.type === 'debounce') {
      timer.lastTrigger = Date.now();
    } else if (timer.type === 'cooldown') {
      timer.canFire = false;
    }
  }

  /**
   * Stop a timer
   */
  stop(timerId) {
    const timer = this.timers.get(timerId);
    if (!timer) {
      throw new Error(`Timer not found: ${timerId}`);
    }
    timer.active = false;
  }

  /**
   * Reset a timer
   */
  reset(timerId) {
    const timer = this.timers.get(timerId);
    if (!timer) {
      throw new Error(`Timer not found: ${timerId}`);
    }
    
    timer.active = false;
    timer.completed = false;
    if (timer.type === 'repeat') {
      timer.iterations = 0;
    }
  }

  /**
   * Update all timers (call from loop)
   */
  updateAll() {
    const now = Date.now();
    const results = [];

    for (const [timerId, timer] of this.timers) {
      if (!timer.active) continue;

      let result = null;

      switch (timer.type) {
        case 'oneshot':
          result = this._updateOneshot(timer, now);
          break;
        case 'repeat':
          result = this._updateRepeat(timer, now);
          break;
        case 'debounce':
          result = this._updateDebounce(timer, now);
          break;
        case 'cooldown':
          result = this._updateCooldown(timer, now);
          break;
      }

      if (result) {
        results.push(result);
      }
    }

    return results;
  }

  _updateOneshot(timer, now) {
    if (now - timer.startTime >= timer.duration) {
      timer.active = false;
      timer.completed = true;
      return {
        id: timer.id,
        type: 'oneshot',
        event: 'completed',
        callback: timer.callback
      };
    }
    return null;
  }

  _updateRepeat(timer, now) {
    if (now - timer.lastTick >= timer.interval) {
      timer.iterations++;
      timer.lastTick = now;

      if (timer.maxIterations && timer.iterations >= timer.maxIterations) {
        timer.active = false;
        return {
          id: timer.id,
          type: 'repeat',
          event: 'completed',
          iterations: timer.iterations,
          callback: timer.callback
        };
      }

      return {
        id: timer.id,
        type: 'repeat',
        event: 'tick',
        iteration: timer.iterations,
        callback: timer.callback
      };
    }
    return null;
  }

  _updateDebounce(timer, now) {
    if (now - timer.lastTrigger >= timer.duration) {
      if (!timer.triggered) {
        timer.triggered = true;
        return {
          id: timer.id,
          type: 'debounce',
          event: 'triggered',
          callback: timer.callback
        };
      }
    }
    return null;
  }

  _updateCooldown(timer, now) {
    if (now - timer.startTime >= timer.duration) {
      timer.canFire = true;
      timer.active = false;
      return {
        id: timer.id,
        type: 'cooldown',
        event: 'ready',
        callback: timer.callback
      };
    }
    return null;
  }

  /**
   * Create a sequence of timed actions
   */
  createSequence(sequenceId, steps) {
    const schedule = {
      id: sequenceId,
      steps, // [{ delay, action }, ...]
      activeIndex: 0,
      completed: false,
      startTime: null,
      timers: []
    };

    // Create a timer for each step
    for (let i = 0; i < steps.length; i++) {
      const stepTimer = this.createDelay(`${sequenceId}_step_${i}`, steps[i].delay);
      schedule.timers.push(stepTimer);
    }

    this.schedules.set(sequenceId, schedule);
    return schedule;
  }

  /**
   * Start a sequence
   */
  startSequence(sequenceId) {
    const schedule = this.schedules.get(sequenceId);
    if (!schedule) {
      throw new Error(`Sequence not found: ${sequenceId}`);
    }

    schedule.startTime = Date.now();
    schedule.activeIndex = 0;
    this.start(schedule.timers[0].id);
  }

  /**
   * Update a sequence (call from loop)
   */
  updateSequence(sequenceId) {
    const schedule = this.schedules.get(sequenceId);
    if (!schedule || schedule.completed) {
      return null;
    }

    const currentTimer = schedule.timers[schedule.activeIndex];
    const timerResult = this.updateAll();

    if (currentTimer.completed) {
      const action = schedule.steps[schedule.activeIndex].action;

      if (schedule.activeIndex < schedule.timers.length - 1) {
        schedule.activeIndex++;
        this.start(schedule.timers[schedule.activeIndex].id);
        return {
          sequenceId,
          step: schedule.activeIndex - 1,
          action,
          nextDelay: schedule.steps[schedule.activeIndex].delay
        };
      } else {
        schedule.completed = true;
        return {
          sequenceId,
          step: schedule.activeIndex,
          action,
          sequenceComplete: true
        };
      }
    }

    return null;
  }

  /**
   * Generate C++ code for a timer
   */
  generateTimerCode(timerId, condition = null) {
    const timer = this.timers.get(timerId);
    if (!timer) {
      throw new Error(`Timer not found: ${timerId}`);
    }

    const lines = [];
    const stateVar = `timer_${timerId}_active`;
    const startVar = `timer_${timerId}_start`;
    const tickVar = `timer_${timerId}_lastTick`;
    const iterVar = `timer_${timerId}_iter`;

    switch (timer.type) {
      case 'oneshot':
        lines.push(`// One-shot timer: ${timerId} for ${timer.duration}ms`);
        lines.push(`static unsigned long ${startVar} = 0;`);
        lines.push(`static boolean ${stateVar} = false;`);
        lines.push('');
        lines.push(`if (!${stateVar}) {`);
        lines.push(`  ${startVar} = millis();`);
        lines.push(`  ${stateVar} = true;`);
        lines.push(`}`);
        lines.push('');
        lines.push(`if (millis() - ${startVar} >= ${timer.duration}) {`);
        lines.push(`  // Timer completed`);
        if (condition) {
          lines.push(`  if (${condition}) {`);
          lines.push(`    // Action here`);
          lines.push(`  }`);
        }
        lines.push(`  ${stateVar} = false;`);
        lines.push(`}`);
        break;

      case 'repeat':
        lines.push(`// Repeat timer: ${timerId} every ${timer.interval}ms`);
        lines.push(`static unsigned long ${tickVar} = 0;`);
        lines.push(`static int ${iterVar} = 0;`);
        lines.push(`static boolean ${stateVar} = false;`);
        lines.push('');
        lines.push(`if (!${stateVar}) {`);
        lines.push(`  ${tickVar} = millis();`);
        lines.push(`  ${stateVar} = true;`);
        lines.push(`}`);
        lines.push('');
        if (timer.maxIterations) {
          lines.push(`if (${iterVar} < ${timer.maxIterations} && millis() - ${tickVar} >= ${timer.interval}) {`);
        } else {
          lines.push(`if (millis() - ${tickVar} >= ${timer.interval}) {`);
        }
        lines.push(`  // Action on each tick`);
        if (condition) {
          lines.push(`  if (${condition}) {`);
          lines.push(`    ${iterVar}++;`);
          lines.push(`  }`);
        } else {
          lines.push(`  ${iterVar}++;`);
        }
        lines.push(`  ${tickVar} = millis();`);
        if (timer.maxIterations) {
          lines.push(`}`);
          lines.push(`else if (${iterVar} >= ${timer.maxIterations}) {`);
          lines.push(`  ${stateVar} = false;`);
          lines.push(`  ${iterVar} = 0;`);
        }
        lines.push(`}`);
        break;

      case 'debounce':
        lines.push(`// Debounce timer: ${timerId} wait ${timer.duration}ms inactivity`);
        lines.push(`static unsigned long ${startVar} = 0;`);
        lines.push(`static boolean ${stateVar} = false;`);
        lines.push('');
        lines.push(`if (${condition || 'true'}) {`);
        lines.push(`  ${startVar} = millis(); // Reset on activity`);
        lines.push(`  ${stateVar} = false;`);
        lines.push(`} else if (!${stateVar} && millis() - ${startVar} >= ${timer.duration}) {`);
        lines.push(`  // Debounced`);
        lines.push(`  ${stateVar} = true;`);
        lines.push(`}`);
        break;

      case 'cooldown':
        lines.push(`// Cooldown timer: ${timerId} for ${timer.duration}ms`);
        lines.push(`static unsigned long ${startVar} = 0;`);
        lines.push(`static boolean ${stateVar} = false;`);
        lines.push('');
        lines.push(`if (!${stateVar}) {`);
        lines.push(`  ${startVar} = millis();`);
        lines.push(`  ${stateVar} = true;`);
        lines.push(`}`);
        lines.push('');
        lines.push(`if (millis() - ${startVar} < ${timer.duration}) {`);
        lines.push(`  // In cooldown, skip action`);
        lines.push(`} else {`);
        lines.push(`  // Cooldown expired`);
        lines.push(`  ${stateVar} = false;`);
        lines.push(`}`);
        break;
    }

    return lines;
  }

  /**
   * Get all active timers
   */
  getActiveTimers() {
    const active = [];
    for (const [id, timer] of this.timers) {
      if (timer.active) {
        active.push({
          id,
          type: timer.type,
          active: true
        });
      }
    }
    return active;
  }

  /**
   * Get statistics
   */
  getStats() {
    return {
      totalTimers: this.timers.size,
      activeTimers: Array.from(this.timers.values()).filter(t => t.active).length,
      totalSequences: this.schedules.size,
      completedSequences: Array.from(this.schedules.values()).filter(s => s.completed).length
    };
  }
}

/**
 * StateManager - Persistent automation state
 */
class StateManager {
  constructor() {
    this.state = new Map(); // varName -> value
    this.history = new Map(); // varName -> [{ value, timestamp }]
    this.watchers = new Map(); // varName -> [callback, ...]
    this.transitions = []; // State machine transitions
  }

  /**
   * Initialize state variable
   */
  initVariable(name, initialValue, type = typeof initialValue) {
    this.state.set(name, initialValue);
    this.history.set(name, [{ value: initialValue, timestamp: Date.now() }]);
    return initialValue;
  }

  /**
   * Set state variable
   */
  setState(name, value) {
    const oldValue = this.state.get(name);
    this.state.set(name, value);

    // Record in history
    if (!this.history.has(name)) {
      this.history.set(name, []);
    }
    this.history.get(name).push({
      value,
      timestamp: Date.now(),
      previous: oldValue
    });

    // Notify watchers
    const watchers = this.watchers.get(name);
    if (watchers) {
      watchers.forEach(callback => callback(value, oldValue));
    }

    return value;
  }

  /**
   * Get state variable
   */
  getState(name) {
    return this.state.get(name);
  }

  /**
   * Watch for state changes
   */
  watch(name, callback) {
    if (!this.watchers.has(name)) {
      this.watchers.set(name, []);
    }
    this.watchers.get(name).push(callback);
  }

  /**
   * Add a state transition
   */
  addTransition(fromState, condition, toState, action = null) {
    this.transitions.push({
      from: fromState,
      condition,
      to: toState,
      action,
      createdAt: Date.now()
    });
  }

  /**
   * Generate C++ code for state machine
   */
  generateStateMachineCode(stateVarName, transitions) {
    const lines = [];
    const stateVar = stateVarName;
    const currentState = `${stateVar}_current`;

    lines.push(`// State machine for ${stateVarName}`);
    lines.push(`static int ${currentState} = 0; // 0=initial`);
    lines.push('');
    lines.push(`switch (${currentState}) {`);

    transitions.forEach((trans, index) => {
      lines.push(`  case ${index}: // ${trans.from}`);
      lines.push(`    if (${trans.condition}) {`);
      if (trans.action) {
        lines.push(`      ${trans.action}`);
      }
      lines.push(`      ${currentState} = ${index + 1};`);
      lines.push(`    }`);
      lines.push(`    break;`);
    });

    lines.push(`  default:`);
    lines.push(`    ${currentState} = 0;`);
    lines.push(`}`);

    return lines;
  }

  /**
   * Generate C++ code to read/write all state
   */
  generateStateCode() {
    const lines = [];

    lines.push(`// === State Variables ===`);
    for (const [name, value] of this.state) {
      const type = typeof value === 'boolean' ? 'boolean' : 
                   typeof value === 'number' ? 'int' : 'String';
      lines.push(`static ${type} ${name} = ${JSON.stringify(value)};`);
    }

    return lines;
  }

  /**
   * Get state history for a variable
   */
  getHistory(name, limit = 100) {
    const history = this.history.get(name);
    if (!history) return [];
    return history.slice(-limit);
  }

  /**
   * Get all state
   */
  getAllState() {
    const state = {};
    for (const [name, value] of this.state) {
      state[name] = value;
    }
    return state;
  }

  /**
   * Reset all state
   */
  resetAll() {
    this.state.clear();
    this.history.clear();
    this.watchers.clear();
    this.transitions = [];
  }
}

module.exports = {
  TimingOrchestrator,
  StateManager
};
