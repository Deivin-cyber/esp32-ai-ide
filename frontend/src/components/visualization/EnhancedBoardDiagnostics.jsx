import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, CheckCircle, AlertCircle, Zap } from 'lucide-react';
import { formatBoardDiagnostics, detectPinCapabilities } from './VisualizationUtils';

/**
 * Enhanced Board Diagnostics Panel
 * 
 * Displays board-level diagnostics:
 * - Reserved pins with boot/JTAG/USB purpose
 * - Unavailable peripherals
 * - ADC restrictions
 * - Pin-mode violations
 * - WiFi/ADC2 conflicts
 * - Board capability warnings
 */
const EnhancedBoardDiagnostics = ({ 
  boardProfile = {}, 
  boardDiagnostics = {},
  gpioAllocations = {},
  intentPlan = {}
}) => {
  const diagnostics = useMemo(() => {
    return formatBoardDiagnostics(boardDiagnostics, boardProfile);
  }, [boardDiagnostics, boardProfile]);

  // Extract reserved pin purposes
  const reservedPinDetails = useMemo(() => {
    const gpio = boardProfile.gpio || {};
    const details = [];

    if (Array.isArray(gpio.strapping)) {
      details.push({
        pins: gpio.strapping,
        purpose: 'Boot Strapping',
        icon: '🔧',
        severity: 'critical',
      });
    }
    if (Array.isArray(gpio.jtag)) {
      details.push({
        pins: gpio.jtag,
        purpose: 'JTAG Debug',
        icon: '🐛',
        severity: 'high',
      });
    }
    if (Array.isArray(gpio.usb)) {
      details.push({
        pins: gpio.usb,
        purpose: 'USB Serial',
        icon: '📱',
        severity: 'high',
      });
    }
    if (Array.isArray(gpio.uart)) {
      details.push({
        pins: gpio.uart,
        purpose: 'UART Debug',
        icon: '📡',
        severity: 'medium',
      });
    }

    return details;
  }, [boardProfile]);

  // Detect ADC restrictions
  const adcRestrictions = useMemo(() => {
    const restrictions = [];
    const gpio = boardProfile.gpio || {};

    if (Array.isArray(gpio.adc1)) {
      restrictions.push({
        type: 'ADC1',
        pins: gpio.adc1,
        restriction: 'Always available',
        severity: 'info',
      });
    }
    if (Array.isArray(gpio.adc2)) {
      const hasWiFi = intentPlan?.features?.includes('WiFi') || 
                      intentPlan?.resolvedModules?.some(m => m.id === 'WiFi');
      restrictions.push({
        type: 'ADC2',
        pins: gpio.adc2,
        restriction: hasWiFi ? '⚠ BLOCKED - WiFi enabled' : 'Available',
        severity: hasWiFi ? 'warning' : 'info',
      });
    }

    return restrictions;
  }, [boardProfile, intentPlan]);

  // Detect capability warnings
  const capabilityWarnings = useMemo(() => {
    const warnings = [];

    // Check for insufficient PWM pins
    const pwmCount = boardProfile?.gpio?.pwmCapable?.length;
    if (pwmCount !== undefined && pwmCount < 5) {
      warnings.push({
        icon: '⚡',
        title: 'Limited PWM Pins',
        description: `Only ${pwmCount} PWM-capable pins available. May limit LED/motor control.`,
        severity: 'warning',
      });
    }

    // Check for input-only limitations
    const inputOnly = boardProfile?.gpio?.inputOnly || [];
    if (inputOnly.length > 0) {
      warnings.push({
        icon: '📍',
        title: 'Input-Only Pins',
        description: `${inputOnly.length} pins (GPIO ${inputOnly.join(', ')}) can only be used as inputs.`,
        severity: 'info',
      });
    }

    // Check for reserved pins
    const reserved = boardProfile?.gpio?.reserved || [];
    if (reserved.length > 10) {
      warnings.push({
        icon: '🔒',
        title: 'High Pin Reservation',
        description: `${reserved.length} pins are reserved. Limited GPIO availability for user projects.`,
        severity: 'warning',
      });
    }

    return warnings;
  }, [boardProfile]);

  // Conflict detection
  const hasConflicts = (boardDiagnostics?.conflictedPins || []).length > 0;
  const hasWarnings = (boardDiagnostics?.warnings || []).length > 0;
  const allGood = !hasConflicts && !hasWarnings;

  const DiagnosticCard = ({ icon: Icon, title, items, severity = 'info', count }) => {
    const severityConfig = {
      critical: {
        bgFrom: 'from-red-950',
        bgTo: 'to-red-900',
        border: 'border-red-600/50',
        text: 'text-red-300',
        bg: 'bg-red-500/10',
      },
      error: {
        bgFrom: 'from-red-950',
        bgTo: 'to-red-900',
        border: 'border-red-600/50',
        text: 'text-red-300',
        bg: 'bg-red-500/10',
      },
      warning: {
        bgFrom: 'from-orange-950',
        bgTo: 'to-orange-900',
        border: 'border-orange-600/50',
        text: 'text-orange-300',
        bg: 'bg-orange-500/10',
      },
      success: {
        bgFrom: 'from-emerald-950',
        bgTo: 'to-emerald-900',
        border: 'border-emerald-600/50',
        text: 'text-emerald-300',
        bg: 'bg-emerald-500/10',
      },
      info: {
        bgFrom: 'from-blue-950',
        bgTo: 'to-blue-900',
        border: 'border-blue-600/50',
        text: 'text-blue-300',
        bg: 'bg-blue-500/10',
      },
    };

    const config = severityConfig[severity] || severityConfig.info;

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={`bg-gradient-to-br ${config.bgFrom} ${config.bgTo} border ${config.border} rounded-lg p-4`}
      >
        <div className="flex items-start justify-between mb-3">
          <div className="flex items-start space-x-3">
            <Icon className={`w-5 h-5 ${config.text} flex-shrink-0 mt-0.5`} />
            <div>
              <h3 className={`text-sm font-bold ${config.text}`}>{title}</h3>
              {count !== undefined && (
                <p className="text-xs text-gray-400 mt-0.5">{count} item(s)</p>
              )}
            </div>
          </div>
        </div>

        {Array.isArray(items) && items.length > 0 && (
          <div className="ml-8 space-y-2">
            {items.map((item, idx) => (
              <motion.div
                key={idx}
                initial={{ opacity: 0, x: -5 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: idx * 0.05 }}
                className="text-xs text-gray-200"
              >
                {typeof item === 'string' ? (
                  <p>• {item}</p>
                ) : (
                  <div className="space-y-1">
                    {item.pins && (
                      <p className="font-mono text-blue-300">
                        GPIO: {Array.isArray(item.pins) ? item.pins.join(', ') : item.pins}
                      </p>
                    )}
                    {item.purpose && (
                      <p className="font-semibold text-gray-300">{item.purpose}</p>
                    )}
                    {item.type && (
                      <p className="font-semibold text-gray-300">{item.type}</p>
                    )}
                    {item.restriction && (
                      <p className="text-gray-300">→ {item.restriction}</p>
                    )}
                    {item.description && (
                      <p className="text-gray-300">→ {item.description}</p>
                    )}
                  </div>
                )}
              </motion.div>
            ))}
          </div>
        )}
      </motion.div>
    );
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
      className="p-6 bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl"
    >
      {/* Header */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent flex items-center">
          <Zap className="w-6 h-6 mr-2 text-cyan-400" />
          Board Diagnostics &amp; Capabilities
        </h2>
        <p className="text-sm text-gray-400 mt-1">
          {boardProfile?.name || 'Board'} hardware restrictions and warnings
        </p>
      </div>

      {/* Status Summary */}
      {(allGood || hasConflicts || hasWarnings) && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mb-4 p-3 rounded-lg border ${
            allGood ? 'bg-emerald-500/10 border-emerald-500/30' :
            hasConflicts ? 'bg-red-500/10 border-red-500/30' :
            'bg-orange-500/10 border-orange-500/30'
          }`}
        >
          <p className={`text-sm font-semibold flex items-center space-x-2 ${
            allGood ? 'text-emerald-300' :
            hasConflicts ? 'text-red-300' :
            'text-orange-300'
          }`}>
            {allGood ? (
              <>
                <CheckCircle className="w-4 h-4" />
                <span>No board conflicts detected</span>
              </>
            ) : hasConflicts ? (
              <>
                <AlertTriangle className="w-4 h-4" />
                <span>Board conflicts detected - review required</span>
              </>
            ) : (
              <>
                <AlertCircle className="w-4 h-4" />
                <span>Board warnings - review recommended</span>
              </>
            )}
          </p>
        </motion.div>
      )}

      {/* Diagnostics Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Reserved Pins */}
        {reservedPinDetails.map((detail, idx) => (
          <DiagnosticCard
            key={idx}
            icon={AlertTriangle}
            title={detail.purpose}
            items={[detail]}
            severity={detail.severity}
            count={detail.pins.length}
          />
        ))}

        {/* ADC Restrictions */}
        {adcRestrictions.length > 0 && (
          <DiagnosticCard
            icon={Zap}
            title="ADC Channels"
            items={adcRestrictions}
            severity={adcRestrictions.some(r => r.severity === 'warning') ? 'warning' : 'info'}
            count={adcRestrictions.length}
          />
        )}

        {/* Capability Warnings */}
        {capabilityWarnings.map((warning, idx) => (
          <DiagnosticCard
            key={idx}
            icon={AlertCircle}
            title={warning.title}
            items={[{ description: warning.description }]}
            severity={warning.severity}
          />
        ))}

        {/* Conflicts */}
        {hasConflicts && (
          <DiagnosticCard
            icon={AlertTriangle}
            title="Pin Conflicts"
            items={boardDiagnostics.conflictedPins?.map(pin => `GPIO ${pin}`) || []}
            severity="critical"
            count={boardDiagnostics.conflictedPins?.length}
          />
        )}
      </div>

      {/* Board Info Summary */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2 }}
        className="mt-6 p-4 bg-slate-700/30 rounded-lg border border-slate-600/50"
      >
        <div className="text-sm font-semibold text-gray-300 mb-3">Board Capabilities:</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 text-xs">
          <div>
            <span className="text-gray-400">Total GPIO:</span>
            <span className="ml-2 font-bold text-cyan-300">
              {Number.isInteger(boardProfile?.gpio?.max)
                ? boardProfile.gpio.max - (boardProfile.gpio.min ?? 0) + 1
                : 'Unknown'}
            </span>
          </div>
          <div>
            <span className="text-gray-400">Available:</span>
            <span className="ml-2 font-bold text-emerald-300">
              {Number.isInteger(boardProfile?.gpio?.max)
                ? boardProfile.gpio.max - (boardProfile.gpio.min ?? 0) + 1 - diagnostics.unavailablePins.length
                : 'Unknown'}
            </span>
          </div>
          <div>
            <span className="text-gray-400">ADC1 Pins:</span>
            <span className="ml-2 font-bold text-blue-300">
              {boardProfile?.gpio?.adc1?.length ?? 'Unknown'}
            </span>
          </div>
          <div>
            <span className="text-gray-400">PWM Pins:</span>
            <span className="ml-2 font-bold text-purple-300">
              {boardProfile?.gpio?.pwmCapable?.length ?? 'Unknown'}
            </span>
          </div>
        </div>
      </motion.div>

      {/* No Issues State */}
      {Object.values(diagnostics).every(arr => !Array.isArray(arr) || arr.length === 0) && 
       reservedPinDetails.length === 0 &&
       capabilityWarnings.length === 0 && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="p-8 text-center text-gray-400"
        >
          <CheckCircle className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">
            Board diagnostics will appear here after project generation
          </p>
        </motion.div>
      )}
    </motion.div>
  );
};

export default EnhancedBoardDiagnostics;
