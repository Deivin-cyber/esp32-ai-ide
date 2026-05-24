import React from 'react';
import { motion, AnimatePresence } from 'framer-motion';

const GPIOConflictPanel = ({ conflicts }) => {
  if (!Array.isArray(conflicts) || conflicts.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: 'auto' }}
      exit={{ opacity: 0, height: 0 }}
      className="p-4 bg-red-500/10 border border-red-500/20 rounded-xl overflow-hidden shadow-lg shadow-red-900/10"
    >
      <div className="flex items-center space-x-2 text-red-400 mb-3">
        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
        </svg>
        <h3 className="font-bold text-sm uppercase tracking-wide">GPIO Conflicts Detected</h3>
      </div>

      <div className="space-y-3">
        {conflicts.map((conflict, idx) => (
          <div key={idx} className="bg-black/20 rounded-lg p-3 border border-red-500/10">
            <div className="flex items-center justify-between mb-2">
              <span className="px-2 py-0.5 rounded bg-red-500 text-white text-[10px] font-bold font-mono">
                {conflict?.pin || 'N/A'}
              </span>
              <div className="flex items-center space-x-2">
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  conflict?.severity === 'fatal' ? 'bg-red-600 text-white' : 'bg-yellow-600 text-black'
                }`}>
                  {conflict?.severity?.toUpperCase?.() || 'UNKNOWN'}
                </span>
                <span className="px-2 py-0.5 rounded bg-gray-700 text-white text-[10px] font-bold">
                  {conflict?.type?.replace?.(/_/g, ' ').toUpperCase?.() || 'N/A'}
                </span>
              </div>
            </div>
            <div className="flex items-center space-x-2 mb-2">
              <span className="text-xs text-gray-400">Owners:</span>
              <div className="flex -space-x-2">
                {(conflict?.owners || conflict?.components || []).map((owner, i) => (
                  <div 
                    key={i} 
                    className="w-6 h-6 rounded-full bg-gray-800 border border-red-500/50 flex items-center justify-center text-[8px] text-red-200"
                    title={owner}
                  >
                    {String(owner || '?').substring(0, 2)}
                  </div>
                ))}
              </div>
            </div>
            <p className="text-xs text-red-300/80 leading-relaxed">
              {conflict?.message || 'Unknown conflict'}
            </p>
          </div>
        ))}
      </div>
    </motion.div>
  );
};

export default GPIOConflictPanel;
