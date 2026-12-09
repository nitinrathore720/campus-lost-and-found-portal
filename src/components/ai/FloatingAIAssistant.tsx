import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Sparkles, X, ArrowRight, Wand2 } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { aiService, DescribeSuggestion } from '../../services/aiService';
import { isDemoMode } from '../../services/config';
import { PublicItem } from '../../types/models';
import { ItemTypeBadge } from '../ui/StatusBadge';

interface Message {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  matches?: PublicItem[];
  suggestion?: DescribeSuggestion;
}

interface FloatingAIAssistantProps {
  open: boolean;
  onClose: () => void;
}

export const FloatingAIAssistant: React.FC<FloatingAIAssistantProps> = ({ open, onClose }) => {
  const [mode, setMode] = useState<'match' | 'describe'>('match');
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const isDemo = isDemoMode();
  const [messages, setMessages] = useState<Message[]>([
    {
      id: 'welcome',
      role: 'assistant',
      text: isDemo
        ? 'Hi! I am the Campus Lost & Found Assistant (Mock Demo Mode). Ask me to search portal records, improve an item description, or explain how verified claims work.'
        : 'Hi! I am the Campus Lost & Found Assistant. Ask me to search live portal database records for a lost item, improve an item description, or explain how verified claims work.',
    },
  ]);

  const handleSend = async (customPrompt?: string) => {
    const query = (customPrompt ?? input).trim();
    if (!query || loading) return;

    const userMsg: Message = { id: `u-${Date.now()}`, role: 'user', text: query };
    setMessages((prev) => [...prev, userMsg]);
    if (!customPrompt) setInput('');
    setLoading(true);

    try {
      if (mode === 'describe') {
        const suggestion = await aiService.describeItem(query, 'lost');
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: `Here is an improved listing draft based on your input:`,
            suggestion,
          },
        ]);
      } else {
        const res = await aiService.findMatchesFromQuery(query);
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: 'assistant',
            text: res.answer,
            matches: res.matches,
          },
        ]);
      }
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        {
          id: `err-${Date.now()}`,
          role: 'assistant',
          text: err instanceof Error ? err.message : 'Unable to process request right now.',
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.aside
          initial={{ opacity: 0, y: 24, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.96 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          aria-label="Campus AI Assistant"
          className="fixed bottom-20 right-4 sm:right-6 z-50 w-[calc(100vw-2rem)] sm:w-[420px] max-h-[76vh] flex flex-col rounded-2xl glass-obsidian border border-white/12 shadow-[0_24px_70px_-15px_rgba(0,0,0,0.85)] overflow-hidden"
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-[#0F1526] via-[#1B2142] to-[#312E81] px-4 py-3.5 text-white border-b border-white/10 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-lg bg-white/10 border border-[#E2C792]/30 flex items-center justify-center">
                <Bot className="w-4 h-4 text-[#E2C792]" />
              </div>
              <div>
                <h2 className="font-display font-semibold text-sm leading-tight">
                  Campus AI Assistant
                </h2>
                <p className="text-[11px] text-slate-300">
                  {isDemo
                    ? 'Demo Mock Adapter · Searches Real Records Only'
                    : 'Grounded in Portal Records · Privacy Protected'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI Assistant"
              className="p-1.5 rounded-lg text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Mode Toggle */}
          <div className="px-4 py-2 bg-[#0A0F1A]/90 border-b border-white/8 flex items-center gap-2">
            <button
              type="button"
              onClick={() => setMode('match')}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'match'
                  ? 'bg-indigo-500/20 text-white border border-indigo-400/35 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Sparkles className="w-3.5 h-3.5 text-[#E2C792]" />
              Find Matches &amp; Help
            </button>
            <button
              type="button"
              onClick={() => setMode('describe')}
              className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                mode === 'describe'
                  ? 'bg-indigo-500/20 text-white border border-indigo-400/35 shadow-xs'
                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5 text-indigo-300" />
              Improve Description
            </button>
          </div>

          {/* Quick Prompt Suggestions */}
          <div className="px-4 py-2 border-b border-white/8 bg-[#0B101C]/70 flex items-center gap-1.5 overflow-x-auto">
            {[
              'Found stationery at library',
              'How does claiming work?',
              'Lost black headphones in Main Block',
            ].map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => handleSend(prompt)}
                className="px-2.5 py-1 rounded-md bg-white/5 hover:bg-indigo-500/20 border border-white/10 hover:border-indigo-400/30 text-slate-300 hover:text-white text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer"
              >
                {prompt}
              </button>
            ))}
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto p-4 space-y-3 bg-[#07090F]/80">
            {messages.map((msg) => (
              <motion.div
                key={msg.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2 }}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-br from-indigo-600 to-violet-700 text-white border border-indigo-400/30 shadow-md'
                      : 'bg-[#111726] border border-white/10 text-slate-200 shadow-xs'
                  }`}
                >
                  {msg.text}
                </div>

                {msg.matches && msg.matches.length > 0 && (
                  <div className="mt-2 space-y-2 w-full">
                    {msg.matches.map((item) => (
                      <Link
                        key={item.id}
                        to={`/items/${item.id}`}
                        onClick={onClose}
                        className="block p-2.5 rounded-xl bg-[#111726] border border-white/10 hover:border-[#E2C792]/40 transition-all shadow-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white truncate">
                            {item.title}
                          </span>
                          <ItemTypeBadge type={item.type} />
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1 flex items-center justify-between">
                          <span>
                            {item.location} · {item.category}
                          </span>
                          <span className="text-[#E2C792] font-medium inline-flex items-center gap-0.5">
                            Details <ArrowRight className="w-3 h-3" />
                          </span>
                        </div>
                      </Link>
                    ))}
                  </div>
                )}

                {msg.suggestion && (
                  <div className="mt-2 w-full rounded-xl bg-[#111726] border border-white/10 p-3 text-xs space-y-1.5">
                    <div>
                      <span className="font-semibold text-slate-400">Suggested Title: </span>
                      <span className="font-semibold text-white">
                        {msg.suggestion.improved_title}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-400">Category / Location: </span>
                      <span className="text-[#E2C792] font-medium">
                        {msg.suggestion.suggested_category} · {msg.suggestion.suggested_location}
                      </span>
                    </div>
                    <p className="text-slate-300 bg-[#0A0F1A] p-2 rounded-lg border border-white/8">
                      {msg.suggestion.improved_description}
                    </p>
                  </div>
                )}
              </motion.div>
            ))}
            {loading && (
              <div className="text-xs text-slate-400 italic">Checking portal records...</div>
            )}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSend();
            }}
            className="p-3 bg-[#0B101C] border-t border-white/10 flex items-center gap-2"
          >
            <label htmlFor="ai-assistant-input" className="sr-only">
              Ask AI Assistant
            </label>
            <input
              id="ai-assistant-input"
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder={
                mode === 'describe'
                  ? 'Describe your lost/found item briefly...'
                  : 'Ask about items or claim steps...'
              }
              className="flex-1 px-3 py-2 rounded-xl input-obsidian text-xs"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              aria-label="Send message"
              className="p-2.5 rounded-xl btn-futuristic-primary text-white disabled:opacity-50 cursor-pointer"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </motion.aside>
      )}
    </AnimatePresence>
  );
};
