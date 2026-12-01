import React, { useId } from 'react';
import { Cpu } from 'lucide-react';
import boardCatalog from '../../../backend/db/boardProfiles.json';

const BoardProfileSelector = ({ value, onChange, disabled }) => {
  const id = useId();

  return (
    <div className="flex items-center gap-2">
      <Cpu size={14} className="text-cyan-400 shrink-0" />
      <label htmlFor={id} className="text-xs text-gray-500 shrink-0">Board</label>
      <select
        id={id}
        value={value || ''}
        onChange={(event) => onChange?.(event.target.value)}
        disabled={disabled}
        className="flex-1 min-w-0 px-2 py-1.5 rounded-lg text-sm bg-[#252526] border border-gray-700 text-gray-200 focus:border-cyan-500 focus:outline-none"
      >
        <option value="">Choose a board</option>
        {boardCatalog.profiles.map((profile) => (
          <option key={profile.id} value={profile.id}>
            {profile.name} ({profile.chip})
          </option>
        ))}
      </select>
    </div>
  );
};

export default BoardProfileSelector;
