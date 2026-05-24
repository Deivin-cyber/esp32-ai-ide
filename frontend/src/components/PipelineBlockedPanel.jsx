import React from 'react';
import { AlertOctagon } from 'lucide-react';

const PipelineBlockedPanel = ({ pipelineState, fatalReason }) => {
  if (!pipelineState) return null;
  const blocked =
    pipelineState.compilation === 'blocked' ||
    pipelineState.validation === 'failed' ||
    pipelineState.assembly === 'failed' ||
    pipelineState.assembly === 'skipped';

  if (!blocked) return null;

  return (
    <div className="p-4 bg-red-500/10 border border-red-500/40 rounded-xl">
      <div className="flex items-start gap-3">
        <AlertOctagon className="text-red-400 shrink-0 mt-0.5" size={18} />
        <div className="flex-1 min-w-0">
          <h3 className="text-sm font-semibold text-red-300">Pipeline halted</h3>
          <p className="text-xs text-red-200/80 mt-1">
            {fatalReason || pipelineState.fatalReason || 'Fatal orchestration failure'}
          </p>
          <p className="text-xs text-gray-400 mt-2">
            Compile and flash are blocked until validation passes and firmware is generated.
          </p>
          <dl className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2 text-[10px] font-mono">
            {['validation', 'orchestration', 'assembly', 'compilation', 'flashing'].map((key) => (
              <div key={key} className="bg-black/30 rounded px-2 py-1 border border-white/5">
                <dt className="text-gray-500 uppercase">{key}</dt>
                <dd className="text-gray-200 capitalize">{pipelineState[key] || '—'}</dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </div>
  );
};

export default PipelineBlockedPanel;
