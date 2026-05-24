const { SerialPort } = require('serialport');

/** @type {Map<string, { port: SerialPort, path: string }>} */
const activeMonitors = new Map();

/**
 * Start streaming serial output for a workspace.
 */
async function startSerialMonitor(workspaceId, portPath, { baudRate = 115200, onData, onError, onDisconnect } = {}) {
  await stopSerialMonitor(workspaceId);

  const port = new SerialPort({ path: portPath, baudRate, autoOpen: false });

  try {
    await port.open();
  } catch (err) {
    err.errorType = classifyPortError(err);
    throw err;
  }

  activeMonitors.set(workspaceId, { port, path: portPath });

  port.on('data', (chunk) => {
    onData?.(chunk.toString('utf8'));
  });

  port.on('error', (err) => {
    err.errorType = classifyPortError(err);
    onError?.(err);
  });

  port.on('close', () => {
    activeMonitors.delete(workspaceId);
    onDisconnect?.();
  });

  return { port, path: portPath };
}

async function stopSerialMonitor(workspaceId) {
  const session = activeMonitors.get(workspaceId);
  if (!session) return;

  return new Promise((resolve) => {
    if (!session.port.isOpen) {
      activeMonitors.delete(workspaceId);
      resolve();
      return;
    }
    session.port.close(() => {
      activeMonitors.delete(workspaceId);
      resolve();
    });
  });
}

function isMonitorActive(workspaceId) {
  return activeMonitors.has(workspaceId);
}

function getMonitorPort(workspaceId) {
  return activeMonitors.get(workspaceId)?.path || null;
}

function classifyPortError(err) {
  const msg = (err.message || '').toLowerCase();
  if (msg.includes('busy') || msg.includes('access is denied')) {
    return 'PORT_BUSY';
  }
  if (msg.includes('no such file') || msg.includes('cannot find') || msg.includes('not found')) {
    return 'MISSING_BOARD';
  }
  if (msg.includes('disconnected') || msg.includes('device is not functioning')) {
    return 'DEVICE_DISCONNECTED';
  }
  return 'SERIAL_MONITOR_ERROR';
}

module.exports = {
  startSerialMonitor,
  stopSerialMonitor,
  isMonitorActive,
  getMonitorPort,
};
