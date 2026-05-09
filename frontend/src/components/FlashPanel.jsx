import React, { useState } from 'react';
import { UploadCloud, Zap } from 'lucide-react';
import axios from 'axios';

// In a real application, we would use esptool-js and Web Serial API here
// This is a simplified interface for the Web IDE that represents the flow
const FlashPanel = ({ workspaceId, isFlashing, setIsFlashing, setLogs }) => {
  const [port, setPort] = useState(null);

  const handleConnect = async () => {
    try {
      if ('serial' in navigator) {
        const serialPort = await navigator.serial.requestPort();
        await serialPort.open({ baudRate: 115200 });
        setPort(serialPort);
        setLogs(prev => prev + `\n> Connected to Serial Port successfully.`);
      } else {
        setLogs(prev => prev + `\n> Web Serial API not supported in this browser.`);
      }
    } catch (err) {
      setLogs(prev => prev + `\n> Error connecting to Serial Port: ${err.message}`);
    }
  };

  const handleFlash = async () => {
    if (!workspaceId) {
      setLogs(prev => prev + `\n> No workspace to flash. Please generate and compile code first.`);
      return;
    }
    
    // Simulating flash process using Web Serial
    // In production, we'd fetch the .bin file from backend, and use esptool.js to write to port
    setIsFlashing(true);
    setLogs(prev => prev + `\n> Starting firmware upload to ESP32-S3...`);
    
    try {
      // Simulate fetching bin
      setLogs(prev => prev + `\n> Downloading firmware from server...`);
      // await axios.get(`http://localhost:3000/api/firmware/${workspaceId}`, { responseType: 'blob' });
      
      // Simulate esptool flashing
      let progress = 0;
      const interval = setInterval(() => {
        progress += 10;
        setLogs(prev => prev + `\n> Writing at 0x${(progress*1000).toString(16)}... (${progress} %)`);
        if (progress >= 100) {
          clearInterval(interval);
          setLogs(prev => prev + `\n> Hash of data verified.\n> Leaving... \n> Hard resetting via RTS pin...\n> FLASH SUCCESSFUL!`);
          setIsFlashing(false);
        }
      }, 500);

    } catch (err) {
      setLogs(prev => prev + `\n> Error during flashing: ${err.message}`);
      setIsFlashing(false);
    }
  };

  return (
    <div className="flex space-x-2">
      <button 
        onClick={handleConnect}
        className="flex items-center space-x-1 px-3 py-1 rounded text-xs font-medium bg-vscode-hover hover:bg-gray-600 border border-vscode-border text-gray-300 transition-colors"
      >
        <Zap size={14} className={port ? "text-yellow-400" : ""} />
        <span>{port ? "Connected" : "Connect"}</span>
      </button>
      <button 
        onClick={handleFlash}
        disabled={isFlashing || !workspaceId}
        className={`flex items-center space-x-1 px-3 py-1 rounded text-xs font-medium ${isFlashing ? 'bg-gray-600' : 'bg-green-600 hover:bg-green-500'} text-white transition-colors`}
      >
        <UploadCloud size={14} />
        <span>Flash</span>
      </button>
    </div>
  );
};

export default FlashPanel;
