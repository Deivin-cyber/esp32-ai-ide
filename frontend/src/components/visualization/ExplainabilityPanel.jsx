import React, { useMemo } from 'react';
import { motion } from 'framer-motion';
import { Lightbulb, AlertCircle, CheckCircle, HelpCircle } from 'lucide-react';
import {
  extractAllocationReasoning,
  detectPinCapabilities,
} from './VisualizationUtils';

/**
 * Orchestration Explainability Panel
 * 
 * Exposes orchestration reasoning including:
 * - Why GPIO selected (capability match, allocation strategy)
 * - Why conflicts detected (duplicate assignments, feature conflicts)
 * - Why modules auto-added (dependency resolution)
 * - Why timing nodes inserted (orchestration requirements)
 * - Why dependencies created (signal flow)
 */
const ExplainabilityPanel = ({ 
  intentPlan = {}, 
  boardProfile = {}, 
  boardDiagnostics = {},
  gpioAllocations = {},
  validationConflicts = []
}) => {
  // Extract reasoning data
  const explanations = useMemo(() => {
    const reasons = {
      gpioAllocations: [],
      moduleAdditions: [],
      conflicts: [],
      timingNodes: [],
      dependencies: [],
    };

    // GPIO Allocation Reasoning
    Object.entries(gpioAllocations).forEach(([pinNum, allocation]) => {
      const allocationReasoning = extractAllocationReasoning(
        { pin: parseInt(pinNum), ...allocation },
        boardProfile,
        validationConflicts
      );
      const capabilities = detectPinCapabilities(parseInt(pinNum), boardProfile);

      reasons.gpioAllocations.push({
        pin: pinNum,
        component: allocation.component,
        reasoning: allocationReasoning || [],
        capabilities,
      });
    });

    // Module Addition Reasoning (from dependency resolution)
    if (intentPlan.resolvedModules && intentPlan.resolvedModules.length > 0) {
      reasons.moduleAdditions = intentPlan.resolvedModules.map(mod => ({
        name: mod.name || mod,
        reason: mod.reason || 'Core component from user request',
        dependencies: mod.dependencies || [],
      }));
    }

    // Conflict Reasoning
    if (validationConflicts && validationConflicts.length > 0) {
      reasons.conflicts = validationConflicts.map(conflict => ({
        issue: conflict.issue || 'Pin conflict',
        pins: conflict.pins || [],
        severity: conflict.severity || 'warning',
        suggestion: conflict.suggestion || 'Review GPIO allocation',
      }));
    }

    // Timing Node Reasoning (from orchestration graph)
    if (intentPlan.actionGraph && intentPlan.actionGraph.length > 0) {
      const timerNodes = intentPlan.actionGraph.filter(a => 
        a.type === 'timer' || a.label?.includes('timer') || a.label?.includes('delay')
      );
      reasons.timingNodes = timerNodes.map(timer => ({
        label: timer.label,
        reason: 'Inserted for timing synchronization between actions',
        duration: timer.duration,
      }));
    }

    // Dependency Reasoning (signal flow)
    if (intentPlan.actionGraph && intentPlan.actionGraph.length > 0) {
      reasons.dependencies = intentPlan.actionGraph
        .filter(a => a.source && a.target)
        .map(dep => ({
          source: dep.source,
          target: dep.target,
          type: dep.type || 'trigger',
          reason: `${dep.source} triggers ${dep.target}`,
        }));
    }

    return reasons;
  }, [intentPlan, boardProfile, boardDiagnostics, gpioAllocations, validationConflicts]);

  const ExplanationCard = ({ icon: Icon, title, items, type = 'info' }) => {
    const bgColor = {
      success: 'from-emerald-900/40 to-emerald-800/20',
      warning: 'from-orange-900/40 to-orange-800/20',
      error: 'from-red-900/40 to-red-800/20',
      info: 'from-blue-900/40 to-blue-800/20',
    }[type] || 'from-blue-900/40 to-blue-800/20';

    const borderColor = {
      success: 'border-emerald-600/50',
      warning: 'border-orange-600/50',
      error: 'border-red-600/50',
      info: 'border-blue-600/50',
    }[type] || 'border-blue-600/50';

    const textColor = {
      success: 'text-emerald-300',
      warning: 'text-orange-300',
      error: 'text-red-300',
      info: 'text-blue-300',
    }[type] || 'text-blue-300';

    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className={`bg-gradient-to-br ${bgColor} border ${borderColor} rounded-lg p-4`}
      >
        <div className="flex items-start space-x-3 mb-3">
          <Icon className={`w-5 h-5 ${textColor} flex-shrink-0 mt-0.5`} />
          <div>
            <h3 className={`text-sm font-bold ${textColor}`}>{title}</h3>
            <p className="text-xs text-gray-400">
              {items.length} {items.length === 1 ? 'item' : 'items'}
            </p>
          </div>
        </div>

        <div className="space-y-2 ml-8">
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
                  {item.pin && (
                    <p className="font-mono text-blue-300">GPIO {item.pin}</p>
                  )}
                  {item.component && (
                    <p className="font-semibold text-emerald-300">{item.component}</p>
                  )}
                  {item.name && (
                    <p className="font-semibold text-emerald-300">{item.name}</p>
                  )}
                  {item.reasoning && Array.isArray(item.reasoning) && (
                    <ul className="ml-3 space-y-0.5">
                      {item.reasoning.map((r, i) => (
                        <li key={i} className="text-gray-300">• {r}</li>
                      ))}
                    </ul>
                  )}
                  {item.reason && (
                    <p className="text-gray-300">→ {item.reason}</p>
                  )}
                  {item.issue && (
                    <p className="text-orange-300 font-semibold">⚠ {item.issue}</p>
                  )}
                  {item.suggestion && (
                    <p className="text-gray-300">💡 {item.suggestion}</p>
                  )}
                </div>
              )}
            </motion.div>
          ))}
        </div>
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
          <Lightbulb className="w-6 h-6 mr-2 text-cyan-400" />
          Orchestration Intelligence
        </h2>
        <p className="text-sm text-gray-400 mt-1">
          Understand why the orchestration engine made specific decisions
        </p>
      </div>

      {/* Explanations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* GPIO Allocation Reasoning */}
        {explanations.gpioAllocations.length > 0 && (
          <ExplanationCard
            icon={CheckCircle}
            title="GPIO Allocation Strategy"
            items={explanations.gpioAllocations}
            type="success"
          />
        )}

        {/* Module Additions */}
        {explanations.moduleAdditions.length > 0 && (
          <ExplanationCard
            icon={Lightbulb}
            title="Module Dependencies"
            items={explanations.moduleAdditions}
            type="info"
          />
        )}

        {/* Conflicts */}
        {explanations.conflicts.length > 0 && (
          <ExplanationCard
            icon={AlertCircle}
            title="Detected Issues"
            items={explanations.conflicts}
            type={explanations.conflicts.some(c => c.severity === 'error') ? 'error' : 'warning'}
          />
        )}

        {/* Timing Nodes */}
        {explanations.timingNodes.length > 0 && (
          <ExplanationCard
            icon={Lightbulb}
            title="Timing Orchestration"
            items={explanations.timingNodes}
            type="info"
          />
        )}

        {/* Dependencies */}
        {explanations.dependencies.length > 0 && (
          <ExplanationCard
            icon={HelpCircle}
            title="Signal Flow Dependencies"
            items={explanations.dependencies.slice(0, 5)}
            type="info"
          />
        )}
      </div>

      {/* No Explanations State */}
      {Object.values(explanations).every(arr => arr.length === 0) && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="p-8 text-center text-gray-400"
        >
          <Lightbulb className="w-12 h-12 mx-auto mb-3 opacity-30" />
          <p className="text-sm">
            Generate a project to see orchestration reasoning and decisions
          </p>
        </motion.div>
      )}

      {/* Summary Stats */}
      {Object.values(explanations).some(arr => arr.length > 0) && (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="mt-6 p-4 bg-gradient-to-r from-cyan-900/40 to-blue-900/40 border border-cyan-600/50 rounded-lg"
        >
          <div className="grid grid-cols-2 md:grid-cols-5 gap-3 text-sm">
            <div>
              <span className="text-gray-400">GPIO Pins:</span>
              <span className="ml-2 font-bold text-cyan-300">
                {explanations.gpioAllocations.length}
              </span>
            </div>
            <div>
              <span className="text-gray-400">Modules:</span>
              <span className="ml-2 font-bold text-cyan-300">
                {explanations.moduleAdditions.length}
              </span>
            </div>
            <div>
              <span className="text-gray-400">Issues:</span>
              <span className="ml-2 font-bold text-cyan-300">
                {explanations.conflicts.length}
              </span>
            </div>
            <div>
              <span className="text-gray-400">Timers:</span>
              <span className="ml-2 font-bold text-cyan-300">
                {explanations.timingNodes.length}
              </span>
            </div>
            <div>
              <span className="text-gray-400">Dependencies:</span>
              <span className="ml-2 font-bold text-cyan-300">
                {explanations.dependencies.length}
              </span>
            </div>
          </div>
        </motion.div>
      )}
    </motion.div>
  );
};

export default ExplainabilityPanel;
