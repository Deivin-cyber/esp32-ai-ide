import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { Cpu } from 'lucide-react';

const API_BASE = 'http://localhost:3000/api';

const BoardProfileSelector = ({ value, onChange, disabled }) => {
  const [profiles, setProfiles] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    axios
      .get(`${API_BASE}/board-profiles`)
      .then((res) => {
        setProfiles(res.data.profiles || []);
        if (!value && res.data.defaultProfileId) {
          onChange?.(res.data.defaultProfileId);
        }
      })
      .catch(() => setProfiles([]))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex items-center gap-2">
      <Cpu size={14} className="text-cyan-400 shrink-0" />
      <label className="text-xs text-gray-500 shrink-0">Board</label>
      <select
        value={value || ''}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={disabled || loading}
        className="flex-1 min-w-0 px-2 py-1.5 rounded-lg text-sm bg-[#252526] border border-gray-700 text-gray-200 focus:border-cyan-500 focus:outline-none"
      >
        {loading ? (
          <option value="">Loading boards...</option>
        ) : (
          profiles.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} ({p.chip})
            </option>
          ))
        )}
      </select>
    </div>
  );
};

export default BoardProfileSelector;
