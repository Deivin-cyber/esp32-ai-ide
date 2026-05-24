const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs-extra');

const FLASH_PHASES = [
  'connecting',
  'erasing',
  'uploading',
  'verifying',
  'completed',
  'failed',
];

const UPLOAD_TIMEOUT_MS = 120000;

class Esp32Flasher {
  constructor() {
    this.fqbn = 'esp32:esp32:esp32s3';
    this.workspacesDir = path.join(__dirname, '../workspaces');
  }

  /**
   * Flash compiled firmware to the device via arduino-cli upload (esptool under the hood).
   * @param {object} options
   * @param {string} options.workspaceId
   * @param {string} options.port - Serial port path (e.g. COM3, /dev/ttyUSB0)
   * @param {string} options.binPath - Path to compiled .bin (used for validation only)
   * @param {function} options.onPhase - (phase, meta) => void
   * @param {function} options.onLog - (line) => void
   */
  async flash({ workspaceId, port, binPath, onPhase, onLog }) {
    if (!port) {
      const err = new Error('Serial port is required');
      err.errorType = 'MISSING_PORT';
      throw err;
    }

    if (!binPath || !(await fs.pathExists(binPath))) {
      const err = new Error('Firmware binary not found. Compile the project first.');
      err.errorType = 'INVALID_FIRMWARE';
      throw err;
    }

    const projectDir = path.join(this.workspacesDir, workspaceId);
    const buildPath = path.join(projectDir, 'build');

    if (!(await fs.pathExists(buildPath))) {
      const err = new Error('Build directory missing. Recompile the project.');
      err.errorType = 'INVALID_FIRMWARE';
      throw err;
    }

    onPhase?.('connecting', { port });
    onLog?.(`> Connecting to ${port}...`);

    const cmd = 'arduino-cli';
    const args = [
      'upload',
      '-p',
      port,
      '--fqbn',
      this.fqbn,
      '--input-dir',
      buildPath,
      projectDir,
    ];

    return new Promise((resolve, reject) => {
      let currentPhase = 'connecting';
      let uploadProgress = 0;
      let sawVerify = false;
      let stderrBuffer = '';

      const proc = spawn(cmd, args, { shell: process.platform === 'win32' });
      let timedOut = false;

      const timeout = setTimeout(() => {
        timedOut = true;
        proc.kill('SIGTERM');
        const err = new Error('Upload timed out after 120 seconds');
        err.errorType = 'UPLOAD_TIMEOUT';
        reject(err);
      }, UPLOAD_TIMEOUT_MS);

      const setPhase = (phase, meta = {}) => {
        if (phase === currentPhase && phase !== 'uploading') return;
        currentPhase = phase;
        onPhase?.(phase, meta);
      };

      const handleLine = (line) => {
        const trimmed = line.trim();
        if (!trimmed) return;
        onLog?.(`> ${trimmed}`);

        const lower = trimmed.toLowerCase();

        if (
          lower.includes('connecting') ||
          lower.includes('serial port') ||
          lower.includes('chip is') ||
          lower.includes('uploading stub')
        ) {
          setPhase('connecting');
        } else if (lower.includes('erasing') || lower.includes('erase flash')) {
          setPhase('erasing');
        } else if (lower.includes('writing at') || lower.includes('wrote')) {
          setPhase('uploading');
          const pctMatch = trimmed.match(/\((\d+)\s*%?\)/);
          if (pctMatch) {
            uploadProgress = parseInt(pctMatch[1], 10);
            onPhase?.('uploading', { progress: uploadProgress });
          }
        } else if (lower.includes('hash of data verified') || lower.includes('verifying')) {
          sawVerify = true;
          setPhase('verifying');
        } else if (
          lower.includes('hard resetting') ||
          lower.includes('leaving') ||
          lower.includes('done uploading')
        ) {
          setPhase('verifying', { progress: 100 });
        }
      };

      proc.stdout.on('data', (data) => {
        data
          .toString()
          .split(/\r?\n/)
          .forEach(handleLine);
      });

      proc.stderr.on('data', (data) => {
        const text = data.toString();
        stderrBuffer += text;
        text.split(/\r?\n/).forEach(handleLine);
      });

      proc.on('error', (err) => {
        clearTimeout(timeout);
        if (err.code === 'ENOENT') {
          const e = new Error(
            'arduino-cli not found on PATH. Install Arduino CLI to flash firmware.'
          );
          e.errorType = 'MISSING_TOOL';
          reject(e);
          return;
        }
        err.errorType = classifySpawnError(err, stderrBuffer);
        reject(err);
      });

      proc.on('close', (code) => {
        clearTimeout(timeout);
        if (timedOut) return;

        if (code === 0) {
          setPhase('completed', { progress: 100 });
          onLog?.('> Flash completed successfully.');
          resolve({ success: true, phase: 'completed' });
          return;
        }

        const err = buildFlashError(code, stderrBuffer, port);
        setPhase('failed', { errorType: err.errorType });
        reject(err);
      });
    });
  }
}

function classifySpawnError(err, stderr) {
  const combined = `${err.message}\n${stderr}`.toLowerCase();
  if (combined.includes('busy') || combined.includes('access is denied')) {
    return 'PORT_BUSY';
  }
  if (
    combined.includes('could not open port') ||
    combined.includes('no serial data') ||
    combined.includes('failed to connect') ||
    combined.includes('device is not functioning')
  ) {
    return 'DEVICE_DISCONNECTED';
  }
  if (combined.includes('no such file') || combined.includes('cannot find')) {
    return 'MISSING_BOARD';
  }
  return 'FLASH_FAILED';
}

function buildFlashError(code, stderr, port) {
  const combined = stderr.toLowerCase();
  let errorType = 'FLASH_FAILED';
  let message = `Flash failed with exit code ${code}`;

  if (combined.includes('busy') || combined.includes('access is denied')) {
    errorType = 'PORT_BUSY';
    message = `Port ${port} is busy. Close Serial Monitor or other apps using this port.`;
  } else if (
    combined.includes('could not open port') ||
    combined.includes('no serial data') ||
    combined.includes('failed to connect') ||
    combined.includes('a fatal error occurred')
  ) {
    errorType = 'DEVICE_DISCONNECTED';
    message = 'Device disconnected or not responding. Check USB cable and boot mode.';
  } else if (
    combined.includes('verification failed') ||
    combined.includes('invalid head') ||
    (combined.includes('verify') && !combined.includes('hash of data verified'))
  ) {
    errorType = 'VERIFY_FAILED';
    message = 'Firmware verification failed after upload.';
  } else if (
    combined.includes("can't open device") ||
    combined.includes('not found') ||
    combined.includes('no such file or directory')
  ) {
    errorType = 'MISSING_BOARD';
    message = `Board not found on port ${port}. Select the correct port and try again.`;
  } else if (combined.includes('timed out') || combined.includes('timeout')) {
    errorType = 'UPLOAD_TIMEOUT';
    message = 'Upload timed out. Try a lower baud rate or reconnect the device.';
  }

  const err = new Error(message);
  err.errorType = errorType;
  err.exitCode = code;
  err.stderr = stderr;
  return err;
}

module.exports = { Esp32Flasher: new Esp32Flasher(), FLASH_PHASES };
