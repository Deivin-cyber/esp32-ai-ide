import React from 'react';
import { Cpu, AlertTriangle, Pin } from 'lucide-react';

const BoardProfilePanel = ({ boardProfile, boardDiagnostics, unavailablePins = [] }) => {
  if (!boardProfile && !boardDiagnostics) return null;

  const profile = boardDiagnostics?.boardProfile || boardProfile;
  const warnings = Array.isArray(boardDiagnostics?.capabilityWarnings) ? boardDiagnostics.capabilityWarnings : [];
  const reserved = Array.isArray(boardDiagnostics?.reservedResources) ? boardDiagnostics.reservedResources : [];
  const unavailable = Array.isArray(boardDiagnostics?.unavailablePins) ? boardDiagnostics.unavailablePins : unavailablePins;

  return (
    <div className="p-4 bg-white/5 backdrop-blur-xl border border-white/10 rounded-2xl shadow-xl">
      <div className="flex items-center gap-2 mb-3">
        <Cpu size={16} className="text-cyan-400" />
        <h3 className="text-sm font-semibold text-gray-300 uppercase tracking-widest">Board Profile</h3>
      </div>

      {profile && (
        <div className="mb-3">
          <p className="text-white font-medium">{profile?.name || 'Unknown Board'}</p>
          <p className="text-xs text-gray-500">
            {profile?.chip || 'Unknown Chip'} · {profile?.fqbn || 'Unknown FQBN'}
          </p>
          {profile?.description && (
            <p className="text-xs text-gray-400 mt-1">{profile.description}</p>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        <div className="bg-black/20 rounded-lg p-3 border border-white/5">
          <div className="flex items-center gap-1 text-gray-400 mb-1">
            <Pin size={12} />
            <span>Reserved / unavailable</span>
          </div>
          <p className="text-gray-300 font-mono break-words">
            {Array.isArray(reserved) && reserved.length > 0 ? reserved.map((p) => `GPIO${p}`).join(', ') : '—'}
          </p>
          {Array.isArray(unavailable) && unavailable.length > 0 && unavailable.length !== reserved.length && (
            <p className="text-gray-500 mt-1 font-mono">
              Unavailable: {unavailable.map((p) => `GPIO${p}`).join(', ')}
            </p>
          )}
        </div>

        {Array.isArray(boardDiagnostics?.onboardPeripherals) && boardDiagnostics.onboardPeripherals.length > 0 && (
          <div className="bg-black/20 rounded-lg p-3 border border-white/5">
            <p className="text-gray-400 mb-1">Onboard peripherals</p>
            <ul className="text-gray-300 space-y-0.5">
              {boardDiagnostics.onboardPeripherals.map((o) => (
                <li key={o?.id || Math.random()}>
                  {o?.label || 'Unknown'}: GPIO{o?.pin || '?'}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {Array.isArray(warnings) && warnings.length > 0 && (
        <div className="mt-3 space-y-1">
          <div className="flex items-center gap-1 text-yellow-400 text-xs font-medium">
            <AlertTriangle size={12} />
            <span>Board capability warnings ({warnings.length})</span>
          </div>
          <ul className="text-xs text-yellow-200/80 space-y-1 max-h-24 overflow-y-auto">
            {warnings.map((w, i) => (
              <li key={i} className="pl-4 list-disc">
                {w?.message || 'Unknown warning'}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default BoardProfilePanel;
