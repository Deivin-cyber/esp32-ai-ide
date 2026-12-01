import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Zap } from 'lucide-react';
import { getPipelineStageVisuals } from './VisualizationUtils';

/**
 * Enhanced Pipeline State Visualizer
 * 
 * Displays the 6-stage compilation pipeline with:
 * - Validation → Orchestration → Assembly → Compilation → Flashing → Ready
 * - Live animated progress
 * - Blocked/skipped state indicators
 * - Clear failure reasons
 * - SSE-driven updates
 */
const EnhancedPipelineState = ({ pipelineState = {}, buildStatus = {} }) => {
  const stages = useMemo(() => {
    return [
      {
        name: 'validation',
        key: 'validation',
        status: pipelineState.validation || buildStatus.validationStatus || 'idle',
      },
      {
        name: 'orchestration',
        key: 'orchestration',
        status: pipelineState.orchestration || buildStatus.orchestrationStatus || 'idle',
      },
      {
        name: 'assembly',
        key: 'assembly',
        status: pipelineState.assembly || buildStatus.firmwareGenerated || 'idle',
      },
      {
        name: 'compilation',
        key: 'compilation',
        status: pipelineState.compilation || buildStatus.compileStatus || 'idle',
      },
      {
        name: 'flashing',
        key: 'flashing',
        status: pipelineState.flashing || buildStatus.flashStatus || 'idle',
      },
    ];
  }, [pipelineState, buildStatus]);

  const canCompile = pipelineState.canCompile ?? true;
  const canFlash = pipelineState.canFlash ?? true;
  const fatalReason = pipelineState.fatalReason || '';

  const getStageState = (status) => {
    if (status === 'success') return 'success';
    if (status === 'failed' || status === 'error') return 'error';
    if (status === 'pending' || status === 'processing') return 'pending';
    if (status === 'blocked') return 'blocked';
    if (status === 'skipped') return 'skipped';
    return 'idle';
  };

  const getStageIcon = (state) => {
    switch (state) {
      case 'success':
        return '✓';
      case 'pending':
        return '◉';
      case 'error':
        return '✕';
      case 'blocked':
        return '⊘';
      case 'skipped':
        return '⊙';
      default:
        return '◯';
    }
  };

  const renderStage = (stage, index) => {
    const state = getStageState(stage.status);
    const visuals = getPipelineStageVisuals(stage.name);

    const bgColorMap = {
      success: 'from-emerald-900 to-emerald-800',
      pending: 'from-blue-900 to-blue-800',
      error: 'from-red-900 to-red-800',
      blocked: 'from-orange-900 to-orange-800',
      skipped: 'from-gray-900 to-gray-800',
      idle: 'from-slate-900 to-slate-800',
    };

    const borderColorMap = {
      success: 'border-emerald-600',
      pending: 'border-blue-600',
      error: 'border-red-600',
      blocked: 'border-orange-600',
      skipped: 'border-gray-600',
      idle: 'border-slate-600',
    };

    const textColorMap = {
      success: 'text-emerald-300',
      pending: 'text-blue-300',
      error: 'text-red-300',
      blocked: 'text-orange-300',
      skipped: 'text-gray-300',
      idle: 'text-slate-300',
    };

    const animationProps = state === 'pending' ? {
      animate: { scale: [1, 1.05, 1], opacity: [0.8, 1, 0.8] },
      transition: { duration: 2, repeat: Infinity },
    } : {};

    return (
      <motion.div
        key={stage.name}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: index * 0.1 }}
        {...animationProps}
        className="flex-1"
      >
        {/* Stage Container */}
        <div className={`bg-gradient-to-br ${bgColorMap[state]} border-2 ${borderColorMap[state]} rounded-xl p-4 text-center transition-all duration-300`}>
          {/* Stage Icon */}
          <motion.div
            className={`w-12 h-12 rounded-full bg-white/10 border-2 ${borderColorMap[state]} flex items-center justify-center mx-auto mb-3`}
            whileHover={{ scale: 1.1 }}
          >
            <span className={`text-2xl font-bold ${textColorMap[state]}`}>
              {getStageIcon(state)}
            </span>
          </motion.div>

          {/* Stage Name */}
          <h3 className={`text-sm font-bold ${textColorMap[state]} mb-1`}>
            {visuals.label}
          </h3>
          <p className="text-xs text-gray-400 mb-2">
            {visuals.description}
          </p>

          {/* Status Label */}
          <div className={`text-xs font-semibold px-2 py-1 rounded inline-block ${
            state === 'success' ? 'bg-emerald-500/30 text-emerald-200' :
            state === 'pending' ? 'bg-blue-500/30 text-blue-200 animate-pulse' :
            state === 'error' ? 'bg-red-500/30 text-red-200' :
            state === 'blocked' ? 'bg-orange-500/30 text-orange-200' :
            state === 'skipped' ? 'bg-gray-500/30 text-gray-200' :
            'bg-slate-500/30 text-slate-200'
          }`}>
            {state === 'idle' ? 'Waiting' : state.charAt(0).toUpperCase() + state.slice(1)}
          </div>
        </div>

        {/* Connector Arrow (if not last) */}
        {index < stages.length - 1 && (
          <motion.div
            className="flex justify-center my-3"
            animate={{
              x: [0, 2, 0],
            }}
            transition={{
              duration: 2,
              repeat: Infinity,
            }}
          >
            <div className="text-gray-600 text-lg">→</div>
          </motion.div>
        )}
      </motion.div>
    );
  };

  // Check if any stage is active
  const hasActiveStage = stages.some(s => getStageState(s.status) !== 'idle');

  // Check completion
  const allSuccess = stages.every(s => getStageState(s.status) === 'success');
  const hasError = stages.some(s => getStageState(s.status) === 'error');
  const isBlocked = !canCompile || !canFlash;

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
          Build Pipeline State
        </h2>
        <p className="text-sm text-gray-400 mt-1">
          Real-time compilation and deployment progress
        </p>
      </div>

      {/* Status Banner */}
      {(allSuccess || hasError || isBlocked) && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className={`mb-4 p-3 rounded-lg border ${
            allSuccess ? 'bg-emerald-500/10 border-emerald-500/30' :
            hasError ? 'bg-red-500/10 border-red-500/30' :
            isBlocked ? 'bg-orange-500/10 border-orange-500/30' :
            'bg-blue-500/10 border-blue-500/30'
          }`}
        >
          <p className={`text-sm font-semibold ${
            allSuccess ? 'text-emerald-300' :
            hasError ? 'text-red-300' :
            isBlocked ? 'text-orange-300' :
            'text-blue-300'
          }`}>
            {allSuccess ? '✓ Pipeline Complete - Ready to Flash' :
             hasError ? '✕ Pipeline Failed - Check errors above' :
             isBlocked ? '⊘ Pipeline Blocked - Resolve issues first' :
             hasActiveStage ? '◉ Building...' :
             '○ Ready to build'}
          </p>
          {fatalReason && (
            <p className="text-xs text-gray-300 mt-1">
              {fatalReason}
            </p>
          )}
        </motion.div>
      )}

      {/* Pipeline Stages */}
      <div className="space-y-2">
        {stages.map((stage, index) => renderStage(stage, index))}
      </div>

      {/* Detailed Status Info */}
      {hasActiveStage && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          className="mt-6 p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg"
        >
          <div className="flex items-start space-x-3">
            <motion.div
              animate={{ rotate: 360 }}
              transition={{ duration: 2, repeat: Infinity, linear: true }}
              className="text-blue-400 flex-shrink-0"
            >
              ⚙
            </motion.div>
            <div>
              <p className="text-sm font-semibold text-blue-300">Building in Progress</p>
              <p className="text-xs text-gray-400 mt-1">
                This is a live stream from the backend. Do not close this window.
              </p>
            </div>
          </div>
        </motion.div>
      )}

      {/* Stage Summary */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 0.3 }}
        className="mt-6 grid grid-cols-5 gap-2 p-4 bg-white/5 rounded-lg border border-white/10"
      >
        {stages.map(stage => {
          const state = getStageState(stage.status);
          const textColorMap = {
            success: 'text-emerald-300',
            pending: 'text-blue-300',
            error: 'text-red-300',
            blocked: 'text-orange-300',
            skipped: 'text-gray-300',
            idle: 'text-slate-300',
          };
          return (
            <div key={stage.name} className="text-center">
              <div className="text-xs font-semibold text-gray-400 mb-1">
                {stage.name.substring(0, 4).toUpperCase()}
              </div>
              <div className={`text-lg font-bold ${textColorMap[state]}`}>
                {getStageIcon(state)}
              </div>
            </div>
          );
        })}
      </motion.div>

      {/* Control Buttons Info */}
      <div className="mt-4 p-3 bg-slate-700/30 rounded-lg border border-slate-600/50 text-xs text-gray-400">
        <p>
          <span className="font-semibold">Compile Available:</span>
          <span className={canCompile ? ' text-emerald-300 ml-1' : ' text-red-300 ml-1'}>
            {canCompile ? '✓ Yes' : '✕ No'}
          </span>
        </p>
        <p className="mt-1">
          <span className="font-semibold">Flash Available:</span>
          <span className={canFlash ? ' text-emerald-300 ml-1' : ' text-red-300 ml-1'}>
            {canFlash ? '✓ Yes' : '✕ No'}
          </span>
        </p>
      </div>
    </motion.div>
  );
};

export default EnhancedPipelineState;
