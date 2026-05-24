import React from 'react';
import { motion } from 'framer-motion';
import IntentPlanPanel from './IntentPlanPanel';
import WiringPanel from './WiringPanel';
import ComponentGraphPanel from './ComponentGraphPanel';
import BuildPipelineStatus from './BuildPipelineStatus';
import GPIOConflictPanel from './GPIOConflictPanel';
import ActionOrchestrationPanel from './ActionOrchestrationPanel';
import BoardProfilePanel from './BoardProfilePanel';
import PipelineBlockedPanel from './PipelineBlockedPanel';

const OrchestrationView = ({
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
}) => {
  return (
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
        boardDiagnostics={boardDiagnostics || intentPlan?.boardDiagnostics}
        unavailablePins={unavailablePins}
      />

      <GPIOConflictPanel conflicts={gpioConflicts} />

      {/* Component Flow Graph */}
      <ComponentGraphPanel graphData={graphData} />

      {/* Wiring Table */}
      <WiringPanel wiringData={wiringData} />
    </motion.div>
  );
};

export default OrchestrationView;
