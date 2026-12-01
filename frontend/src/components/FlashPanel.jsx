import React, { useState, useEffect, useCallback } from 'react';
import { UploadCloud, RefreshCw, Radio, Unplug, Cable } from 'lucide-react';
import axios from 'axios';

import { API_BASE } from '../api';

const PHASE_LABELS = {
  connecting: 'Connecting',
  erasing: 'Erasing flash',
  uploading: 'Uploading',
  verifying: 'Verifying',
  completed: 'Completed',
  failed: 'Failed',
};

const FlashPanel = ({
  workspaceId,
  isFlashing,
  setIsFlashing,
  setLogs,
  flashPhase,
  flashProgress,
  flashError,
  onFlashRequestError,
  serialConnected,
  serialPort,
  onReconnectSerial,
  compileReady,
}) => {
  const [ports, setPorts] = useState([]);
  const [selectedPort, setSelectedPort] = useState('');
  const [portsLoading, setPortsLoading] = useState(false);
  const [portsError, setPortsError] = useState(null);

  const refreshPorts = useCallback(async () => {
    setPortsLoading(true);
    setPortsError(null);
    try {
      const res = await axios.get(`${API_BASE}/ports`);
      const list = res.data.ports || [];
      setPorts(list);
      if (list.length > 0 && !selectedPort) {
        setSelectedPort(list[0].path);
      } else if (selectedPort && !list.some((p) => p.path === selectedPort)) {
        setSelectedPort(list[0]?.path || '');
      }
    } catch (err) {
      setPortsError(err.message);
      setLogs((prev) => prev + `\n> Failed to list serial ports: ${err.message}`);
    } finally {
      setPortsLoading(false);
    }
  }, [selectedPort, setLogs]);

  useEffect(() => {
    refreshPorts();
    const interval = setInterval(refreshPorts, 5000);
    return () => clearInterval(interval);
  }, [refreshPorts]);

  const handleFlash = async () => {
    if (!workspaceId) {
      setLogs((prev) => prev + '\n> No workspace. Generate and compile firmware first.');
      return;
    }
    if (!selectedPort) {
      setLogs((prev) => prev + '\n> Select a serial port before flashing.');
      return;
    }
    if (!compileReady) {
      setLogs((prev) => prev + '\n> Compile firmware before flashing.');
      return;
    }

    setIsFlashing(true);
    setLogs((prev) => prev + `\n> Requesting flash to ${selectedPort}...`);

    try {
      const res = await axios.post(`${API_BASE}/flash`, {
        workspaceId,
        port: selectedPort,
      });

      if (!res?.data?.success) {
        onFlashRequestError?.(res?.data?.error || 'Upload request was rejected.');
        setLogs((prev) => prev + `\n> Flash rejected: ${res?.data?.error || 'Unknown error'}`);
        setIsFlashing(false);
      }
    } catch (err) {
      const data = err?.response?.data;
      const msg = data?.error || err?.message || 'Unknown error';
      onFlashRequestError?.(msg);
      const type = data?.errorType ? ` [${data.errorType}]` : '';
      setLogs((prev) => prev + `\n> Flash request failed${type}: ${msg}`);
      setIsFlashing(false);
    }
  };

  const handleStopMonitor = async () => {
    if (!workspaceId) return;
    try {
      await axios.post(`${API_BASE}/serial-monitor/stop`, { workspaceId });
      setLogs((prev) => prev + '\n> Serial monitor stopped.');
    } catch (err) {
      setLogs((prev) => prev + `\n> Error stopping monitor: ${err.message}`);
    }
  };

  const phaseLabel = flashPhase ? PHASE_LABELS[flashPhase] || flashPhase : null;
  const showProgress = isFlashing && flashPhase === 'uploading' && typeof flashProgress === 'number';

  return (
    <div className="flex items-center space-x-2">
      <div className="flex items-center space-x-1">
        <select
          value={selectedPort}
          onChange={(e) => setSelectedPort(e.target.value)}
          disabled={isFlashing || portsLoading}
          className="px-2 py-1 rounded text-xs bg-vscode-hover border border-vscode-border text-gray-300 max-w-[140px] truncate"
          title={selectedPort || 'Select serial port'}
        >
          {ports.length === 0 ? (
            <option value="">No ports</option>
          ) : (
            ports.map((p) => (
              <option key={p.path} value={p.path}>
                {p.friendlyName || p.path}
                {p.manufacturer ? ` (${p.manufacturer})` : ''}
              </option>
            ))
          )}
        </select>
        <button
          onClick={refreshPorts}
          disabled={portsLoading}
          className="p-1 rounded hover:bg-vscode-hover border border-vscode-border text-gray-400"
          title="Refresh ports"
        >
          <RefreshCw size={12} className={portsLoading ? 'animate-spin' : ''} />
        </button>
      </div>

      <button
        onClick={handleFlash}
        disabled={isFlashing || !workspaceId || !selectedPort || !compileReady}
        className={`flex items-center space-x-1 px-3 py-1 rounded text-xs font-medium ${
          isFlashing ? 'bg-gray-600' : 'bg-green-600 hover:bg-green-500'
        } text-white transition-colors disabled:opacity-50`}
        title={!compileReady ? 'Compile first' : 'Flash firmware'}
      >
        <UploadCloud size={14} />
        <span>{isFlashing ? phaseLabel || 'Flashing' : 'Flash'}</span>
      </button>

      {showProgress && (
        <span className="text-[10px] text-green-400 tabular-nums">{flashProgress}%</span>
      )}

      {flashError && !isFlashing && (
        <span className="text-[10px] text-red-400 max-w-[120px] truncate" title={flashError}>
          {flashError}
        </span>
      )}

      {serialConnected ? (
        <button
          onClick={handleStopMonitor}
          className="flex items-center space-x-1 px-2 py-1 rounded text-xs bg-vscode-hover border border-green-600/50 text-green-400"
          title={`Monitor: ${serialPort}`}
        >
          <Radio size={12} className="animate-pulse" />
          <span>Monitor</span>
        </button>
      ) : workspaceId && flashPhase === 'completed' ? (
        <button
          onClick={onReconnectSerial}
          className="flex items-center space-x-1 px-2 py-1 rounded text-xs bg-vscode-hover border border-yellow-600/50 text-yellow-400 hover:bg-gray-700"
          title="Reconnect serial monitor"
        >
          <Cable size={12} />
          <span>Reconnect</span>
        </button>
      ) : null}

      {serialConnected && (
        <button
          onClick={handleStopMonitor}
          className="p-1 rounded text-gray-400 hover:text-red-400"
          title="Disconnect monitor"
        >
          <Unplug size={12} />
        </button>
      )}

      {portsError && (
        <span className="text-[10px] text-red-400" title={portsError}>
          Ports?
        </span>
      )}
    </div>
  );
};

export default FlashPanel;
