import React from 'react';
import { motion } from 'framer-motion';

const WiringPanel = ({ wiringData }) => {
  const rows = Array.isArray(wiringData)
    ? wiringData
    : Array.isArray(wiringData?.wiringPlan)
      ? wiringData.wiringPlan
      : Array.isArray(wiringData?.plan)
        ? wiringData.plan
        : [];

  if (!Array.isArray(rows) || rows.length === 0) {
    return (
      <div className="p-6 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl text-white font-sans">
        <div className="flex items-center justify-between mb-6">
          <h2 className="text-xl font-bold text-gray-600">
            Hardware Wiring Guide
          </h2>
        </div>
        <div className="flex items-center justify-center rounded-xl border border-white/5 bg-white/[0.03] p-12 text-center">
          <p className="text-sm text-gray-500 italic">No wiring generated yet</p>
        </div>
      </div>
    );
  }

  const containerVariants = {
    hidden: { opacity: 0, y: 20 },
    visible: {
      opacity: 1,
      y: 0,
      transition: {
        duration: 0.5,
        staggerChildren: 0.1
      }
    }
  };

  const itemVariants = {
    hidden: { opacity: 0, x: -10 },
    visible: { opacity: 1, x: 0 }
  };

  return (
    <motion.div
      initial="hidden"
      animate="visible"
      variants={containerVariants}
      className="p-6 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl text-white font-sans"
    >
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-cyan-300 bg-clip-text text-transparent">
          Hardware Wiring Guide
        </h2>
        <div className="px-3 py-1 rounded-full bg-blue-500/20 border border-blue-500/30 text-xs text-blue-300 animate-pulse">
          Live Mapping
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border border-white/5 bg-black/20">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-white/5 text-gray-400 text-xs uppercase tracking-wider">
              <th className="px-4 py-3 font-semibold">Component</th>
              <th className="px-4 py-3 font-semibold">Pin</th>
              <th className="px-4 py-3 font-semibold text-center">Connection</th>
              <th className="px-4 py-3 font-semibold">ESP32 Pin</th>
              <th className="px-4 py-3 font-semibold">Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/5">
            {Array.isArray(rows) && rows.map((item, index) => (
              <motion.tr
                key={index}
                variants={itemVariants}
                className="hover:bg-white/5 transition-colors group"
              >
                <td className="px-4 py-4 text-sm font-medium text-gray-200">
                  {item?.component || '—'}
                </td>
                <td className="px-4 py-4 text-sm">
                  <span className="px-2 py-1 rounded bg-gray-800 text-gray-400 font-mono text-xs">
                    {item?.pin || '—'}
                  </span>
                </td>
                <td className="px-4 py-4 text-center">
                  <span className="text-blue-500 group-hover:scale-125 transition-transform inline-block">
                    →
                  </span>
                </td>
                <td className="px-4 py-4 text-sm font-bold text-cyan-400 font-mono">
                  {item?.esp32Pin || '—'}
                </td>
                <td className="px-4 py-4 text-sm text-gray-400">
                  {item?.description || '—'}
                </td>
              </motion.tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-6 p-4 rounded-xl bg-yellow-500/10 border border-yellow-500/20">
        <h3 className="text-sm font-semibold text-yellow-400 mb-2 flex items-center">
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="Refine 13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          Quick Instructions
        </h3>
        <ul className="text-xs text-gray-400 space-y-2 list-disc list-inside">
          <li>Ensure the ESP32 is disconnected from power before wiring.</li>
          <li>Common GND connection is required for all modules.</li>
          <li>Check voltage levels (3.3V vs 5V) for sensor compatibility.</li>
        </ul>
      </div>
    </motion.div>
  );
};

export default WiringPanel;
