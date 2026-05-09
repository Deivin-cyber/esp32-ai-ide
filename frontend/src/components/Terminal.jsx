import React, { useRef, useEffect } from 'react';

const Terminal = ({ logs }) => {
  const terminalEndRef = useRef(null);

  useEffect(() => {
    if (terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  return (
    <div className="font-mono text-xs text-green-400 whitespace-pre-wrap leading-relaxed">
      {logs || 'Terminal ready. Awaiting commands...'}
      <div ref={terminalEndRef} />
    </div>
  );
};

export default Terminal;
