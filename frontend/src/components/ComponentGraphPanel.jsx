import React from 'react';
import { motion } from 'framer-motion';

const ComponentGraphPanel = ({ graphData }) => {
  const sensors = Array.isArray(graphData?.sensors) ? graphData.sensors : [];
  const outputs = Array.isArray(graphData?.outputs) ? graphData.outputs : [];
  const actions = Array.isArray(graphData?.actions) ? graphData.actions : [];
  const conditionGraph = Array.isArray(graphData?.conditionGraph) 
    ? graphData.conditionGraph 
    : Array.isArray(graphData?.compoundConditions)
      ? graphData.compoundConditions
      : Array.isArray(graphData?.conditions)
        ? graphData.conditions
        : [];
  const generatedExpressions = Array.isArray(graphData?.generatedExpressions) ? graphData.generatedExpressions : [];

  const displayGraphItem = (item) => {
    if (item == null) return '';
    if (typeof item === 'string') return item;
    if (typeof item === 'object') {
      return item.label ?? item.expression ?? item.name ?? JSON.stringify(item);
    }
    return String(item);
  };

  const Node = ({ title, items, colorClass }) => (
    <motion.div
      whileHover={{ scale: 1.02 }}
      className={`flex-1 min-w-[200px] p-4 rounded-2xl border border-white/10 bg-white/5 backdrop-blur-md relative overflow-hidden group`}
    >
      <div className={`absolute top-0 left-0 w-1 h-full ${colorClass}`} />
      <h3 className="text-xs uppercase tracking-widest text-gray-500 mb-3 font-bold">{title}</h3>
      <div className="space-y-2">
        {Array.isArray(items) && items.length > 0 ? (
          items.map((item, i) => (
            <div key={i} className="flex items-center space-x-2 text-sm text-gray-200">
              <div className={`w-1.5 h-1.5 rounded-full ${colorClass.replace('bg-', 'bg-')}`} />
              <span>{displayGraphItem(item)}</span>
            </div>
          ))
        ) : (
          <div className="text-gray-600 text-sm italic">No nodes found</div>
        )}
      </div>
    </motion.div>
  );

  const Connector = () => (
    <div className="hidden lg:flex items-center justify-center w-12 text-gray-600">
      <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="Refine 14 5l7 7m0 0l-7 7m7-7H3" />
      </svg>
    </div>
  );

  return (
    <div className="p-6 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl">
      <h2 className="text-xl font-bold text-white mb-8 flex items-center">
        <span className="w-2 h-2 rounded-full bg-green-500 mr-3 animate-pulse" />
        Logic Flow Orchestration
      </h2>

      <div className="flex flex-col lg:flex-row space-y-6 lg:space-y-0 lg:space-x-4">
        <Node
          title="Inputs (Sensors)"
          items={sensors}
          colorClass="bg-emerald-500"
        />
        <Connector />
        <Node
          title="Logic (Condition Graph)"
          items={conditionGraph}
          colorClass="bg-blue-500"
        />
        <Connector />
        <Node
          title="Events (Actions)"
          items={actions}
          colorClass="bg-purple-500"
        />
        <Connector />
        <Node
          title="Actuators (Outputs)"
          items={outputs}
          colorClass="bg-pink-500"
        />
      </div>

      {Array.isArray(generatedExpressions) && generatedExpressions.length > 0 && (
        <div className="mt-6 rounded-2xl border border-white/10 bg-black/10 p-4">
          <div className="mb-3 text-sm uppercase tracking-widest text-gray-400 font-semibold">Generated Expressions</div>
          <div className="space-y-2 text-sm text-gray-200">
            {generatedExpressions.map((expr, index) => (
              <div key={index} className="rounded-lg border border-white/10 bg-white/5 p-3 font-mono text-xs text-emerald-200">
                {displayGraphItem(expr)}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

export default ComponentGraphPanel;
