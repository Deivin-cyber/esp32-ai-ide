import React from 'react';

const BuildPipelineStatus = ({ status, pipelineState }) => {
  const ps = pipelineState || status?.pipelineState;

  const steps = [
    { key: 'validationStatus', label: 'GPIO / Validation', fallback: ps?.validation },
    { key: 'orchestrationStatus', label: 'Orchestration', fallback: ps?.orchestration },
    { key: 'firmwareGenerated', label: 'Firmware Assembly', fallback: ps?.assembly },
    { key: 'compileStatus', label: 'Compiling Build', fallback: ps?.compilation },
    { key: 'flashStatus', label: 'Flash to Device', fallback: ps?.flashing },
  ];

  const resolveState = (step) => {
    const v = status?.[step.key];
    if (v && v !== 'idle') return v;
    const fb = step.fallback;
    if (fb === 'success') return 'success';
    if (fb === 'failed') return 'error';
    if (fb === 'skipped') return 'skipped';
    if (fb === 'blocked') return 'blocked';
    return 'idle';
  };

  const getStatusIcon = (state) => {
    switch (state) {
      case 'success':
        return (
          <div className="w-6 h-6 rounded-full bg-green-500/20 border border-green-500 flex items-center justify-center">
            <svg className="w-4 h-4 text-green-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M5 13l4 4L19 7" />
            </svg>
          </div>
        );
      case 'pending':
        return (
          <div className="w-6 h-6 rounded-full bg-blue-500/20 border border-blue-500 flex items-center justify-center animate-spin">
            <svg className="w-4 h-4 text-blue-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
            </svg>
          </div>
        );
      case 'error':
        return (
          <div className="w-6 h-6 rounded-full bg-red-500/20 border border-red-500 flex items-center justify-center">
            <svg className="w-4 h-4 text-red-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M6 18L18 6M6 6l12 12" />
            </svg>
          </div>
        );
      case 'blocked':
        return (
          <div className="w-6 h-6 rounded-full bg-orange-500/20 border border-orange-500 flex items-center justify-center">
            <svg className="w-4 h-4 text-orange-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M18.364 18.364A9 9 0 005.636 5.636m12.728 12.728A9 9 0 015.636 5.636m12.728 12.728L5.636 5.636" />
            </svg>
          </div>
        );
      case 'skipped':
        return (
          <div className="w-6 h-6 rounded-full bg-gray-500/20 border border-gray-500 flex items-center justify-center">
            <svg className="w-4 h-4 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
            </svg>
          </div>
        );
      default:
        return (
          <div className="w-6 h-6 rounded-full bg-white/5 border border-white/10 flex items-center justify-center">
            <div className="w-2 h-2 rounded-full bg-gray-600" />
          </div>
        );
    }
  };

  const stateLabel = (state) => {
    if (state === 'blocked') return 'Blocked';
    if (state === 'skipped') return 'Skipped';
    if (state === 'pending') return 'Processing...';
    if (state === 'error') return 'Failed';
    if (state === 'success') return 'OK';
    return null;
  };

  return (
    <div className="p-6 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-2xl">
      <h2 className="text-sm font-semibold text-gray-400 uppercase tracking-widest mb-6">Build Pipeline Status</h2>
      <div className="space-y-6">
        {steps.map((step, index) => {
          const state = resolveState(step);
          const sub = stateLabel(state);
          return (
            <div key={step.key} className="relative flex items-center group">
              {index < steps.length - 1 && (
                <div className="absolute left-3 top-6 w-0.5 h-6 bg-white/10" />
              )}
              <div className="flex items-center w-full">
                <div className="mr-4">{getStatusIcon(state)}</div>
                <div className="flex-1">
                  <p className="text-sm font-medium text-gray-300">{step.label}</p>
                  {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default BuildPipelineStatus;
