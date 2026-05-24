const { SerialPort } = require('serialport');

/**
 * List available serial ports (COM/tty) on the host.
 */
async function listSerialPorts() {
  const ports = await SerialPort.list();
  return ports.map((p) => ({
    path: p.path,
    manufacturer: p.manufacturer || null,
    vendorId: p.vendorId || null,
    productId: p.productId || null,
    serialNumber: p.serialNumber || null,
    friendlyName: p.friendlyName || p.path,
    pnpId: p.pnpId || null,
  }));
}

module.exports = { listSerialPorts };
