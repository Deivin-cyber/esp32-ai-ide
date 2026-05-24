/**
 * Action Emitters - Generate executable C++ code for each action type
 * 
 * Each emitter handles:
 * - Global variable declarations
 * - Setup code
 * - Loop code (non-blocking)
 * - Safety validation
 */

class ActionEmitterFactory {
  /** @type {import('./symbolRegistry')|null} */
  static symbolRegistry = null;

  static resolvePinSymbol(pinOrComponentId) {
    if (!pinOrComponentId) return null;
    if (this.symbolRegistry) {
      if (this.symbolRegistry.isPinSymbol(pinOrComponentId)) {
        return pinOrComponentId;
      }
      return this.symbolRegistry.getPinSymbol(pinOrComponentId);
    }
    if (/_PIN$/i.test(pinOrComponentId)) return pinOrComponentId;
    return `${String(pinOrComponentId).toUpperCase()}_PIN`;
  }

  static getEmitter(actuatorType) {
    const emitters = {
      'LED': LEDActionEmitter,
      'Relay': RelayActionEmitter,
      'Buzzer': BuzzerActionEmitter,
      'Servo': ServoActionEmitter,
      'OLED': OLEDActionEmitter,
      'Telegram': TelegramActionEmitter,
      'WiFi': WiFiActionEmitter
    };

    const EmitterClass = emitters[actuatorType];
    if (!EmitterClass) {
      throw new Error(`No emitter found for actuator type: ${actuatorType}`);
    }
    return new EmitterClass();
  }
}

/**
 * Base emitter class
 */
class BaseActionEmitter {
  constructor(actuatorType) {
    this.actuatorType = actuatorType;
  }

  /**
   * Emit global variable declarations
   */
  emitGlobals(config = {}) {
    return [];
  }

  /**
   * Emit setup code (runs once)
   */
  emitSetup(config = {}) {
    return [];
  }

  /**
   * Emit loop code (non-blocking)
   */
  emitLoop(config = {}) {
    return [];
  }

  /**
   * Emit code for turning on
   */
  emitOn(pinName, config = {}) {
    return [];
  }

  /**
   * Emit code for turning off
   */
  emitOff(pinName, config = {}) {
    return [];
  }

  /**
   * Validate safety
   */
  validate(config = {}) {
    return { safe: true, warnings: [] };
  }
}

/**
 * LED Action Emitter
 */
class LEDActionEmitter extends BaseActionEmitter {
  constructor() {
    super('LED');
  }

  emitGlobals(config = {}) {
    const pin = ActionEmitterFactory.resolvePinSymbol(config.pin || 'LED');
    const globalName = config.globalName || 'ledState';
    return [
      `boolean ${globalName} = false;`,
      `unsigned long ledOnTime = 0;`,
      `unsigned long ledOffTime = 0;`,
      `boolean blinkActive = false;`
    ];
  }

  emitSetup(config = {}) {
    const pin = ActionEmitterFactory.resolvePinSymbol(config.pin || 'LED');
    return [
      `pinMode(${pin}, OUTPUT);`,
      `digitalWrite(${pin}, LOW);`
    ];
  }

  /**
   * Generate non-blocking LED blink logic
   */
  emitBlink(pinName, intervalMs, duration = null) {
    const lines = [];
    const prefix = ActionEmitterFactory.symbolRegistry?.getLocalPrefix(pinName) || pinName.toLowerCase();
    const stateVar = `${prefix}State`;
    const timerVar = `${prefix}Timer`;
    const blinkIntervalVar = `${prefix}BlinkInterval`;
    const blinkEndVar = `${prefix}BlinkEnd`;

    lines.push(`// Blink LED ${pinName} every ${intervalMs}ms${duration ? ` for ${duration}ms` : ''}`);
    lines.push(`static unsigned long ${timerVar} = 0;`);
    if (duration) {
      lines.push(`static unsigned long ${blinkEndVar} = 0;`);
    }
    lines.push(`static boolean ${stateVar} = false;`);
    lines.push(`static boolean blinkStarted_${pinName} = false;`);
    lines.push('');
    lines.push(`if (!blinkStarted_${pinName}) {`);
    lines.push(`  ${timerVar} = millis();`);
    if (duration) {
      lines.push(`  ${blinkEndVar} = millis() + ${duration};`);
    }
    lines.push(`  blinkStarted_${pinName} = true;`);
    lines.push('}');
    lines.push('');
    if (duration) {
      lines.push(`if (millis() < ${blinkEndVar}) {`);
    }
    lines.push(`  if (millis() - ${timerVar} >= ${intervalMs}) {`);
    lines.push(`    ${stateVar} = !${stateVar};`);
    lines.push(`    digitalWrite(${pinName}, ${stateVar} ? HIGH : LOW);`);
    lines.push(`    ${timerVar} = millis();`);
    lines.push(`  }`);
    if (duration) {
      lines.push(`} else {`);
      lines.push(`  digitalWrite(${pinName}, LOW);`);
      lines.push(`  blinkStarted_${pinName} = false;`);
      lines.push(`}`);
    }

    return lines;
  }

  emitOn(pinName, config = {}) {
    return [
      `digitalWrite(${pinName}, HIGH);`,
      `Serial.println("LED ${pinName}: ON");`
    ];
  }

  emitOff(pinName, config = {}) {
    return [
      `digitalWrite(${pinName}, LOW);`,
      `Serial.println("LED ${pinName}: OFF");`
    ];
  }

  validate(config = {}) {
    const warnings = [];
    if (config.isBlocking) {
      warnings.push('LED operation is non-blocking');
    }
    return { safe: true, warnings };
  }
}

/**
 * Relay Action Emitter
 */
class RelayActionEmitter extends BaseActionEmitter {
  constructor() {
    super('Relay');
  }

  emitGlobals(config = {}) {
    return [
      `boolean relayState = false;`,
      `unsigned long relayActivatedTime = 0;`,
      `unsigned long relayDuration = 0;`
    ];
  }

  emitSetup(config = {}) {
    const pin = ActionEmitterFactory.resolvePinSymbol(config.pin || 'Relay');
    return [
      `pinMode(${pin}, OUTPUT);`,
      `digitalWrite(${pin}, LOW);`
    ];
  }

  /**
   * Generate relay ON with auto-shutoff after duration
   */
  emitActivateWithDuration(pinName, durationMs) {
    const lines = [];
    const prefix = ActionEmitterFactory.symbolRegistry?.getLocalPrefix(pinName) || pinName.toLowerCase();
    const timerVar = `${prefix}Timer`;
    const endVar = `${prefix}End`;

    lines.push(`// Activate relay ${pinName} for ${durationMs}ms`);
    lines.push(`digitalWrite(${pinName}, HIGH);`);
    lines.push(`static unsigned long ${timerVar} = 0;`);
    lines.push(`static unsigned long ${endVar} = 0;`);
    lines.push(`static boolean activated_${pinName} = false;`);
    lines.push('');
    lines.push(`if (!activated_${pinName}) {`);
    lines.push(`  ${timerVar} = millis();`);
    lines.push(`  ${endVar} = millis() + ${durationMs};`);
    lines.push(`  activated_${pinName} = true;`);
    lines.push(`}`);
    lines.push('');
    lines.push(`if (millis() >= ${endVar}) {`);
    lines.push(`  digitalWrite(${pinName}, LOW);`);
    lines.push(`  activated_${pinName} = false;`);
    lines.push(`}`);

    return lines;
  }

  emitOn(pinName, config = {}) {
    return [
      `digitalWrite(${pinName}, HIGH);`,
      `Serial.println("Relay ${pinName}: ON");`
    ];
  }

  emitOff(pinName, config = {}) {
    return [
      `digitalWrite(${pinName}, LOW);`,
      `Serial.println("Relay ${pinName}: OFF");`
    ];
  }

  validate(config = {}) {
    const warnings = [];
    if (!config.maxActivations) {
      warnings.push('Consider setting max activations to prevent relay wear');
    }
    return { safe: true, warnings };
  }
}

/**
 * Buzzer Action Emitter
 */
class BuzzerActionEmitter extends BaseActionEmitter {
  constructor() {
    super('Buzzer');
  }

  emitGlobals(config = {}) {
    return [
      `boolean buzzerActive = false;`,
      `unsigned long buzzerOnTime = 0;`,
      `unsigned long buzzerOffTime = 0;`,
      `int buzzerPattern = 0; // 0=continuous, 1=pulse, 2=pattern`
    ];
  }

  emitSetup(config = {}) {
    const pin = ActionEmitterFactory.resolvePinSymbol(config.pin || 'Buzzer');
    return [
      `pinMode(${pin}, OUTPUT);`,
      `digitalWrite(${pin}, LOW);`
    ];
  }

  /**
   * Generate continuous buzzer with auto-shutoff
   */
  emitBeepForDuration(pinName, durationMs) {
    const lines = [];
    const prefix = ActionEmitterFactory.symbolRegistry?.getLocalPrefix(pinName) || pinName.toLowerCase();
    const timerVar = `${prefix}Timer`;
    const endVar = `${prefix}End`;

    lines.push(`// Beep buzzer ${pinName} for ${durationMs}ms`);
    lines.push(`digitalWrite(${pinName}, HIGH);`);
    lines.push(`static unsigned long ${timerVar} = 0;`);
    lines.push(`static unsigned long ${endVar} = 0;`);
    lines.push(`static boolean beepStarted_${pinName} = false;`);
    lines.push('');
    lines.push(`if (!beepStarted_${pinName}) {`);
    lines.push(`  ${timerVar} = millis();`);
    lines.push(`  ${endVar} = millis() + ${durationMs};`);
    lines.push(`  beepStarted_${pinName} = true;`);
    lines.push(`}`);
    lines.push('');
    lines.push(`if (millis() >= ${endVar}) {`);
    lines.push(`  digitalWrite(${pinName}, LOW);`);
    lines.push(`  beepStarted_${pinName} = false;`);
    lines.push(`}`);

    return lines;
  }

  /**
   * Generate buzzer pulse pattern (on/off pattern)
   */
  emitPulsePattern(pinName, onMs, offMs, repeatCount) {
    const lines = [];
    const prefix = ActionEmitterFactory.symbolRegistry?.getLocalPrefix(pinName) || pinName.toLowerCase();
    const stateVar = `${prefix}PulseState`;
    const timerVar = `${prefix}PulseTimer`;
    const countVar = `${prefix}PulseCount`;

    lines.push(`// Pulse buzzer ${pinName}: ${onMs}ms ON, ${offMs}ms OFF, repeat ${repeatCount}x`);
    lines.push(`static boolean ${stateVar} = false;`);
    lines.push(`static unsigned long ${timerVar} = 0;`);
    lines.push(`static int ${countVar} = 0;`);
    lines.push(`static boolean pulseStarted_${pinName} = false;`);
    lines.push('');
    lines.push(`if (!pulseStarted_${pinName}) {`);
    lines.push(`  ${timerVar} = millis();`);
    lines.push(`  ${stateVar} = true;`);
    lines.push(`  ${countVar} = 0;`);
    lines.push(`  pulseStarted_${pinName} = true;`);
    lines.push(`}`);
    lines.push('');
    lines.push(`if (${countVar} < ${repeatCount}) {`);
    lines.push(`  if (${stateVar} && (millis() - ${timerVar} >= ${onMs})) {`);
    lines.push(`    digitalWrite(${pinName}, LOW);`);
    lines.push(`    ${stateVar} = false;`);
    lines.push(`    ${timerVar} = millis();`);
    lines.push(`  } else if (!${stateVar} && (millis() - ${timerVar} >= ${offMs})) {`);
    lines.push(`    digitalWrite(${pinName}, HIGH);`);
    lines.push(`    ${stateVar} = true;`);
    lines.push(`    ${timerVar} = millis();`);
    lines.push(`    ${countVar}++;`);
    lines.push(`  }`);
    lines.push(`} else {`);
    lines.push(`  digitalWrite(${pinName}, LOW);`);
    lines.push(`  pulseStarted_${pinName} = false;`);
    lines.push(`}`);

    return lines;
  }

  emitOn(pinName, config = {}) {
    return [
      `digitalWrite(${pinName}, HIGH);`,
      `Serial.println("Buzzer ${pinName}: ON");`
    ];
  }

  emitOff(pinName, config = {}) {
    return [
      `digitalWrite(${pinName}, LOW);`,
      `Serial.println("Buzzer ${pinName}: OFF");`
    ];
  }

  validate(config = {}) {
    const warnings = [];
    if (!config.maxDuration) {
      warnings.push('Buzzer should have max duration to prevent excessive noise');
    }
    return { safe: true, warnings };
  }
}

/**
 * Servo Action Emitter
 */
class ServoActionEmitter extends BaseActionEmitter {
  constructor() {
    super('Servo');
  }

  emitGlobals(config = {}) {
    return [
      `#include <Servo.h>`,
      `Servo servo;`,
      `int servoPin = ${config.pin || 15};`,
      `int currentServoAngle = 90;`,
      `unsigned long servoMoveStartTime = 0;`,
      `int targetServoAngle = 90;`,
      `boolean servoMoving = false;`
    ];
  }

  emitSetup(config = {}) {
    const pin = config.pin || 15;
    return [
      `servo.attach(${pin});`,
      `servo.write(90);`
    ];
  }

  /**
   * Generate smooth servo movement to angle
   */
  emitMoveToAngle(pinName, targetAngle, speedDegreesPerSecond = 60) {
    const lines = [];
    const msPerDegree = 1000 / speedDegreesPerSecond;

    lines.push(`// Move servo ${pinName} to ${targetAngle}° at ${speedDegreesPerSecond}°/s`);
    lines.push(`static unsigned long servoMoveTime_${pinName} = 0;`);
    lines.push(`static int servoTarget_${pinName} = ${targetAngle};`);
    lines.push(`static boolean servoMoving_${pinName} = false;`);
    lines.push('');
    lines.push(`if (!servoMoving_${pinName}) {`);
    lines.push(`  servoMoveTime_${pinName} = millis();`);
    lines.push(`  servoMoving_${pinName} = true;`);
    lines.push(`}`);
    lines.push('');
    lines.push(`unsigned long elapsed = millis() - servoMoveTime_${pinName};`);
    lines.push(`int stepDegrees = (elapsed / ${msPerDegree});`);
    lines.push(`int newAngle = currentServoAngle + stepDegrees;`);
    lines.push('');
    lines.push(`if ((currentServoAngle < ${targetAngle} && newAngle >= ${targetAngle}) ||`);
    lines.push(`    (currentServoAngle > ${targetAngle} && newAngle <= ${targetAngle})) {`);
    lines.push(`  servo.write(${targetAngle});`);
    lines.push(`  currentServoAngle = ${targetAngle};`);
    lines.push(`  servoMoving_${pinName} = false;`);
    lines.push(`} else {`);
    lines.push(`  servo.write(newAngle);`);
    lines.push(`  currentServoAngle = newAngle;`);
    lines.push(`}`);

    return lines;
  }

  validate(config = {}) {
    const warnings = [];
    if (!config.minAngle || !config.maxAngle) {
      warnings.push('Consider setting servo angle limits for safety');
    }
    return { safe: true, warnings };
  }
}

/**
 * OLED Action Emitter
 */
class OLEDActionEmitter extends BaseActionEmitter {
  constructor() {
    super('OLED');
  }

  emitGlobals(config = {}) {
    return [
      `#include <Wire.h>`,
      `#include <Adafruit_SSD1306.h>`,
      `#define SCREEN_WIDTH 128`,
      `#define SCREEN_HEIGHT 64`,
      `Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);`,
      `unsigned long lastOLEDUpdate = 0;`,
      `int oledRefreshMs = 500;`
    ];
  }

  emitSetup(config = {}) {
    return [
      `if (!display.begin(SSD1306_SWITCHCAPVCC, 0x3C)) {`,
      `  Serial.println(F("SSD1306 allocation failed"));`,
      `  for(;;); // Halt on error`,
      `}`,
      `display.setTextSize(1);`,
      `display.setTextColor(SSD1306_WHITE);`,
      `display.clearDisplay();`,
      `display.setCursor(0, 0);`,
      `display.println("Initializing...");`,
      `display.display();`
    ];
  }

  /**
   * Generate non-blocking display update
   */
  emitDisplayText(text, line = 0) {
    const lines = [];
    lines.push(`// Display text on OLED`);
    lines.push(`if (millis() - lastOLEDUpdate >= oledRefreshMs) {`);
    lines.push(`  display.clearDisplay();`);
    lines.push(`  display.setCursor(0, ${line * 8});`);
    lines.push(`  display.println("${text}");`);
    lines.push(`  display.display();`);
    lines.push(`  lastOLEDUpdate = millis();`);
    lines.push(`}`);

    return lines;
  }

  validate(config = {}) {
    return { safe: true, warnings: ['OLED requires I2C connection'] };
  }
}

/**
 * Telegram Action Emitter
 */
class TelegramActionEmitter extends BaseActionEmitter {
  constructor() {
    super('Telegram');
  }

  emitGlobals(config = {}) {
    return [
      `#include <WiFi.h>`,
      `#include <WiFiClientSecure.h>`,
      `#include <UniversalTelegramBot.h>`,
      `String telegramBotToken = "${config.botToken || 'YOUR_BOT_TOKEN'}";`,
      `String telegramChatId = "${config.chatId || 'YOUR_CHAT_ID'}";`,
      `WiFiClientSecure telegramClient;`,
      `UniversalTelegramBot bot(telegramBotToken, telegramClient);`,
      `unsigned long lastTelegramCheck = 0;`,
      `unsigned long lastTelegramSend = 0;`,
      `int telegramCheckInterval = 1000; // Check every 1s`,
      `int telegramSendCooldown = 5000; // Wait 5s between sends`
    ];
  }

  emitSetup(config = {}) {
    return [
      `telegramClient.setInsecure();`,
      `Serial.println("Telegram initialized");`
    ];
  }

  /**
   * Generate non-blocking alert send
   */
  emitSendAlert(message) {
    const lines = [];
    lines.push(`// Send Telegram alert (non-blocking with cooldown)`);
    lines.push(`if (millis() - lastTelegramSend >= telegramSendCooldown) {`);
    lines.push(`  if (bot.sendMessage(telegramChatId, "${message}", "")) {`);
    lines.push(`    Serial.println("Telegram alert sent");`);
    lines.push(`    lastTelegramSend = millis();`);
    lines.push(`  }`);
    lines.push(`}`);

    return lines;
  }

  validate(config = {}) {
    const errors = [];
    if (!config.botToken) errors.push('Telegram bot token required');
    if (!config.chatId) errors.push('Telegram chat ID required');
    return { 
      safe: errors.length === 0, 
      warnings: ['Ensure WiFi is configured before Telegram'] 
    };
  }
}

/**
 * WiFi Action Emitter
 */
class WiFiActionEmitter extends BaseActionEmitter {
  constructor() {
    super('WiFi');
  }

  emitGlobals(config = {}) {
    return [
      `#include <WiFi.h>`,
      `const char* wifiSSID = "${config.ssid || 'YOUR_SSID'}";`,
      `const char* wifiPassword = "${config.password || 'YOUR_PASSWORD'}";`,
      `boolean wifiConnected = false;`,
      `unsigned long lastWiFiCheck = 0;`,
      `int wifiCheckInterval = 10000; // Check every 10s`
    ];
  }

  emitSetup(config = {}) {
    return [
      `Serial.print("Connecting to WiFi: ");`,
      `Serial.println(wifiSSID);`,
      `WiFi.begin(wifiSSID, wifiPassword);`,
      `int attempts = 0;`,
      `while (WiFi.status() != WL_CONNECTED && attempts < 20) {`,
      `  delay(500);`,
      `  Serial.print(".");`,
      `  attempts++;`,
      `}`,
      `if (WiFi.status() == WL_CONNECTED) {`,
      `  Serial.println("\\nWiFi connected!");`,
      `  Serial.print("IP: ");`,
      `  Serial.println(WiFi.localIP());`,
      `  wifiConnected = true;`,
      `} else {`,
      `  Serial.println("\\nWiFi connection failed");`,
      `}`
    ];
  }

  /**
   * Generate WiFi status check (non-blocking)
   */
  emitMonitorConnection() {
    const lines = [];
    lines.push(`// Monitor WiFi connection (non-blocking)`);
    lines.push(`if (millis() - lastWiFiCheck >= wifiCheckInterval) {`);
    lines.push(`  if (WiFi.status() != WL_CONNECTED) {`);
    lines.push(`    Serial.println("WiFi disconnected, reconnecting...");`);
    lines.push(`    WiFi.reconnect();`);
    lines.push(`    wifiConnected = false;`);
    lines.push(`  } else if (!wifiConnected) {`);
    lines.push(`    Serial.println("WiFi reconnected");`);
    lines.push(`    wifiConnected = true;`);
    lines.push(`  }`);
    lines.push(`  lastWiFiCheck = millis();`);
    lines.push(`}`);

    return lines;
  }

  validate(config = {}) {
    const warnings = [];
    if (!config.ssid) warnings.push('WiFi SSID not configured');
    if (!config.password) warnings.push('WiFi password not configured');
    return { safe: true, warnings };
  }
}

module.exports = {
  ActionEmitterFactory,
  BaseActionEmitter,
  LEDActionEmitter,
  RelayActionEmitter,
  BuzzerActionEmitter,
  ServoActionEmitter,
  OLEDActionEmitter,
  TelegramActionEmitter,
  WiFiActionEmitter
};
