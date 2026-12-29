import { useState } from 'react';
import { Send } from 'lucide-react';
import { authFetch } from '../lib/firebase.ts';
import { playTapChime } from '../lib/feedback.ts';
import type { HouseholdStateDTO } from '../lib/types.ts';
import { BijuAvatar } from './BijuAvatar.tsx';

interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}

const STARTER_PROMPTS = [
  'Why is my bill this amount?',
  'How do I stay under 500 units?',
  'Which appliance should I adjust first?',
  'What specs are still unverified?',
];

export function CompanionView({
  state,
  onEnableAi,
}: {
  state: HouseholdStateDTO;
  onEnableAi: (enabled: boolean) => Promise<void>;
}) {
  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      role: 'assistant',
      text: `Hey there! I’m Biju, your Wattistry guide. Ask me anything about your ${state.household.city} bill, TNPDCL slabs, or which appliance to check next—I only use your saved data and never invent specs.`,
    },
  ]);
  const [draft, setDraft] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!state.user.aiEnabled) {
    return (
      <div className="card-3d mx-auto max-w-xl p-8 text-center">
        <div className="flex justify-center">
          <BijuAvatar mood="curious" size="lg" animate={false} />
        </div>
        <h1 className="mt-4 text-xl font-bold text-[#202824]">Biju is taking a nap</h1>
        <p className="mt-2 text-sm leading-relaxed text-[#68736D]">
          The AI Companion is turned off. All calculators, quests, and room tools still work
          normally—wake Biju up whenever you want quick explanations.
        </p>
        <button
          type="button"
          onClick={() => onEnableAi(true)}
          className="btn-3d btn-3d-primary mt-5 min-h-[48px] rounded-2xl px-6 text-sm font-bold cursor-pointer"
        >
          Wake up Biju
        </button>
      </div>
    );
  }

  const sendMessage = async (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || loading) return;
    playTapChime();
    setError(null);
    const nextHistory = [...messages, { role: 'user' as const, text: trimmed }];
    setMessages(nextHistory);
    setDraft('');
    setLoading(true);
    try {
      const res = await authFetch('/api/companion', {
        method: 'POST',
        body: JSON.stringify({
          message: trimmed,
          history: nextHistory.slice(-6),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not reach companion.');
      setMessages((prev) => [...prev, { role: 'assistant', text: data.reply }]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-4">
      <div className="card-3d flex items-center justify-between gap-4 p-4 sm:p-5">
        <div className="flex items-center gap-3.5">
          <BijuAvatar mood={loading ? 'curious' : 'happy'} size="sm" interactive />
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#202824]">Ask Biju</h1>
            <p className="text-xs text-[#68736D]">
              Friendly energy companion · grounded in your inventory
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => onEnableAi(false)}
          className="btn-3d btn-3d-white min-h-[40px] rounded-xl px-3.5 text-xs font-bold text-[#68736D] whitespace-nowrap cursor-pointer"
        >
          Disable
        </button>
      </div>

      <section className="card-3d flex min-h-[420px] flex-col justify-between p-4 sm:p-6">
        <div className="space-y-4 overflow-y-auto pb-4">
          {messages.map((m, idx) => (
            <div
              key={idx}
              className={`animate-pop-in flex items-end gap-2 ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {m.role === 'assistant' && <BijuAvatar mood="happy" size="xs" animate={false} />}
              <div
                className={`max-w-[82%] rounded-2xl border-2 px-4 py-3 text-sm font-medium leading-relaxed whitespace-pre-line shadow-xs ${
                  m.role === 'user'
                    ? 'border-[#0D3F2F] bg-gradient-to-br from-[#186E52] to-[#145C45] text-white'
                    : 'border-[#E5EAE3] bg-[#F7F8F5] text-[#202824]'
                }`}
              >
                {m.text}
              </div>
            </div>
          ))}
          {loading && (
            <div className="flex items-end gap-2">
              <BijuAvatar mood="curious" size="xs" />
              <div className="rounded-2xl border-2 border-[#E5EAE3] bg-[#F7F8F5] px-4 py-3 text-sm text-[#68736D]">
                Checking your rooms & slabs...
              </div>
            </div>
          )}
        </div>

        <div className="border-t-2 border-[#EEF1EC] pt-4">
          <div className="mb-3 flex gap-2 overflow-x-auto pb-1">
            {STARTER_PROMPTS.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => sendMessage(q)}
                disabled={loading}
                className="btn-3d btn-3d-white min-h-[38px] rounded-xl px-3 text-xs font-bold text-[#145C45] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {error && (
            <p className="mb-2 text-xs font-semibold text-[#C74444]" role="alert">
              {error}
            </p>
          )}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(draft);
            }}
            className="flex items-center gap-2"
          >
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Ask Biju about your appliances or slabs..."
              className="min-h-[48px] flex-1 rounded-2xl border-2 border-[#DCE2DA] px-4 text-sm font-medium text-[#202824]"
            />
            <button
              type="submit"
              disabled={loading || !draft.trim()}
              className="btn-3d btn-3d-primary inline-flex min-h-[48px] min-w-[52px] items-center justify-center rounded-2xl disabled:opacity-50 cursor-pointer"
              aria-label="Send message"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </section>
    </div>
  );
}
