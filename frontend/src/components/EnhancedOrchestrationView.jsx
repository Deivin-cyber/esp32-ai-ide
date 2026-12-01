import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Grid3x3 } from 'lucide-react';

// Import all visualization components
import IntentPlanPanel from './IntentPlanPanel';
import WiringPanel from './WiringPanel';
import ComponentGraphPanel from './ComponentGraphPanel';
import BuildPipelineStatus from './BuildPipelineStatus';
import GPIOConflictPanel from './GPIOConflictPanel';
import ActionOrchestrationPanel from './ActionOrchestrationPanel';
import BoardProfilePanel from './BoardProfilePanel';
import PipelineBlockedPanel from './PipelineBlockedPanel';

// Import new professional visualization components
import ESP32BoardVisualization from './visualization/ESP32BoardVisualization';
import OrchestrationFlowGraph from './visualization/OrchestrationFlowGraph';
import ExplainabilityPanel from './visualization/ExplainabilityPanel';
import EnhancedBoardDiagnostics from './visualization/EnhancedBoardDiagnostics';
import EnhancedPipelineState from './visualization/EnhancedPipelineState';

/**
 * Enhanced Orchestration View Component
 * 
 * Professional live visualization system that exposes:
 * - Interactive ESP32 board with live pin allocation
 * - Animated orchestration flow graph
 * - Explainability panel showing AI reasoning
 * - Board diagnostics and constraints
 * - Enhanced pipeline state with 6-stage visualization
 * 
 * All visualization consumes REAL backend data (no fake data).
 */
const EnhancedOrchestrationView = ({
  intentPlan,
  wiringData,
  graphData,
  buildStatus,
  gpioConflicts,
  boardProfile,
  boardDiagnostics,
  unavailablePins,
  pipelineState,
  fatalReason,
  isLoading,
  gpioAllocations,
  validationConflicts,
}) => {
  const [viewMode, setViewMode] = React.useState('professional'); // 'professional' or 'legacy'

  // Normalize data from various sources
  const normalizedGpioAllocations = useMemo(() => {
    const allocations = Object.keys(gpioAllocations || {}).length
      ? gpioAllocations
      : intentPlan?.gpioAllocations || {};
    return Object.fromEntries(
      Object.values(allocations)
        .filter(allocation => Number.isInteger(allocation?.pin))
        .map(allocation => [allocation.pin, { ...allocation, component: allocation.componentId }])
    );
  }, [gpioAllocations, intentPlan]);

  const normalizedConflicts = useMemo(() => {
    if (Array.isArray(validationConflicts)) {
      return validationConflicts;
    }
    if (Array.isArray(gpioConflicts)) {
      return gpioConflicts;
    }
    return intentPlan?.validationConflicts || [];
  }, [validationConflicts, gpioConflicts, intentPlan]);

  const normalizedBoardDiagnostics = useMemo(() => {
    return boardDiagnostics || intentPlan?.boardDiagnostics || {};
  }, [boardDiagnostics, intentPlan]);

  const hasData = !!(
    intentPlan ||
    wiringData ||
    graphData ||
    boardProfile ||
    Object.keys(normalizedGpioAllocations).length > 0
  );

  // Professional View (Default) - New Visualization System
  const renderProfessionalView = () => (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="h-full overflow-y-auto p-4 space-y-4 bg-vscode-bg custom-scrollbar"
    >
      {/* Section: AI-Powered Engineering Cockpit */}
      <div className="space-y-4">
        {/* Title */}
        <div className="mb-6">
          <motion.div
            initial={{ opacity: 0, y: -20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex items-center space-x-3 mb-2"
          >
            <div className="w-1 h-8 rounded-full bg-gradient-to-b from-cyan-400 to-blue-600" />
            <h1 className="text-3xl font-bold bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent">
              Orchestration Intelligence Dashboard
            </h1>
          </motion.div>
          <p className="text-sm text-gray-400 ml-4">
            Real-time visualization of AI-powered embedded systems orchestration
          </p>
        </div>

        {/* Status Banner */}
        {hasData && (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="p-3 bg-emerald-500/10 border border-emerald-500/30 rounded-lg flex items-center space-x-2"
          >
            <div className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            <span className="text-sm font-semibold text-emerald-300">
              Live orchestration visualization active
            </span>
          </motion.div>
        )}

        {/* Row 1: Pipeline State + Board Diagnostics */}
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_1fr] gap-4">
          {/* Enhanced Pipeline State */}
          <EnhancedPipelineState 
            pipelineState={pipelineState || intentPlan?.pipelineState} 
            buildStatus={buildStatus || undefined}
          />

          {/* Enhanced Board Diagnostics */}
          <EnhancedBoardDiagnostics
            boardProfile={boardProfile || undefined}
            boardDiagnostics={normalizedBoardDiagnostics}
            gpioAllocations={normalizedGpioAllocations}
            intentPlan={intentPlan}
          />
        </div>

        {/* Row 2: ESP32 Board Visualization */}
        <ESP32BoardVisualization
          boardProfile={boardProfile || undefined}
          gpioAllocations={normalizedGpioAllocations}
          boardDiagnostics={normalizedBoardDiagnostics}
          intentPlan={intentPlan}
        />

        {/* Row 3: Orchestration Flow Graph */}
        {intentPlan && <OrchestrationFlowGraph
          intentPlan={intentPlan}
        />}

        {/* Row 4: Explainability Panel */}
        {intentPlan && <ExplainabilityPanel
          intentPlan={intentPlan}
          boardProfile={boardProfile || undefined}
          boardDiagnostics={normalizedBoardDiagnostics}
          gpioAllocations={normalizedGpioAllocations}
          validationConflicts={normalizedConflicts}
        />}

        {/* Row 5: Legacy Components for Detailed Info */}
        <div className="space-y-4">
          {/* Intent Plan */}
          {intentPlan && (
            <IntentPlanPanel intentPlan={intentPlan} isLoading={isLoading} />
          )}

          {/* Wiring Details */}
          {wiringData && (
            <WiringPanel wiringData={wiringData} />
          )}
        </div>
      </div>

      {/* Empty State */}
      {!hasData && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="flex items-center justify-center h-96"
        >
          <div className="text-center">
            <Grid3x3 className="w-16 h-16 mx-auto mb-4 text-gray-600" />
            <p className="text-gray-400 text-sm">
              Generate a project to see live orchestration visualization
            </p>
          </div>
        </motion.div>
      )}
    </motion.div>
  );

  // Legacy View - Original Components
  const renderLegacyView = () => (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="h-full overflow-y-auto p-4 space-y-4 bg-vscode-bg custom-scrollbar"
    >
      {/* Action Orchestration Engine Panel */}
      {intentPlan?.actionGraphSummary && (
        <ActionOrchestrationPanel intentPlan={intentPlan} />
      )}

      {/* Top Row: Intent Plan + Build Pipeline */}
      <PipelineBlockedPanel
        pipelineState={pipelineState || intentPlan?.pipelineState}
        fatalReason={fatalReason}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[1fr_280px] gap-4">
        <IntentPlanPanel intentPlan={intentPlan} isLoading={isLoading} />
        <BuildPipelineStatus status={buildStatus} pipelineState={pipelineState || intentPlan?.pipelineState} />
      </div>

      <BoardProfilePanel
        boardProfile={boardProfile}
        boardDiagnostics={normalizedBoardDiagnostics}
        unavailablePins={unavailablePins}
      />

      <GPIOConflictPanel conflicts={gpioConflicts} />

      {/* Component Flow Graph */}
      <ComponentGraphPanel graphData={graphData} />

      {/* Wiring Table */}
      <WiringPanel wiringData={wiringData} />
    </motion.div>
  );

  return (
    <div className="h-full flex flex-col">
      {/* View Mode Toggle */}
      {hasData && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          className="px-4 pt-2 pb-2 flex items-center justify-between bg-gradient-to-r from-slate-800/50 to-transparent border-b border-slate-700/50"
        >
          <div className="flex items-center space-x-2">
            <span className="text-xs font-semibold text-gray-400">View Mode:</span>
            <button
              onClick={() => setViewMode('professional')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all duration-200 ${
                viewMode === 'professional'
                  ? 'bg-cyan-500/30 border border-cyan-500/50 text-cyan-300'
                  : 'bg-slate-700/50 border border-slate-600/50 text-gray-400 hover:bg-slate-700'
              }`}
            >
              Professional Dashboard
            </button>
            <button
              onClick={() => setViewMode('legacy')}
              className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all duration-200 ${
                viewMode === 'legacy'
                  ? 'bg-cyan-500/30 border border-cyan-500/50 text-cyan-300'
                  : 'bg-slate-700/50 border border-slate-600/50 text-gray-400 hover:bg-slate-700'
              }`}
            >
              Classic View
            </button>
          </div>
          <span className="text-xs text-gray-500">
            {viewMode === 'professional' ? '🎨 Enhanced visualization' : '📋 Tabular details'}
          </span>
        </motion.div>
      )}

      {/* Content Area */}
      <div className="flex-1 overflow-hidden">
        {viewMode === 'professional' ? renderProfessionalView() : renderLegacyView()}
      </div>
    </div>
  );
};

export default EnhancedOrchestrationView;
