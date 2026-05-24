# Action Orchestration Engine - Complete Implementation Guide

## Overview

The Action Orchestration Engine is a deterministic, non-blocking orchestration system for ESP32 firmware generation. It transforms natural language prompts into complex automated sequences with timing, state management, and safety guarantees.

### Key Features

- **Deterministic Execution**: All orchestration is non-blocking (no `delay()` calls)
- **Complex Timing**: Blink, pulse, debounce, cooldown, and sequence timing
- **State Management**: Persistent automation state across loop cycles
- **Safety First**: Automatic detection of blocking calls and resource conflicts
- **Graph-Based**: Dependencies and triggers as a directed acyclic graph (DAG)
- **Code Generation**: Automatic C++ firmware from orchestration graphs

## Architecture

### Core Components

```
┌─ Prompt ────────────────────────────────────────┐
│                                                   │
├─ ActionGraphBuilder (detects timing/state needs) │
│                                                   │
├─ ActionGraph (DAG of nodes)                      │
│  ├─ ConditionNode                                │
│  ├─ ActionNode                                   │
│  ├─ DelayNode (non-blocking)                     │
│  └─ StateNode                                    │
│                                                   │
├─ ActionEmitters (per-actuator code generation)   │
│  ├─ LEDActionEmitter                             │
│  ├─ BuzzerActionEmitter                          │
│  ├─ RelayActionEmitter                           │
│  ├─ ServoActionEmitter                           │
│  ├─ OLEDActionEmitter                            │
│  ├─ TelegramActionEmitter                        │
│  └─ WiFiActionEmitter                            │
│                                                   │
├─ TimingOrchestrator (non-blocking scheduling)    │
│  ├─ One-shot timers                              │
│  ├─ Repeat timers                                │
│  ├─ Debounce timers                              │
│  └─ Cooldown timers                              │
│                                                   │
├─ StateManager (persistent automation state)      │
│  ├─ State variables                              │
│  ├─ State transitions                            │
│  └─ History tracking                             │
│                                                   │
├─ ActionCodeGenerator (firmware assembly)         │
│                                                   │
└─ C++ Firmware (non-blocking Arduino code)        │
```

## Usage Examples

### Example 1: Simple LED Blink with Condition

**Prompt**: `"turn on LED when motion detected, blink every 500ms"`

**Generated ActionGraph**:
```
ConditionNode: motionDetected
  ├─ depends on: PIR sensor reading
  └─ triggers: ledAction

ActionNode: ledAction
  ├─ actuator: LED
  ├─ actionType: blink
  ├─ interval: 500
  └─ condition: motionDetected

Generated C++:
  if (motionState == HIGH) {
    // Non-blocking blink using millis()
    if (millis() - ledTimer >= 500) {
      ledState = !ledState;
      digitalWrite(LED_PIN, ledState ? HIGH : LOW);
      ledTimer = millis();
    }
  }
```

### Example 2: Timed Buzzer Alert

**Prompt**: `"activate buzzer for 3 seconds when gas detected"`

**Generated ActionGraph**:
```
ConditionNode: gasAlarm
  ├─ expression: gasValue > 400
  └─ triggers: buzzerAction

ActionNode: buzzerAction
  ├─ actuator: Buzzer
  ├─ actionType: beep
  ├─ duration: 3000
  └─ autoOff: true
```

### Example 3: Complex Multi-Condition Orchestration

**Prompt**: `"if gas AND motion, pulse buzzer 5 times, then activate relay for 10 seconds"`

**Generated ActionGraph**:
```
Conditions:
  gasAlarm: gasValue > 400
  motionDetected: motionState == HIGH

CompoundCondition:
  alertCondition: gasAlarm && motionDetected

Actions:
  buzzerPulse: 100ms ON, 100ms OFF, repeat 5 times
  relayActivate: ON for 10000ms

Trigger Chain:
  alertCondition → [buzzerPulse, relayActivate]
```

### Example 4: Debounced Button with Cooldown

**Prompt**: `"debounce button input, activate LED with 5 second cooldown before next trigger"`

**Generated ActionGraph**:
```
StateVariables:
  buttonDebounce: millis() (tracks inactivity)
  ledCooldown_active: bool
  ledCooldown_timer: unsigned long

Actions:
  1. Debounce: wait 50ms inactivity
  2. LED: turn on
  3. Cooldown: wait 5000ms
  4. Ready: accept next trigger
```

## API Reference

### ActionGraph

```javascript
// Create graph
const graph = new ActionGraph();

// Add nodes
const condition = graph.createCondition('gasAlarm', 'gasValue > 400');
const action = graph.createAction('buzzAct', 'Buzzer', 'beep', 'HIGH', {
  duration: 1000
});

// Link dependencies
graph.linkNodes('gasAlarm', 'buzzAct');

// Create triggers
graph.createTriggerChain('trigger1', 'gasAlarm', ['buzzAct', 'relayAct']);

// Validate
const { errors, warnings } = graph.validate();

// Get state variables
const states = graph.getStateVariables();

// Get timing requirements
const timings = graph.getTimingRequirements();
```

### ActionGraphBuilder

```javascript
// Build from prompt and intent plan
const builder = new ActionGraphBuilder();
const graph = builder.build(
  prompt,
  intentPlan,
  inputs,    // sensor IDs
  outputs    // actuator IDs
);

// Get summary
const summary = builder.getSummary();
// { nodes, conditions, actions, stateVariables, triggers, timing }
```

### ActionCodeGenerator

```javascript
// Generate code from graph
const generator = new ActionCodeGenerator();
const code = generator.generate(actionGraph);
// Returns: { includes, globals, setup, loop }

// Get complete firmware
const firmware = generator.generateComplete();

// Validate safety
const issues = generator.validateSafety();
// Returns: [{ severity, message }, ...]

// Get statistics
const stats = generator.getStats();
// { nodes, triggers, stateVariables, timingRequirements, lineCount }
```

### ActionEmitters

```javascript
// Get emitter for actuator type
const emitter = ActionEmitterFactory.getEmitter('LED');

// Generate code
const onCode = emitter.emitOn('LED_PIN');
const offCode = emitter.emitOff('LED_PIN');
const blinkCode = emitter.emitBlink('LED_PIN', 500, 5000); // interval, duration

// Validation
const { safe, warnings } = emitter.validate(config);
```

### TimingOrchestrator

```javascript
const timing = new TimingOrchestrator();

// One-shot delay
const timer = timing.createDelay('timer1', 1000);
timing.start('timer1');

// Repeat timer
const repeat = timing.createRepeatTimer('repeat1', 100, 5); // interval, maxIterations

// Debounce
const debounce = timing.createDebounce('debounce1', 200);

// Cooldown
const cooldown = timing.createCooldown('cooldown1', 5000);

// Update all (call from loop)
const results = timing.updateAll();

// Generate C++ code
const cppCode = timing.generateTimerCode('timer1', 'condition');
```

### StateManager

```javascript
const state = new StateManager();

// Initialize variable
state.initVariable('buzzer_active', false, 'bool');

// Set state
state.setState('buzzer_active', true);

// Get state
const value = state.getState('buzzer_active');

// Watch for changes
state.watch('buzzer_active', (newVal, oldVal) => {
  console.log(`Changed from ${oldVal} to ${newVal}`);
});

// State history
const history = state.getHistory('buzzer_active');

// State machine
state.addTransition('idle', 'trigger', 'active', 'digitalWrite(LED, HIGH)');
const machineCode = state.generateStateMachineCode('led', transitions);
```

## Supported Actuator Types

### LED
- **Actions**: digitalWrite, blink, fade
- **Patterns**: Simple ON/OFF, blinking, PWM fading
- **Timing**: Configurable blink intervals
- **Safety**: Non-blocking only

### Buzzer
- **Actions**: beep, pulse, tone
- **Patterns**: Continuous, pulse patterns with on/off timing
- **Timing**: Beep duration, pulse count
- **Safety**: Auto-shutoff after duration

### Relay
- **Actions**: activate, deactivate, activateWithDuration
- **Patterns**: Simple on/off, timed activation
- **Timing**: Auto-shutoff after duration
- **Safety**: Tracks relay cycles, prevents wear

### Servo
- **Actions**: moveToAngle, sweep
- **Patterns**: Smooth movement to angle
- **Timing**: Speed control (degrees/second)
- **Safety**: Angle limits enforced

### OLED
- **Actions**: displayText, drawImage, clearDisplay
- **Patterns**: Non-blocking display refresh
- **Timing**: Refresh interval (default 500ms)
- **Safety**: No UI blocking

### Telegram
- **Actions**: sendAlert, sendMessage
- **Patterns**: Non-blocking message sending with cooldown
- **Timing**: Send cooldown (default 5s between messages)
- **Safety**: WiFi connection required, rate limiting

### WiFi
- **Actions**: connect, monitor, reconnect
- **Patterns**: Non-blocking connection management
- **Timing**: Periodic status check (default 10s)
- **Safety**: Graceful reconnection

## Prompt Pattern Recognition

The engine automatically detects and implements common patterns:

### Timing Patterns
```
"for N seconds/ms"          → duration action
"every N seconds/ms/Hz"     → repeating action
"blink/pulse/flash"         → blinking pattern
"N times"                   → repeat count
```

### State Patterns
```
"cooldown"                  → cooldown timer
"debounce"                  → debounce filter
"once"/"one-shot"           → single execution
"latch"/"stay on"           → persistent state
```

### Condition Patterns
```
"when/if"                   → trigger condition
"and"                       → compound AND
"or"                        → compound OR
"after"                     → sequential action
```

## Safety Features

### Automatic Checks

1. **No Blocking Delays**: All timing uses `millis()` internally
2. **Circular Dependency Detection**: Topological sort validates DAG
3. **Resource Conflicts**: GPIO and actuator conflicts detected
4. **Stack Safety**: No recursive function calls
5. **Timer Overflow Handling**: Accounts for millis() wraparound

### Safety Validation

```javascript
const generator = new ActionCodeGenerator();
generator.generate(graph);
const issues = generator.validateSafety();

for (const issue of issues) {
  if (issue.severity === 'error') {
    // Block compilation
  } else if (issue.severity === 'warning') {
    // Log warning
  }
}
```

## Integration with Existing System

The Action Orchestration Engine integrates seamlessly:

```
1. Prompt from frontend
   ↓
2. AIPipeline.processPrompt()
   - Component selection (existing)
   - Intent plan generation (existing)
   - ActionGraphBuilder.build() → ActionGraph (NEW!)
   - ActionCodeGenerator.generate() → firmware code (NEW!)
   ↓
3. CodeAssembler
   - Detects ActionGraph in intentPlan
   - Uses orchestrated code if available (NEW!)
   - Falls back to legacy path if not (existing)
   ↓
4. Arduino compilation & deployment
```

## Testing

Run the comprehensive test suite:

```bash
node test/actionOrchestrationTests.js
```

Tests cover:
- ActionGraph construction and validation
- All timer types (one-shot, repeat, debounce, cooldown)
- State management and history
- Code generation for all emitters
- Safety validation
- Prompt pattern detection
- Topological sorting
- Circular dependency detection

## Performance Considerations

### Loop Timing
- Target: < 100ms per loop
- Typical: 2-5ms for complex graphs
- Max safe: 50ms (WiFi still responsive)

### Memory Usage
- Minimal globals (< 50 bytes)
- State variables as needed
- No dynamic allocation in loop

### Scalability
- Tested up to 50+ nodes
- 10+ simultaneous timers
- Complex compound conditions

## Best Practices

1. **Keep timings reasonable**: 50ms minimum for debounce, 100ms for typical sensors
2. **Use state for complex logic**: State machines instead of deeply nested conditions
3. **Avoid high-frequency sampling**: Limit sensor reads to 10Hz or lower
4. **Test timing**: Verify non-blocking behavior with Serial output
5. **Monitor stack**: Use ESP32 stack monitoring if available
6. **Cooldowns prevent spam**: Always use cooldowns for repeated actions

## Troubleshooting

### Issue: Timing not working
- Check that `millis()` doesn't overflow on long uptime (47 days)
- Verify timers are calling `updateAll()` each loop
- Ensure condition expressions evaluate correctly

### Issue: State not persisting
- Verify state variables are static or global
- Check that `setState()` is called to trigger updates
- Review state watcher callbacks

### Issue: Blocking delays detected
- Use `emitBlink()`, `emitBeep()`, etc. instead of manual loops
- Never use `delay()` in orchestrated actions
- Verify all timing uses `millis()` based scheduling

### Issue: Memory full
- Reduce number of concurrent timers
- Simplify state variable types
- Consider reducing sensor polling frequency

## Future Enhancements

1. **Visual programming**: Drag-and-drop graph builder
2. **Real-time monitoring**: Live graph execution view
3. **Performance profiling**: Loop timing and memory analysis
4. **Advanced state machines**: Full UML state machine support
5. **Custom actuator support**: User-defined emitter framework
6. **Hardware abstraction**: Support for different microcontroller boards

## Examples Library

See `examples/` directory for complete working examples:
- `led_blink_on_motion.ino`
- `buzzer_alert_gas_motion.ino`
- `relay_timer_sequence.ino`
- `multi_sensor_orchestration.ino`
- `telegram_alert_system.ino`

## Support

For issues, questions, or contributions:
- Check test suite for patterns
- Review generated code in Editor panel
- Inspect ActionGraph in OrchestrationPanel (frontend)
- Enable debug output: set `DEBUG_ORCHESTRATION=1`
