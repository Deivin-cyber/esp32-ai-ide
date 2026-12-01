import React, { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Network } from 'lucide-react';
import { transformActionGraphToDAG, calculateNodePositions } from './VisualizationUtils';

/**
 * Orchestration Flow Graph Component
 * 
 * Renders an animated DAG visualization showing:
 * - Sensors → Conditions → Actions → Outputs flow
 * - Color-coded node types
 * - Animated connection lines
 * - Grouped orchestration sections
 * - Live updates from backend
 */
const OrchestrationFlowGraph = ({ intentPlan = {} }) => {
  const [hoveredEdge, setHoveredEdge] = useState(null);
  const [hoveredNode, setHoveredNode] = useState(null);

  // Transform action graph to DAG format
  const { nodes, edges } = useMemo(() => {
    return transformActionGraphToDAG(intentPlan);
  }, [intentPlan]);

  // Calculate node positions for visualization
  const nodePositions = useMemo(() => {
    return calculateNodePositions(nodes, edges, 1200, 500);
  }, [nodes, edges]);

  // Group nodes by type
  const nodesByType = useMemo(() => {
    const groups = {
      sensor: nodes.filter(n => n.type === 'sensor' || n.type === 'input'),
      condition: nodes.filter(n => n.type === 'condition'),
      action: nodes.filter(n => n.type === 'action'),
      output: nodes.filter(n => n.type === 'output'),
      other: nodes.filter(n => !['sensor', 'condition', 'action', 'output'].includes(n.type)),
    };
    return groups;
  }, [nodes]);

  // Node type colors and icons
  const nodeTypeConfig = {
    sensor: { color: 'from-emerald-500 to-emerald-600', icon: '📡', label: 'Sensor' },
    condition: { color: 'from-blue-500 to-blue-600', icon: '⚙', label: 'Condition' },
    action: { color: 'from-purple-500 to-purple-600', icon: '⚡', label: 'Action' },
    output: { color: 'from-pink-500 to-pink-600', icon: '💡', label: 'Output' },
    other: { color: 'from-gray-500 to-gray-600', icon: '◇', label: 'Node' },
  };

  const renderNode = (node) => {
    const config = nodeTypeConfig[node.type] || nodeTypeConfig.other;
    const isHovered = hoveredNode === node.id;
    const relatedEdges = edges.filter(e => e.source === node.id || e.target === node.id);

    return (
      <motion.g
        key={node.id}
        onMouseEnter={() => setHoveredNode(node.id)}
        onMouseLeave={() => setHoveredNode(null)}
      >
        {/* Node Circle with Gradient */}
        <defs>
          <radialGradient id={`gradient-${node.id}`}>
            <stop offset="0%" stopColor="rgba(255,255,255,0.1)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.05)" />
          </radialGradient>
        </defs>

        {/* Outer Ring Animation (hover) */}
        {isHovered && (
          <motion.circle
            cx={nodePositions[node.id]?.x || 0}
            cy={nodePositions[node.id]?.y || 0}
            r={38}
            fill="none"
            stroke="currentColor"
            strokeWidth={2}
            className="text-white/20"
            initial={{ r: 35, opacity: 0 }}
            animate={{ r: 45, opacity: 1 }}
            exit={{ r: 35, opacity: 0 }}
          />
        )}

        {/* Main Node Circle */}
        <motion.circle
          cx={nodePositions[node.id]?.x || 0}
          cy={nodePositions[node.id]?.y || 0}
          r={28}
          className={`cursor-pointer transition-all duration-200 ${
            isHovered ? 'filter drop-shadow-lg' : ''
          }`}
          fill={`url(#gradient-${node.id})`}
          stroke="#fff"
          strokeWidth={isHovered ? 2.5 : 1.5}
          opacity={isHovered ? 1 : 0.8}
          whileHover={{ r: 32 }}
        />

        {/* Node Icon/Text */}
        <text
          x={nodePositions[node.id]?.x || 0}
          y={nodePositions[node.id]?.y || 0}
          textAnchor="middle"
          dominantBaseline="middle"
          className="text-sm font-bold text-white pointer-events-none select-none"
          fontSize="14"
        >
          {config.icon}
        </text>

        {/* Label Tooltip */}
        {isHovered && (
          <g>
            {/* Label Background */}
            <rect
              x={nodePositions[node.id]?.x - 50}
              y={nodePositions[node.id]?.y - 70}
              width={100}
              height={24}
              rx={4}
              fill="#1f2937"
              stroke="#4b5563"
              strokeWidth={1}
            />
            {/* Label Text */}
            <text
              x={nodePositions[node.id]?.x}
              y={nodePositions[node.id]?.y - 56}
              textAnchor="middle"
              dominantBaseline="middle"
              className="text-xs font-semibold text-white pointer-events-none"
              fontSize="12"
            >
              {node.label.substring(0, 16)}
            </text>
          </g>
        )}
      </motion.g>
    );
  };

  const renderEdge = (edge) => {
    const isHovered = hoveredEdge === edge.id;
    const source = nodePositions[edge.source];
    const target = nodePositions[edge.target];

    if (!source || !target) return null;

    // Calculate path with curves
    const dx = target.x - source.x;
    const dy = target.y - source.y;
    const curvature = 0.3;
    const path = `M ${source.x} ${source.y} Q ${source.x + dx * curvature} ${source.y + dy * 0.5} ${target.x} ${target.y}`;

    return (
      <motion.g
        key={edge.id}
        onMouseEnter={() => setHoveredEdge(edge.id)}
        onMouseLeave={() => setHoveredEdge(null)}
      >
        {/* Edge Line */}
        <motion.path
          d={path}
          stroke="#60a5fa"
          strokeWidth={isHovered ? 3 : 1.5}
          fill="none"
          opacity={isHovered ? 1 : 0.5}
          className="cursor-pointer transition-all duration-200"
          initial={{ pathLength: 0 }}
          animate={{ pathLength: 1 }}
          transition={{ duration: 0.6, delay: 0.1 }}
        />

        {/* Animated Particle */}
        {isHovered && (
          <motion.circle
            cx={source.x}
            cy={source.y}
            r={3}
            fill="#60a5fa"
            animate={{
              x: [0, dx],
              y: [0, dy],
            }}
            transition={{
              duration: 1,
              repeat: Infinity,
            }}
          />
        )}

        {/* Arrow Marker */}
        <defs>
          <marker
            id={`arrowhead-${edge.id}`}
            markerWidth="10"
            markerHeight="10"
            refX="9"
            refY="3"
            orient="auto"
          >
            <polygon points="0 0, 10 3, 0 6" fill="#60a5fa" opacity={isHovered ? 1 : 0.5} />
          </marker>
        </defs>
        <motion.path
          d={path}
          stroke="none"
          fill="none"
          markerEnd={`url(#arrowhead-${edge.id})`}
        />
      </motion.g>
    );
  };

  if (nodes.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="p-6 bg-gradient-to-br from-slate-800/50 to-slate-900/50 backdrop-blur-xl border border-slate-700/50 rounded-2xl shadow-2xl"
      >
        <div className="flex items-center justify-center p-12 text-center">
          <div>
            <Network className="w-12 h-12 text-gray-600 mx-auto mb-3" />
            <p className="text-gray-400 text-sm">
              No orchestration graph yet - generate a project to visualize the action flow
            </p>
          </div>
        </div>
      </motion.div>
    );
  }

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
          <Network className="w-6 h-6 mr-2 text-cyan-400" />
          Orchestration Flow Graph
        </h2>
        <p className="text-sm text-gray-400 mt-1">
          Sensor inputs → Conditions → Actions → Actuator outputs
        </p>
      </div>

      {/* SVG Canvas */}
      <div className="bg-black/30 border border-slate-700/50 rounded-xl overflow-hidden">
        <svg
          width="100%"
          height={500}
          viewBox="0 0 1200 500"
          className="bg-gradient-to-b from-slate-900/50 to-black/50"
        >
          {/* Grid Background */}
          <defs>
            <pattern
              id="grid"
              width="40"
              height="40"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M 40 0 L 0 0 0 40"
                fill="none"
                stroke="rgba(255,255,255,0.05)"
                strokeWidth="0.5"
              />
            </pattern>
          </defs>
          <rect width="1200" height="500" fill="url(#grid)" />

          {/* Render Edges (connections) */}
          {edges.map(edge => renderEdge(edge))}

          {/* Render Nodes */}
          {nodes.map(node => renderNode(node))}
        </svg>
      </div>

      {/* Legend with Node Type Groups */}
      <div className="mt-6 space-y-4">
        <div className="text-sm font-semibold text-gray-300">Node Types:</div>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
          {Object.entries(nodeTypeConfig).map(([type, config]) => {
            const count = nodesByType[type]?.length || 0;
            if (count === 0) return null;
            return (
              <motion.div
                key={type}
                whileHover={{ scale: 1.05 }}
                className={`p-3 bg-gradient-to-r ${config.color} rounded-lg border border-white/20 cursor-pointer`}
              >
                <div className="text-2xl mb-1">{config.icon}</div>
                <div className="text-xs font-semibold text-white">{config.label}</div>
                <div className="text-lg font-bold text-white/80">{count}</div>
              </motion.div>
            );
          })}
        </div>
      </div>

      {/* Stats */}
      {(nodes.length > 0 || edges.length > 0) && (
        <div className="mt-4 p-4 bg-blue-500/10 border border-blue-500/20 rounded-lg">
          <div className="grid grid-cols-3 gap-4 text-sm">
            <div>
              <span className="text-gray-400">Total Nodes:</span>
              <span className="ml-2 font-bold text-blue-300">{nodes.length}</span>
            </div>
            <div>
              <span className="text-gray-400">Connections:</span>
              <span className="ml-2 font-bold text-blue-300">{edges.length}</span>
            </div>
            <div>
              <span className="text-gray-400">Graph Complexity:</span>
              <span className="ml-2 font-bold text-blue-300">
                {edges.length > 10 ? 'High' : edges.length > 5 ? 'Medium' : 'Low'}
              </span>
            </div>
          </div>
        </div>
      )}
    </motion.div>
  );
};

export default OrchestrationFlowGraph;
