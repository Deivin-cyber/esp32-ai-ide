# Frontend UI Flow Validation Test Plan

**Date:** May 23, 2026  
**Coverage:** All Major UI Flows  
**Status:** Ready for Testing

---

## TEST SUITE: Complete UI Flow Coverage

### Flow 1: Initial Application Load

**Expected Behavior:**

1. App loads at `localhost:3000`
2. Login component renders without console errors
3. GitHub social button displays correctly (fixed from `Github`)
4. Email/Password inputs are interactive
5. Sign-In button is clickable

**Potential Issues (FIXED):**

- ❌ `Github` icon import would cause crash → ✅ Changed to `GitHub`

**Pass/Fail Criteria:**

- [ ] No console errors on load
- [ ] Login form renders fully
- [ ] All form elements are interactive
- [ ] Social buttons render (GitHub button)

---

### Flow 2: Empty/Initial State

**Expected Behavior:**

1. After login, user sees Prompt tab
2. AI input area is ready
3. No crash with empty data
4. All panels handle null gracefully

**Components Tested:**

- ✅ PromptInput (renders without data)
- ✅ OrchestrationView (handles null intentPlan)
- ✅ IntentPlanPanel (shows "No orchestration generated yet")
- ✅ ComponentGraphPanel (shows "No nodes found")
- ✅ WiringPanel (shows "No wiring generated yet")

**Pass/Fail Criteria:**

- [ ] No white screen crashes
- [ ] Empty state messages appear
- [ ] UI is responsive

---

### Flow 3: AI Project Generation

**Expected Behavior:**

1. User enters prompt ("Create a smoke detector...")
2. Clicks "Generate Code"
3. Loading state shows "Assembling..."
4. Backend generates project
5. Data flows through orchestration view

**Potential Issues (FIXED):**

- Null property access → ✅ All use optional chaining (`?.`)
- Undefined array maps → ✅ All use `items?.length > 0` checks

**Pass/Fail Criteria:**

- [ ] Loading spinner shows
- [ ] Tab switches to orchestration
- [ ] All panels populate with data
- [ ] No console errors during rendering

---

### Flow 4: Blocked Pipeline State

**Expected Behavior:**

1. When compilation is blocked
2. PipelineBlockedPanel renders at top
3. Shows "Pipeline halted" message
4. Shows fatal reason
5. Red alert icon displays correctly

**Potential Issues (FIXED):**

- ❌ `OctagonX` icon doesn't exist → ✅ Changed to `AlertOctagon`

**Component:** PipelineBlockedPanel.jsx

- Line 2: Now imports `AlertOctagon`
- Line 17: Now renders `<AlertOctagon ... />`

**Pass/Fail Criteria:**

- [ ] No icon import error
- [ ] Alert octagon renders
- [ ] Blocked state displays correctly
- [ ] Fatal reason shown

---

### Flow 5: Intent Plan Visualization

**Expected Behavior:**

1. OrchestrationView displays Intent Plan
2. Shows 9 sections with data:
   - Conditions
   - Compound Conditions
   - Generated Expressions
   - Resolved Modules
   - Actions
   - Dependencies
   - Networking
   - Sensors
   - Outputs
3. All sections render with proper null handling

**Safety Features:**

- ✅ All items use `items?.length ?? 0`
- ✅ Empty states show "None detected"
- ✅ Safe rendering of object properties

**Pass/Fail Criteria:**

- [ ] All 9 sections display
- [ ] Data maps correctly
- [ ] No undefined.map crashes
- [ ] Empty items show gracefully

---

### Flow 6: Component Graph Display

**Expected Behavior:**

1. ComponentGraphPanel renders
2. Shows Inputs (Sensors) → Logic → Events → Outputs flow
3. Connectors display between sections
4. Generated expressions show at bottom
5. No crash when data missing

**Safety Features:**

- ✅ `const sensors = graphData?.sensors ?? []`
- ✅ Safe item display with `displayGraphItem()`
- ✅ Empty state: "No nodes found"

**Pass/Fail Criteria:**

- [ ] All nodes display
- [ ] Connectors visible
- [ ] Empty nodes handled gracefully
- [ ] No rendering crashes

---

### Flow 7: Wiring Plan Display

**Expected Behavior:**

1. WiringPanel renders table
2. Shows Component → Pin → ESP32 Pin mapping
3. Handles various data structures:
   - `wiringData` as array
   - `wiringData.wiringPlan` as array
   - `wiringData.plan` as array
4. Empty state shows "No wiring generated yet"

**Safety Features:**

- ✅ Array type checking
- ✅ Multiple data path support
- ✅ Safe `.length` checks
- ✅ Empty state rendering

**Pass/Fail Criteria:**

- [ ] Table renders correctly
- [ ] All rows display
- [ ] Empty state shows when no data
- [ ] No table rendering crashes

---

### Flow 8: GPIO Conflict Display

**Expected Behavior:**

1. GPIOConflictPanel shows when conflicts exist
2. Displays:
   - Conflict pin
   - Severity level (fatal/warning)
   - Conflict type
   - Affected components
   - Detailed message
3. Returns null when no conflicts

**Safety Features:**

- ✅ Null check: `if (!conflicts || conflicts.length === 0) return null`
- ✅ Safe array iteration
- ✅ Safe property access with fallbacks

**Pass/Fail Criteria:**

- [ ] Conflicts display when present
- [ ] Panel hidden when no conflicts
- [ ] Severity colors correct
- [ ] Component avatars show

---

### Flow 9: Build Pipeline Status

**Expected Behavior:**

1. BuildPipelineStatus shows 5 steps:
   - GPIO / Validation
   - Orchestration
   - Firmware Assembly
   - Compiling Build
   - Flash to Device
2. Each step shows correct status icon:
   - ✓ for success
   - ⚙ spinning for pending
   - ✗ for error
   - ⊙ for blocked
   - > > for skipped
3. Status updates as pipeline progresses

**Safety Features:**

- ✅ State resolution fallback logic
- ✅ Null-safe status access
- ✅ Default icons for unknown states

**Pass/Fail Criteria:**

- [ ] All 5 steps display
- [ ] Icons render correctly
- [ ] Status text updates
- [ ] Blocked state shows with reason

---

### Flow 10: Code Editor Tab

**Expected Behavior:**

1. Editor tab shows Monaco editor
2. Displays generated C++ code
3. Syntax highlighting works
4. Word wrap enabled
5. Mini map disabled

**Pass/Fail Criteria:**

- [ ] Monaco loads
- [ ] Code displays
- [ ] Editing works
- [ ] No console errors

---

### Flow 11: Compile Flow

**Expected Behavior:**

1. User clicks "Compile" button
2. Button shows "Compiling..."
3. Compile request sent to backend
4. Logs update in real-time
5. Success or failure status shown
6. Compile button disabled if blocked

**Safety Features:**

- ✅ Check `compileBlocked` state
- ✅ Show reason why compile is blocked
- ✅ Safe error handling

**Pass/Fail Criteria:**

- [ ] Compile button works
- [ ] Loading state shows
- [ ] Logs update
- [ ] Success/failure displays
- [ ] Blocked state respected

---

### Flow 12: Flash to Device

**Expected Behavior:**

1. FlashPanel shows port selection
2. Ports dropdown loads available ports
3. Refresh button works
4. Flash button activates when compile ready
5. Progress bar updates during flashing
6. Phase labels update (connecting → erasing → uploading → verifying → completed)
7. Error display if flash fails

**Safety Features:**

- ✅ Port selection is safe
- ✅ State tracking correct
- ✅ Error handling robust
- ✅ Serial reconnect safe

**Pass/Fail Criteria:**

- [ ] Ports load
- [ ] Flash button works when ready
- [ ] Progress updates
- [ ] Phase transitions smooth
- [ ] Error display clear

---

### Flow 13: Serial Monitor

**Expected Behavior:**

1. After successful flash
2. Serial port connects automatically
3. Terminal shows incoming data
4. Auto-scrolls to latest
5. Shows connection/disconnection messages
6. Reconnect button works if disconnected

**Safety Features:**

- ✅ Log aggregation safe
- ✅ Scroll ref handling
- ✅ Connection state tracking

**Pass/Fail Criteria:**

- [ ] Serial data displays
- [ ] Auto-scroll works
- [ ] Reconnect functional
- [ ] Connection messages show

---

### Flow 14: Action Orchestration Panel

**Expected Behavior:**

1. Shows action orchestration data
2. Displays:
   - Nodes count
   - Conditions count
   - Actions count
   - Timers count
3. Generated code statistics:
   - Includes, Globals, Setup, Loop counts
4. Timing requirements table
5. State variables display
6. Code preview (first 10 lines of loop)
7. Graph structure visualization

**Safety Features:**

- ✅ Null snapshot handling
- ✅ Safe array iteration
- ✅ Object key existence checks
- ✅ Empty state messages

**Pass/Fail Criteria:**

- [ ] All stats display
- [ ] Timing panel shows
- [ ] State variables display
- [ ] Code preview renders
- [ ] No undefined crashes

---

### Flow 15: Board Profile Panel

**Expected Behavior:**

1. Displays selected board profile
2. Shows chip name and FQBN
3. Lists reserved/unavailable pins
4. Shows onboard peripherals
5. Displays capability warnings

**Safety Features:**

- ✅ Null profile handling
- ✅ Empty array checks
- ✅ Safe property access
- ✅ Fallback display

**Pass/Fail Criteria:**

- [ ] Profile displays correctly
- [ ] Pins listed safely
- [ ] Peripherals shown
- [ ] Warnings display

---

## CONSOLE ERROR CHECK

After each flow, verify:

- [ ] No "Cannot read property ... of undefined"
- [ ] No "OctagonX is not exported"
- [ ] No "Github is not exported"
- [ ] No ".map is not a function"
- [ ] No "Cannot iterate over undefined"
- [ ] No React rendering errors

---

## FINAL VALIDATION

**All Flows Must:**

1. ✅ Render without crashes
2. ✅ Display correct data
3. ✅ Handle null/undefined gracefully
4. ✅ Show appropriate empty states
5. ✅ Have no console errors
6. ✅ Be interactive and responsive

**Green Light Conditions:**

- No icon import crashes
- All panels render safely
- Empty states handled
- Data flows correctly
- UI responsive throughout
- Serial/compile/flash workflows operational
