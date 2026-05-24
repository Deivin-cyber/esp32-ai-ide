import React, { useState } from 'react';
import { Sparkles, ArrowRight } from 'lucide-react';
import BoardProfileSelector from './BoardProfileSelector';

const PromptInput = ({ onGenerate, boardProfileId, onBoardProfileChange, isGenerating: isGeneratingProp }) => {
  const [prompt, setPrompt] = useState('');
  const [isGenerating, setIsGenerating] = useState(false);
  const busy = isGeneratingProp ?? isGenerating;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    
    setIsGenerating(true);
    await onGenerate(prompt);
    setIsGenerating(false);
  };

  return (
    <div className="h-full flex flex-col items-center justify-center bg-vscode-bg p-8">
      <div className="max-w-2xl w-full space-y-8">
        <div className="text-center space-y-4">
          <div className="inline-flex items-center justify-center p-3 bg-blue-500/10 rounded-2xl mb-4">
            <Sparkles className="w-10 h-10 text-blue-400" />
          </div>
          <h1 className="text-4xl font-bold text-white tracking-tight">
            Build for ESP32-S3 with AI
          </h1>
          <p className="text-gray-400 text-lg">
            Describe your project in natural language. We'll assemble verified modules into production-ready firmware.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="relative mt-8">
          <div className="absolute inset-0 bg-gradient-to-r from-blue-500 to-purple-600 rounded-2xl blur opacity-20 transition-opacity duration-500 hover:opacity-30"></div>
          <div className="relative bg-[#1e1e1e] border border-gray-700 rounded-2xl shadow-2xl flex flex-col p-2 transition-all duration-300 focus-within:border-blue-500 focus-within:ring-1 focus-within:ring-blue-500">
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="E.g., Create a smoke detector with MQ2 sensor that triggers a buzzer and sends a WiFi alert..."
              className="w-full bg-transparent text-gray-200 placeholder-gray-500 p-4 min-h-[120px] resize-none focus:outline-none text-lg leading-relaxed"
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleSubmit(e);
                }
              }}
            />
            <div className="px-2 pt-2 border-t border-gray-800">
              <BoardProfileSelector
                value={boardProfileId}
                onChange={onBoardProfileChange}
                disabled={busy}
              />
            </div>
            <div className="flex justify-between items-center p-2 border-t border-gray-800">
              <span className="text-xs text-gray-500 pl-2">Press Enter to generate, Shift+Enter for new line</span>
              <button
                type="submit"
                disabled={!prompt.trim() || busy}
                className={`flex items-center space-x-2 px-6 py-2.5 rounded-xl font-medium transition-all ${
                  prompt.trim() && !busy
                    ? 'bg-blue-600 hover:bg-blue-500 text-white shadow-lg shadow-blue-500/30' 
                    : 'bg-gray-800 text-gray-500 cursor-not-allowed'
                }`}
              >
                <span>{busy ? 'Assembling...' : 'Generate Code'}</span>
                {busy ? (
                  <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                ) : (
                  <ArrowRight size={18} />
                )}
              </button>
            </div>
          </div>
        </form>

        <div className="flex flex-wrap justify-center gap-3 mt-8">
          {['Motion triggered relay', 'DHT11 Temp & Humidity monitor', 'WiFi Smart Switch'].map((suggestion) => (
            <button
              key={suggestion}
              type="button"
              onClick={() => setPrompt(suggestion)}
              className="px-4 py-2 rounded-full border border-gray-700 text-sm text-gray-400 hover:text-gray-200 hover:border-gray-500 hover:bg-gray-800 transition-colors"
            >
              {suggestion}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

export default PromptInput;
