import React, { useRef, useState } from 'react';
import { Loader2, MessageSquareText, Send, Sparkles } from 'lucide-react';
import type { TranslationStrings } from '../i18n';
import type { AIProvider, DirectorChatMessage, UILanguage } from '../types';

interface AIDirectorChatPanelProps {
  messages: DirectorChatMessage[];
  isSending: boolean;
  chatError: string | null;
  providers: AIProvider[];
  selectedProviderId: string;
  hasGoogleToken: boolean;
  onSelectProviderId: (id: string) => void;
  onSendMessage: (prompt: string) => Promise<void>;
  uiLang: UILanguage;
  t: TranslationStrings;
}

export const AIDirectorChatPanel: React.FC<AIDirectorChatPanelProps> = ({
  messages,
  isSending,
  chatError,
  providers,
  selectedProviderId,
  hasGoogleToken,
  onSelectProviderId,
  onSendMessage,
  uiLang,
  t,
}) => {
  const [draft, setDraft] = useState('');
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const quickPrompts =
    uiLang === 'fa'
      ? [
          'لوگو رو ببر پایین راست، سایز ۲۲٪ و شفافیت ۷۵٪',
          'ویدیو رو ۹:۱۶ عمودی کن و لوگو رو بذار بالا چپ',
          'زیرنویس رو بزرگ‌تر کن با پس‌زمینه کادر تیره',
          'زمان کل زیرنویس‌ها رو ۰.۵ ثانیه ببر جلو',
        ]
      : [
          'Move logo to bottom-right, 22% size, 75% opacity',
          'Switch video to 9:16 Reels crop and put logo top-left',
          'Make subtitles larger, bold, with dark box backdrop',
          'Shift all subtitle timings +0.5 seconds later',
        ];

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = draft.trim();
    if (!text || isSending) return;
    setDraft('');
    await onSendMessage(text);
    setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);
  };

  return (
    <div className="rounded-xl border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-[#111114] p-4 flex flex-col gap-3.5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MessageSquareText className="w-4 h-4 text-zinc-900 dark:text-zinc-100 shrink-0" />
            <h3 className="text-sm font-semibold text-zinc-950 dark:text-white">{t.directorChatTitle}</h3>
          </div>
          <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-1 leading-relaxed">{t.directorChatSubtitle}</p>
        </div>
      </div>

      {/* Active Engine Switcher (Gemini, OpenAI, Anthropic, 9router, Bynara) */}
      <select
        value={selectedProviderId}
        onChange={(e) => onSelectProviderId(e.target.value)}
        className="w-full min-h-[40px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-xs text-zinc-950 dark:text-white focus:outline-none"
      >
        <option value="auto">{t.autoFallbackOption}</option>
        {hasGoogleToken && <option value="google-oauth">{t.googleAccountOption} (gemini-4-hydrogen)</option>}
        {providers.map((p) => (
          <option key={p.id} value={p.id}>
            {p.name} ({p.model})
          </option>
        ))}
      </select>

      {/* Quick Prompt Presets */}
      <div>
        <div className="text-[11px] font-medium text-zinc-500 dark:text-zinc-400 mb-1.5">
          {t.quickPromptsLabel}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {quickPrompts.map((qp) => (
            <button
              key={qp}
              type="button"
              disabled={isSending}
              onClick={() => void onSendMessage(qp)}
              className="text-left min-h-[34px] px-2.5 py-1.5 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-[11px] text-zinc-800 dark:text-zinc-200 hover:border-zinc-500 dark:hover:border-zinc-500 transition disabled:opacity-40"
            >
              {qp}
            </button>
          ))}
        </div>
      </div>

      {/* Conversation History */}
      <div className="min-h-[200px] max-h-[320px] overflow-y-auto rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] p-3 flex flex-col gap-2.5">
        {messages.length === 0 ? (
          <div className="flex-1 flex flex-col items-center justify-center text-center py-8 px-4 text-xs text-zinc-500 dark:text-zinc-400">
            <Sparkles className="w-5 h-5 mb-2 text-zinc-400" />
            <span>{t.directorChatSubtitle}</span>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex flex-col gap-1 max-w-[92%] ${
                msg.role === 'user' ? 'self-end items-end' : 'self-start items-start'
              }`}
            >
              <div
                dir="auto"
                className={`rounded-lg px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-zinc-950 text-white dark:bg-white dark:text-zinc-950'
                    : 'bg-white dark:bg-[#111114] border border-zinc-200 dark:border-zinc-800 text-zinc-900 dark:text-zinc-100'
                }`}
              >
                {msg.text}
              </div>
              {msg.appliedSummary && msg.appliedSummary.length > 0 && (
                <div className="text-[11px] font-mono-tabular text-zinc-500 dark:text-zinc-400 px-1">
                  {t.appliedChangesLabel}: {msg.appliedSummary.join(' · ')}
                </div>
              )}
              {msg.providerName && (
                <div className="text-[10px] text-zinc-400 dark:text-zinc-500 px-1">{msg.providerName}</div>
              )}
            </div>
          ))
        )}
        {isSending && (
          <div className="self-start flex items-center gap-2 text-xs text-zinc-500 dark:text-zinc-400 px-2 py-1">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            <span>...</span>
          </div>
        )}
        <div ref={listEndRef} />
      </div>

      {chatError && (
        <div className="rounded-lg border border-red-300 dark:border-red-900 bg-red-50 dark:bg-red-950/30 px-3 py-2 text-xs text-red-700 dark:text-red-300">
          {chatError}
        </div>
      )}

      {/* Prompt Input Bar */}
      <form onSubmit={(e) => void handleSubmit(e)} className="flex items-center gap-2">
        <input
          type="text"
          dir="auto"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder={t.directorChatPlaceholder}
          className="flex-1 min-h-[44px] px-3 rounded-lg border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-[#09090B] text-xs text-zinc-950 dark:text-white focus:outline-none focus:ring-1 focus:ring-zinc-400"
        />
        <button
          type="submit"
          disabled={isSending || !draft.trim()}
          className="min-h-[44px] px-4 rounded-lg bg-zinc-950 text-white dark:bg-white dark:text-zinc-950 text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition flex items-center gap-1.5 shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{t.sendPromptBtn}</span>
        </button>
      </form>
    </div>
  );
};
