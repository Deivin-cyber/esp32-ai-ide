# ESP32-S3 AI IDE handoff

Verified on November 30, 2026. Existing local changes are still in the working tree on `master`. This session did not commit or push anything.

## Run locally

From the repository root, install any missing dependencies with `npm.cmd --prefix backend ci` and `npm.cmd --prefix frontend ci`. Start each server in its own PowerShell terminal.

```powershell
npm.cmd --prefix backend start
npm.cmd --prefix frontend run dev
```

Open `http://localhost:5173/`. The default API base is `http://localhost:3000/api`. If those ports are already occupied, start the servers on separate ports. Use one terminal for each line group.

```powershell
$env:PORT = '3012'
npm.cmd --prefix backend start
```

```powershell
$env:VITE_API_BASE = 'http://localhost:3012/api'
npm.cmd --prefix frontend run dev -- --port 5176 --strictPort
```

## Browser results

Chrome used the already-running services on ports 5173 and 3000. With the ESP32-S3 DevKit selected, I submitted `Create an LED project with LED pin 4` and then `Move LED to pin 5` in the same workspace.

| View | Initial generation | After follow-up |
| --- | --- | --- |
| `main.ino` editor | `const int LED_PIN = 4;` | `const int LED_PIN = 5;` |
| Hardware Wiring Guide | Standard LED output on pin 4 | Standard LED output on pin 5 |
| Orchestration board visualization | GPIO 4 allocated to LED | GPIO 5 allocated to LED, GPIO 4 available |

The workspace ID stayed `esp32_project_58d00fa0`. The dashboard completed both requests without a runtime error. Firmware compilation, flashing, and physical board behavior were outside this check.

Both fresh processes reported ready on ports 5176 and 3012, but Chrome timed out reaching port 5176 from this session. The running backend on port 3000 predated the new parsing fix for phrases like `LED on GPIO 4`. The backend regression test verified that syntax against the current source.

## Fixes and checks

- Keep the orchestration dashboard safe while project data and build status are loading.
- Index GPIO allocations by actual pin for the board and explainability views. Give the graph readable module labels with their allocated pins.
- Display unknown board capabilities as unknown and suppress the zero-PWM warning when capability data is missing.
- Accept explicit GPIO wording such as `LED on GPIO 4` and retain support for `LED to pin 5`.
- Share `VITE_API_BASE` across frontend API consumers and let Vite use the selected dev port for hot reload.
- `npm.cmd --prefix frontend run build` passed. Vite emitted a Browserslist data freshness warning.
- `npm.cmd --prefix backend run test:orchestration` passed all five cases, including the new explicit-GPIO check for generated code, wiring, and allocation.
- `node --check backend/server.js` and `git diff --check` passed.

## Beginner workspace redesign

The main navigation is now **Project → Wiring → Code → Test & Debug**. Project retains the same workspace through follow-ups and shows the parts, connections, and validation messages. Wiring includes the external LED resistor and ground connections and puts pin diagnostics beside matching connections. Code retains Monaco and the real compile endpoint, adds sketch download, and surfaces the first compiler issue above the editor. Test & Debug tracks compile, upload, and student-reported hardware behavior independently. Orchestration opens directly from Project.

### Verification of the redesign

- A fresh frontend and backend answered HTTP requests on ports 5184 and 3024. Using the fresh backend and the exact prompts `Create an LED project with LED on GPIO 4.` and `Move LED to pin 5`, the same workspace advanced to revision 2. The returned source, wiring, and allocation data agreed at GPIO 4 and then GPIO 5. GPIO 4 was absent from the revised allocation.
- Chrome timed out on the fresh frontend at port 5183. The browser smoke test used the existing Vite frontend on 5173, which served the redesigned source, and the existing backend on 3000. That older backend initially chose GPIO 2 for the exact GPIO 4 prompt.
- After `Move LED to pin 5` in that browser workspace, Monaco showed `const int LED_PIN = 5;`, the Wiring table showed GPIO 5 and GND, and the board diagram showed GPIO 5 allocated and GPIO 4 available. One click from Project opened Orchestration and showed the same pin state.
- In Test & Debug, **LED doesn’t blink** recorded a student-reported hardware result and advised disconnecting USB power and checking the LED’s long leg through the 330 Ω resistor to GPIO 5. Compilation and upload still showed **Not compiled** and **Not uploaded**.
- `npm.cmd --prefix frontend run build` passed with a Browserslist data freshness warning. `npm.cmd --prefix backend run test:orchestration` passed all five cases.
- Pending checks include repeating the entire browser flow against a fresh pair reachable from Chrome and checking the narrow-screen layout, sketch download, compiler-error rendering, and upload on a connected board.

## Demo readiness audit

The catalog currently has three named board profiles and one generic profile. The three named profiles are ESP32-S3 DevKitC-1, Seeed XIAO ESP32-S3, and ESP32-WROOM DevKit. They represent two chip families. The demo selector still includes Generic Custom Board. XIAO currently uses the generic ESP32-S3 FQBN in the app.

- The prompt `Use a PIR motion sensor and blink an LED when motion is detected` added MQ-2 on all three named profiles, although the prompt never requested it. DevKitC-1 produced code with a GPIO2 warning. XIAO and WROOM blocked generation because the chosen defaults were unavailable or restricted.
- With explicit pins, all three generated a PIR read and matching wiring rows. DevKitC-1 and XIAO used PIR GPIO4 and LED GPIO5. WROOM used PIR GPIO4 and LED GPIO18. The generated motion branch only sets the LED HIGH. It has no timed toggle or motion-ended reset. These sketches do not satisfy the blink behavior.
- The Wiring page represents generated allocations. Manually editing main.ino does not update it. The shared visualization uses a generic ESP32-S3 GPIO grid for every profile and does not match the official header layout. Seeed identifies GPIO4 as D3 and GPIO5 as D4. The current generated PIR wiring row only includes the signal wire. It omits module-specific power and ground.
- The component dataset contains three sensors (MQ-2, DHT11 and PIR) and three outputs (LED, buzzer and relay). Ten sensors and arbitrary sensor integration are outside the current catalog. The vendor examples validate individual API and wiring assumptions. They do not establish that the generated sketches work. In particular, review the MQ-2 analog voltage against the selected board input before connecting it.
- Arduino CLI compile attempts used installed Espressif core 3.3.8 and the targets esp32s3, XIAO_ESP32S3 and esp32. All three failed before processing the sketch because Windows could not launch the Xtensa compiler (Illegal System DLL Relocation). No board was flashed or physically tested.
- The redesigned workspace follows the project workflow and hides advanced orchestration behind its own entry. Generated main.ino still starts with an AI generator banner and contains debug metadata. Whether the overall app feels hand-designed is subjective.

References

- https://docs.espressif.com/projects/arduino-esp32/en/latest/api/gpio.html
- https://documentation.espressif.com/esp-dev-kits/en/latest/esp32s3/esp-dev-kits-en-master-esp32s3.pdf
- https://documentation.espressif.com/esp-dev-kits/en/latest/esp32/esp32-devkitc/user_guide.html
- https://wiki.seeedstudio.com/xiao_esp32s3_getting_started/
- https://learn.adafruit.com/pir-passive-infrared-proximity-motion-sensor/testing-a-pir
- https://github.com/adafruit/DHT-sensor-library/blob/master/examples/DHTtester/DHTtester.ino
- https://www.winsen-sensor.com/d/files/manual/mq-2.pdf

## Orchestration navigation update

The standalone Orchestration tab was removed. Project now shows the Intent Orchestration Plan, with sensors, conditions, actions, outputs, networking, and other features. Wiring now shows the generated condition-to-action graph and a depth-styled LED schematic with both terminals, a series resistor, the allocated GPIO and ground. The plan reflects generated project data rather than manual edits in Monaco.

Verified in Chrome with PIR on GPIO4 and LED on GPIO5. Project displayed Motion detected and Set LED high. Wiring displayed the same condition-to-action link and the two LED terminals. This UI check did not compile or flash firmware.

## Offline project planner

Recipes in backend/db/projectRecipes.json match whole phrases for Motion alarm, Blinking LED, and Temperature monitor. The generation endpoints require the selected board, return choices for ambiguous requests, and reject unsupported requests unless parts are selected manually. The selected recipe uses the existing allocator, module composer, action graph, and assembler. Available components loads catalog metadata from the backend with the bundled catalog as a fallback. Component requests are saved to backend/workspaces/component-requests.jsonl. Publishing is developer-managed through backend/db/components.json and the firmware module definitions because the application has no backend admin authorization. Restart the local Vite server after backend source or catalog changes.

- Fresh HTTP generation using ESP32-S3 DevKit and "Using ESP32, make a motion alarm." returned PIR on GPIO1 and active buzzer on GPIO4. The same pins appeared in sketch declarations, wiring rows, and the allocation data used by the GPIO map. The sketch contained one setup and one loop and wrote HIGH while motion was detected and LOW when motion cleared.
- Verified the API returns two choices for "motion alarm and blink an LED" and rejects "alarm". Planner checks also covered explicit recipe choice, no board, board conflict, conflicting manual parts, and manual LED selection.
- Verified a blinking LED on GPIO4 toggles every 250 ms, and DHT11 sketch code prints readings over serial and uses the allocated pin in DHTPIN.
- npm.cmd --prefix frontend run build passed. npm.cmd --prefix backend run test:orchestration passed all five existing tests.
- Arduino CLI compile for esp32:esp32:esp32s3 with core 3.3.8 was attempted. Windows failed to launch xtensa-esp32s3-elf-g++.exe with Illegal System DLL Relocation before compiling the sketch. Browser UI interaction, physical board behavior, and valid component-request submission remain unverified.
- Chrome verification was attempted, but the local browser automation connection was unavailable. The GPIO-map data was checked through the fresh API.

## Shared wiring diagram update

- The Wiring tab and expanded dialog use one SVG renderer. The ESP32-S3 header anchors live in the board profile. Component lead anchors use the artwork transforms, and the routing fans leads apart and runs through the spaces between printed header labels. The shared canvas palette keeps circuit text readable in both views.
- The bare DHT11 shows 3V3, DATA, GND, and open NC. Its 10 kΩ pull-up branches off the continuous DATA connection. The DHT11 pull-up and LED 330 Ω series resistor use the supplied resistor SVG with measured lead anchors. The resistor labels give the project values.
- The two-lead active buzzer shows its unavailable GPIO and missing rating/driver details next to the artwork. A link opens Project, where a follow-up such as "Move buzzer to GPIO 4" changes the assignment. Rejected explicit GPIO requests are preserved across unrelated revisions on the same board. The physical buzzer circuit remains unresolved until the buzzer rating and driver are specified.
- npm.cmd --prefix frontend run build passed. npm.cmd --prefix backend run test:orchestration passed all five tests.
- A Vite server-rendered SVG check compared the preview and dialog and exercised the screenshot circuit, both resistor instances and junctions, open NC, rejected GPIO26, valid GPIO4 for buzzer control, DHT11 DATA changing from GPIO1 to GPIO5, swapping the buzzer for Relay, omitting the pull-up for metadata without an external resistor, and schematic fallbacks for the other profiles.
- Interactive browser verification remains pending. The browser automation pipe was unavailable, and standalone headless Chrome failed to launch. Pixel-level label spacing, opening the dialog, and zoom/pan were not checked interactively. No firmware compilation or physical testing was performed for this update.
