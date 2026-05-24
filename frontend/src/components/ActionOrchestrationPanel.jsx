import React, { useEffect, useState } from 'react';

/**
 * ActionOrchestrationPanel - Visualize ActionGraph execution
 * 
 * Displays:
 * - Condition nodes
 * - Action nodes
 * - Dependencies and triggers
 * - Timing requirements
 * - State variables
 * - Safety issues
 */
export default function ActionOrchestrationPanel({ intentPlan, className = '' }) {
  const [selectedNode, setSelectedNode] = useState(null);
  const [showDetails, setShowDetails] = useState(false);

  // Use only serializable DTOs from backend
  const snapshot = intentPlan?.actionGraphSnapshot || null; // plain object
  const summary = intentPlan?.actionGraphSummary || {};
  const safetyIssues = intentPlan?.safetyIssues || [];
  const actionCode = intentPlan?.generatedActionCode || {};
  const stats = actionCode.lineCount || intentPlan?.generatorStats || {};

  if (!summary || Object.keys(summary).length === 0) {
    return (
      <div className={`p-4 bg-gray-900 text-gray-300 rounded-lg ${className}`}>
        <p className="text-yellow-400">No orchestration data available</p>
      </div>
    );
  }

  return (
    <div className={`space-y-4 ${className}`}>
      {/* Header */}
      <div className="bg-gradient-to-r from-blue-900 to-purple-900 p-4 rounded-lg">
        <h2 className="text-xl font-bold text-white mb-2">Action Orchestration</h2>
        <p className="text-gray-300 text-sm">
          Deterministic orchestration of {summary.actions} actions with {summary.conditions} conditions
        </p>
      </div>

      {/* Safety Issues */}
      {safetyIssues?.length > 0 && (
        <div className="bg-yellow-900 border-l-4 border-yellow-500 p-4 rounded">
          <h3 className="text-yellow-300 font-semibold mb-2">⚠️ Safety Issues</h3>
          <ul className="space-y-1">
            {safetyIssues.map((issue, idx) => (
              <li key={idx} className={`text-sm ${
                issue.severity === 'error' ? 'text-red-300' : 'text-yellow-300'
              }`}>
                [{issue.severity.toUpperCase()}] {issue.message}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <StatCard 
          label="Nodes" 
          value={summary.nodes} 
          color="bg-blue-900"
        />
        <StatCard 
          label="Conditions" 
          value={summary.conditions} 
          color="bg-green-900"
        />
        <StatCard 
          label="Actions" 
          value={summary.actions} 
          color="bg-purple-900"
        />
        <StatCard 
          label="Timers" 
          value={summary.timing} 
          color="bg-orange-900"
        />
      </div>

      {/* Code Generation Stats */}
      {stats && Object.keys(stats).length > 0 && (
        <div className="bg-gray-900 p-4 rounded-lg border border-gray-700">
          <h3 className="text-blue-300 font-semibold mb-3">📊 Generated Code</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <CodeStatCard label="Includes" value={stats.includes || 0} />
            <CodeStatCard label="Globals" value={stats.globals || 0} />
            <CodeStatCard label="Setup" value={stats.setup || 0} />
            <CodeStatCard label="Loop" value={stats.loop || 0} />
          </div>
        </div>
      )}

      {/* Timing Requirements */}
      {snapshot?.timers && snapshot.timers.length > 0 && (
        <TimingPanel timings={snapshot.timers} />
      )}

      {/* State Variables */}
      {snapshot?.stateVariables && snapshot.stateVariables.length > 0 && (
        <StatePanel states={snapshot.stateVariables} />
      )}

      {/* Generated Code Preview */}
      {Array.isArray(actionCode.loop) && actionCode.loop.length > 0 && (
        <CodePreview 
          label="Loop Code Sample (first 10 lines)"
          lines={actionCode.loop.slice(0, 10)}
        />
      )}

      {/* Action Graph Structure */}
      {snapshot && (
        <GraphStructure actionGraphSnapshot={snapshot} />
      )}
    </div>
  );
}

/**
 * StatCard - Display a single statistic
 */
function StatCard({ label, value, color }) {
  return (
    <div className={`${color} p-4 rounded-lg`}>
      <p className="text-gray-300 text-sm">{label}</p>
      <p className="text-white text-2xl font-bold">{value}</p>
    </div>
  );
}

/**
 * CodeStatCard - Display code statistics
 */
function CodeStatCard({ label, value }) {
  return (
    <div className="bg-gray-800 p-3 rounded border border-gray-600">
      <p className="text-gray-400 text-xs">{label}</p>
      <p className="text-blue-300 text-lg font-semibold">{value}</p>
    </div>
  );
}

/**
 * TimingPanel - Show timing requirements
 */
function TimingPanel({ timings }) {
  if (!Array.isArray(timings) || timings.length === 0) {
    return null;
  }
  
  return (
    <div className="bg-gray-900 p-4 rounded-lg border border-gray-700">
      <h3 className="text-orange-300 font-semibold mb-3">⏱️ Timing Requirements</h3>
      <div className="space-y-2">
        {timings.map((timing, idx) => (
          <div key={idx} className="bg-gray-800 p-2 rounded text-sm">
            <div className="flex justify-between text-gray-300">
              <span className="font-mono text-blue-300">{timing?.id || `Timer${idx}`}</span>
              <span className="text-orange-300">{timing?.duration || 0}ms</span>
            </div>
            {Array.isArray(timing?.actions) && timing.actions.length > 0 && (
              <div className="text-gray-400 text-xs mt-1">
                Actions: {timing.actions.join(', ')}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * StatePanel - Show state variables
 */
function StatePanel({ states }) {
  if (!Array.isArray(states) || states.length === 0) {
    return null;
  }
  
  return (
    <div className="bg-gray-900 p-4 rounded-lg border border-gray-700">
      <h3 className="text-green-300 font-semibold mb-3">🔄 State Variables</h3>
      <div className="space-y-2">
        {states.map((state, idx) => (
          <div key={idx} className="bg-gray-800 p-2 rounded text-sm">
            <div className="flex justify-between items-center text-gray-300">
              <span className="font-mono text-green-300">{state?.name || `State${idx}`}</span>
              <span className="text-gray-500 text-xs">{state?.type || 'unknown'}</span>
            </div>
            {state?.value !== null && state?.value !== undefined && (
              <div className="text-gray-400 text-xs mt-1">
                Initial: <span className="text-blue-300">{String(state.value)}</span>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

/**
 * CodePreview - Show generated code snippet
 */
function CodePreview({ label, lines }) {
  if (!Array.isArray(lines) || lines.length === 0) {
    return null;
  }

  return (
    <div className="bg-gray-900 p-4 rounded-lg border border-gray-700">
      <h3 className="text-cyan-300 font-semibold mb-2">{label}</h3>
      <pre className="bg-gray-950 p-3 rounded overflow-x-auto text-xs text-gray-300 border border-gray-800">
        {lines.map((line, i) => `${line || ''}\n`).join('')}
      </pre>
    </div>
  );
}

/**
 * GraphStructure - Visualize ActionGraph as ASCII diagram
 */
function GraphStructure({ actionGraphSnapshot }) {
  if (!actionGraphSnapshot) {
    return null;
  }

  const conditions = [];
  const actions = [];
  const triggers = [];

  // Extract nodes (snapshot.nodes is an array)
  if (Array.isArray(actionGraphSnapshot?.nodes)) {
    actionGraphSnapshot.nodes.forEach((node) => {
      if (node?.type === 'condition') {
        conditions.push({ id: node.id || 'unknown', expression: node.config?.expression });
      } else if (node?.type === 'action') {
        actions.push({ 
          id: node.id || 'unknown', 
          actuator: node.config?.actuator || 'N/A', 
          actionType: node.config?.actionType || 'N/A' 
        });
      }
    });
  }

  // Extract triggers
  if (Array.isArray(actionGraphSnapshot?.triggers)) {
    actionGraphSnapshot.triggers.forEach(trigger => {
      if (trigger) {
        triggers.push({ 
          condition: trigger.condition || 'unknown', 
          actions: Array.isArray(trigger.actions) ? trigger.actions : [] 
        });
      }
    });
  }

  const hasContent = conditions.length > 0 || actions.length > 0 || triggers.length > 0;
  if (!hasContent) {
    return null;
  }

  return (
    <div className="bg-gray-900 p-4 rounded-lg border border-gray-700">
      <h3 className="text-cyan-300 font-semibold mb-3">📐 Graph Structure</h3>
      
      <div className="space-y-4">
        {/* Conditions */}
        {conditions.length > 0 && (
          <div>
            <p className="text-green-300 text-sm font-semibold mb-2">Conditions:</p>
            <div className="space-y-1">
              {conditions.map((cond, idx) => (
                <div key={idx} className="bg-gray-800 p-2 rounded text-sm text-gray-300 border-l-2 border-green-500">
                  <span className="font-mono text-green-300">{cond.id}</span>
                  <br />
                  <span className="text-gray-400 text-xs">{cond.expression || 'N/A'}</span>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Triggers */}
        {triggers.length > 0 && (
          <div>
            <p className="text-purple-300 text-sm font-semibold mb-2">Triggers:</p>
            <div className="space-y-2">
              {triggers.map((trigger, idx) => (
                <div key={idx} className="bg-gray-800 p-2 rounded text-sm">
                  <div className="text-purple-300 font-mono text-xs mb-1">{trigger.condition} →</div>
                  <div className="text-blue-300 text-xs">{Array.isArray(trigger.actions) ? trigger.actions.join(', ') : 'N/A'}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Actions */}
        {actions.length > 0 && (
          <div>
            <p className="text-blue-300 text-sm font-semibold mb-2">Actions:</p>
            <div className="space-y-1">
              {actions.map((action, idx) => (
                <div key={idx} className="bg-gray-800 p-2 rounded text-sm text-gray-300 border-l-2 border-blue-500">
                  <span className="font-mono text-blue-300">{action.id}</span>
                  <span className="text-gray-500 mx-2">→</span>
                  <span className="text-orange-300">{action.actuator}</span>
                  <span className="text-gray-500"> ({action.actionType})</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
