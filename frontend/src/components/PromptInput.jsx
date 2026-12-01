import React, { useEffect, useRef, useState } from 'react';
import { ArrowUp, Bot, Lightbulb, Sparkles, UserRound } from 'lucide-react';
import BoardProfileSelector from './BoardProfileSelector';

const starterSuggestions = [
  'Create a smoke detector with MQ2 and buzzer',
  'Build a motion-triggered relay',
  'Monitor temperature and humidity with DHT11',
];

const updateSuggestions = [
  'add PIR sensor',
  'remove buzzer',
  'change relay delay to 5 seconds',
  'add Telegram alerts',
];

const revisionLabel = (mode) =>
  mode === 'full-regeneration-requested' ? 'full regeneration requested' : 'incremental update';

const PromptInput = ({
  onSubmitPrompt,
  boardProfileId,
  onBoardProfileChange,
  isGenerating: isGeneratingProp,
  messages = [],
  workspaceId,
  orchestrationDiff,
}) => {
  const [prompt, setPrompt] = useState('');
  const busy = !!isGeneratingProp;
  const hasWorkspace = !!workspaceId;
  const scrollRef = useRef(null);
  const suggestions = hasWorkspace ? updateSuggestions : starterSuggestions;

  useEffect(() => {
    scrollRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, busy]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const value = prompt.trim();
    if (!value || busy) return;

    setPrompt('');
    await onSubmitPrompt(value, { mode: hasWorkspace ? 'update' : 'create' });
  };

  return (
    <div className="h-full flex flex-col bg-vscode-bg">
      <div className="border-b border-vscode-border px-5 py-3 flex items-center justify-between bg-[#202020]">
        <div>
          <h1 className="text-sm font-semibold text-white">AI Workspace</h1>
          <p className="text-xs text-gray-400">
            {hasWorkspace ? `Editing ${workspaceId}` : 'Describe the embedded system you want to build.'}
          </p>
        </div>
        <div className="w-[280px]">
          <BoardProfileSelector
            value={boardProfileId}
            onChange={onBoardProfileChange}
            disabled={busy || hasWorkspace}
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto custom-scrollbar px-5 py-5">
        <div className="mx-auto max-w-4xl space-y-4">
          {messages.length === 0 && (
            <div className="rounded-lg border border-vscode-border bg-[#252526] p-5">
              <div className="flex items-start gap-3">
                <div className="h-9 w-9 shrink-0 rounded bg-vscode-accent/20 flex items-center justify-center text-blue-300">
                  <Sparkles size={20} />
                </div>
                <div className="space-y-2">
                  <h2 className="text-lg font-semibold text-white">Build ESP32 firmware through conversation</h2>
                  <p className="text-sm text-gray-400 leading-relaxed">
                    Start with a complete project idea, then keep refining the same workspace with follow-up requests.
                    I will preserve orchestration state, explain changes, and only compile when you ask.
                  </p>
                </div>
              </div>
            </div>
          )}

          {messages.map((message, index) => (
            <div
              key={`${message.role}-${message.createdAt || index}`}
              className={`flex gap-3 ${message.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {message.role !== 'user' && (
                <div className="h-8 w-8 shrink-0 rounded bg-blue-500/15 flex items-center justify-center text-blue-300">
                  <Bot size={18} />
                </div>
              )}
              <div
                className={`max-w-[78%] rounded-lg border px-4 py-3 ${
                  message.role === 'user'
                    ? 'bg-vscode-accent text-white border-blue-400/40'
                    : 'bg-[#252526] text-gray-200 border-vscode-border'
                }`}
              >
                <p className="text-sm leading-relaxed whitespace-pre-wrap">{message.content}</p>
                {message.reasoningSummary && (
                  <div className="mt-3 rounded border border-vscode-border bg-black/20 p-3 text-xs text-gray-300">
                    <div className="flex items-center gap-2 text-gray-200 font-medium mb-1">
                      <Lightbulb size={14} />
                      <span>Reasoning summary</span>
                    </div>
                    {message.reasoningSummary}
                  </div>
                )}
                {message.orchestrationDiff && (
                  <div className="mt-3 flex flex-wrap gap-2 text-[11px]">
                    {message.orchestrationDiff.modules?.added?.map((item) => (
                      <span key={`added-${item}`} className="rounded border border-green-500/40 px-2 py-1 text-green-300 bg-green-500/10">
                        Added {item}
                      </span>
                    ))}
                    {message.orchestrationDiff.modules?.removed?.map((item) => (
                      <span key={`removed-${item}`} className="rounded border border-red-500/40 px-2 py-1 text-red-300 bg-red-500/10">
                        Removed {item}
                      </span>
                    ))}
                  </div>
                )}
                {message.suggestions?.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    {message.suggestions.map((suggestion) => (
                      <button
                        key={suggestion}
                        type="button"
                        onClick={() => setPrompt(suggestion)}
                        className="rounded border border-gray-600 px-2.5 py-1 text-xs text-gray-300 hover:border-blue-400 hover:text-white hover:bg-blue-500/10"
                      >
                        {suggestion}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              {message.role === 'user' && (
                <div className="h-8 w-8 shrink-0 rounded bg-gray-700 flex items-center justify-center text-gray-200">
                  <UserRound size={17} />
                </div>
              )}
            </div>
          ))}

          {busy && (
            <div className="flex gap-3">
              <div className="h-8 w-8 shrink-0 rounded bg-blue-500/15 flex items-center justify-center text-blue-300">
                <Bot size={18} />
              </div>
              <div className="rounded-lg border border-vscode-border bg-[#252526] px-4 py-3 text-sm text-gray-300">
                Updating orchestration state...
              </div>
            </div>
          )}
          <div ref={scrollRef} />
        </div>
      </div>

      <div className="border-t border-vscode-border bg-[#202020] px-5 py-4">
        <div className="mx-auto max-w-4xl space-y-3">
          <div className="flex flex-wrap gap-2">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => setPrompt(suggestion)}
                disabled={busy}
                className="rounded border border-vscode-border px-3 py-1.5 text-xs text-gray-300 hover:bg-vscode-hover hover:text-white disabled:opacity-50"
              >
                {suggestion}
              </button>
            ))}
          </div>

          <form onSubmit={handleSubmit} className="flex items-end gap-3 rounded-lg border border-vscode-border bg-[#1e1e1e] p-3 focus-within:border-vscode-accent">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={hasWorkspace ? 'Ask for an incremental change...' : 'Describe your ESP32 project...'}
              className="min-h-[52px] max-h-40 flex-1 resize-none bg-transparent text-sm leading-relaxed text-gray-100 placeholder-gray-500 focus:outline-none"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
            />
            <button
              type="submit"
              disabled={!prompt.trim() || busy}
              title={hasWorkspace ? 'Apply workspace update' : 'Create workspace'}
              className="h-10 w-10 shrink-0 rounded bg-vscode-accent text-white flex items-center justify-center hover:bg-blue-600 disabled:bg-gray-700 disabled:text-gray-500"
            >
              {busy ? (
                <span className="h-4 w-4 rounded-full border-2 border-white/30 border-t-white animate-spin" />
              ) : (
                <ArrowUp size={18} />
              )}
            </button>
          </form>
          {orchestrationDiff && (
            <p className="text-xs text-gray-500">
              Revision {orchestrationDiff.revision}: {revisionLabel(orchestrationDiff.updateMode)}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};

export default PromptInput;
