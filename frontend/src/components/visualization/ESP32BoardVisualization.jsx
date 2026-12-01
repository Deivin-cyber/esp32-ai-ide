import React, { useState, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Cpu, AlertCircle } from 'lucide-react';
import {
  getBoardLayout,
  getPinState,
  getPinStateVisuals,
  detectPinCapabilities,
  formatGPIOAllocation,
} from './VisualizationUtils';

/**
 * ESP32 Board Visualization Component
 * 
 * Renders interactive ESP32 board with:
 * - Live pin state visualization (allocated, reserved, conflict, available)
 * - Color-coded pin types (GPIO, ADC, PWM, etc.)
 * - Hover tooltips with allocation details
 * - Component name mapping
 * - Real-time updates from backend
 */
const ESP32BoardVisualization = ({ 
  boardProfile, 
  gpioAllocations = {}, 
  boardDiagnostics = {},
  intentPlan = {}
}) => {
  const [hoveredPin, setHoveredPin] = useState(null);
  const boardLayout = useMemo(() => getBoardLayout(boardProfile?.id || 'esp32-s3-devkit'), [boardProfile?.id]);

  const renderPin = (pinConfig) => {
    const state = getPinState(pinConfig.num, gpioAllocations, boardProfile, boardDiagnostics);
    const stateVisuals = getPinStateVisuals(state);
    const allocation = gpioAllocations[pinConfig.num];
    const capabilities = detectPinCapabilities(pinConfig.num, boardProfile);
    const isHovered = hoveredPin === pinConfig.num;

    const containerVariants = {
      rest: { scale: 1 },
      hover: { scale: 1.15, zIndex: 50 },
    };

    const tooltipVariants = {
      hidden: { opacity: 0, y: -8, scale: 0.9 },
      visible: { opacity: 1, y: 0, scale: 1 },
    };

    return (
      <motion.div
        key={pinConfig.num}
        className="relative"
        variants={containerVariants}
        initial="rest"
        animate={isHovered ? 'hover' : 'rest'}
        onMouseEnter={() => setHoveredPin(pinConfig.num)}
        onMouseLeave={() => setHoveredPin(null)}
      >
        {/* Pin Badge */}
        <div
          className={`
            w-10 h-10 rounded-lg border-2 flex items-center justify-center
            cursor-pointer transition-all duration-200 relative group
            ${stateVisuals.bgColor} ${stateVisuals.borderColor}
            shadow-lg hover:shadow-2xl
          `}
          aria-label={`GPIO ${pinConfig.num}: ${state}${allocation ? `, ${allocation.component}` : ''}`}
          role="img"
        >
          <span className={`text-xs font-bold ${stateVisuals.textColor}`}>
            {pinConfig.num}
          </span>
          <div className="absolute inset-0 rounded-lg bg-gradient-to-br opacity-0 group-hover:opacity-10 transition-opacity pointer-events-none" />
        </div>

        {/* Hover Tooltip */}
        {isHovered && (
          <motion.div
            className="absolute bottom-full mb-3 left-1/2 -translate-x-1/2 w-64 z-50"
            variants={tooltipVariants}
            initial="hidden"
            animate="visible"
            exit="hidden"
          >
            <div className="bg-gray-900 border border-gray-700 rounded-lg p-3 shadow-2xl">
              {/* Header */}
              <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-white">GPIO {pinConfig.num}</span>
                <span className={`px-2 py-0.5 text-xs rounded font-semibold ${stateVisuals.bgColor}`}>
                  {state.toUpperCase()}
                </span>
              </div>

              {/* Capabilities */}
              <div className="mb-2">
                <div className="text-xs text-gray-400 font-semibold mb-1">Capabilities:</div>
                <div className="flex flex-wrap gap-1">
                  {capabilities.map((cap, i) => (
                    <span key={i} className="text-xs bg-blue-500/20 text-blue-300 px-2 py-0.5 rounded">
                      {cap}
                    </span>
                  ))}
                </div>
              </div>

              {/* Allocation Info */}
              {allocation && (
                <div className="mb-2 border-t border-gray-700 pt-2">
                  <div className="text-xs text-gray-400 font-semibold mb-1">Allocated to:</div>
                  <div className="text-sm text-emerald-300 font-mono">{allocation.component}</div>
                  {allocation.reason && (
                    <div className="text-xs text-gray-300 mt-1">{allocation.reason}</div>
                  )}
                </div>
              )}

              {/* Status Icon */}
              <div className="flex items-center space-x-1 text-xs text-gray-400 mt-2">
                <span>{stateVisuals.icon}</span>
                <span>{stateVisuals.tooltip}</span>
              </div>
            </div>
          </motion.div>
        )}
      </motion.div>
    );
  };

  // Group pins by row for layout
  const rows = [[], []];
  boardLayout.pins.forEach(pin => {
    if (rows[pin.row]) {
      rows[pin.row].push(pin);
    }
  });

  // Count allocations and conflicts
  const allocatedCount = Object.keys(gpioAllocations).length;
  const conflictCount = boardDiagnostics?.conflictedPins?.length || 0;
  const reservedCount = boardProfile?.gpio?.reserved?.length || 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="p-6 bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl"
    >
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent flex items-center">
              <Cpu className="w-6 h-6 mr-2 text-cyan-400" />
              {boardProfile?.name || 'ESP32-S3-DevKit'} Pin Layout
            </h2>
            <p className="text-sm text-gray-400 mt-1">
              {boardProfile?.description || 'Interactive hardware mapping'}
            </p>
          </div>
          <div className="px-3 py-1 rounded-full bg-cyan-500/20 border border-cyan-500/30 text-xs text-cyan-300 animate-pulse">
            Live Mapping
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-4 gap-3">
          <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-lg p-2">
            <div className="text-xs text-emerald-400 font-semibold">Allocated</div>
            <div className="text-lg font-bold text-emerald-300">{allocatedCount}</div>
          </div>
          <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-2">
            <div className="text-xs text-red-400 font-semibold">Conflicts</div>
            <div className="text-lg font-bold text-red-300">{conflictCount}</div>
          </div>
          <div className="bg-gray-500/10 border border-gray-500/30 rounded-lg p-2">
            <div className="text-xs text-gray-400 font-semibold">Reserved</div>
            <div className="text-lg font-bold text-gray-300">{reservedCount}</div>
          </div>
          <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-2">
            <div className="text-xs text-blue-400 font-semibold">Available</div>
            <div className="text-lg font-bold text-blue-300">
              {(boardProfile?.gpio?.max || 48) - allocatedCount - reservedCount}
            </div>
          </div>
        </div>
      </div>

      {/* Board Visualization */}
      <div className="bg-black/30 border border-slate-700/50 rounded-xl p-8 overflow-x-auto">
        <div className="min-w-max">
          {rows.map((row, rowIdx) => (
            <div key={rowIdx} className="flex gap-2 mb-4 justify-center items-center">
              {row.map(pin => renderPin(pin))}
            </div>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-5 gap-3">
        {[
          { state: 'allocated', label: 'Allocated' },
          { state: 'available', label: 'Available' },
          { state: 'reserved', label: 'Reserved' },
          { state: 'conflict', label: 'Conflict' },
          { state: 'unavailable', label: 'Unavailable' },
        ].map(item => {
          const visuals = getPinStateVisuals(item.state);
          return (
            <div key={item.state} className="flex items-center space-x-2">
              <div className={`w-3 h-3 rounded ${visuals.bgColor}`} />
              <span className="text-xs text-gray-400">{item.label}</span>
            </div>
          );
        })}
      </div>

      {/* Diagnostics */}
      {(conflictCount > 0 || boardDiagnostics?.warnings?.length > 0) && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-4 p-4 bg-orange-500/10 border border-orange-500/30 rounded-lg flex items-start space-x-3"
        >
          <AlertCircle className="w-5 h-5 text-orange-400 flex-shrink-0 mt-0.5" />
          <div>
            <p className="text-sm font-semibold text-orange-300">Board Status</p>
            {conflictCount > 0 && (
              <p className="text-xs text-orange-200 mt-1">
                ⚠ {conflictCount} pin conflict(s) detected - review allocation strategy
              </p>
            )}
            {boardDiagnostics?.warnings?.map((warning, i) => (
              <p key={i} className="text-xs text-orange-200 mt-1">
                ⚠ {warning}
              </p>
            ))}
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};

export default ESP32BoardVisualization;
