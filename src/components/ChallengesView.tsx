import { useState } from 'react';
import { Award, Check, Flame, Lock, ShieldCheck, Star, Target, Users, Zap } from 'lucide-react';
import {
  CHALLENGES_CATALOG,
  COMMUNITY_BENCHMARKS,
  type HouseholdSummary,
} from '../lib/energyEngine.ts';
import type { GamificationStats } from '../lib/feedback.ts';
import type { HouseholdStateDTO, RecommendationDTO } from '../lib/types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { BijuAvatar } from './BijuAvatar.tsx';
import { HoloCard } from './HoloCard.tsx';

// Horizontal zigzag offsets creating the signature winding Duolingo-like journey path
const NODE_OFFSETS = [0, 56, 72, 0, -56];
const NODE_ICONS = [ShieldCheck, Flame, Zap, Target, Star];

export function ChallengesView({
  state,
  summary,
  recommendations,
  stats,
  onToggleChallenge,
  onUpdateCommunity,
}: {
  state: HouseholdStateDTO;
  summary: HouseholdSummary;
  recommendations: RecommendationDTO[];
  stats: GamificationStats;
  onToggleChallenge: (challengeKey: string, completed: boolean, xpLabel: string) => Promise<void>;
  onUpdateCommunity: (patch: { communityOptIn?: boolean; pseudonym?: string }) => Promise<void>;
}) {
  const completedSet = new Set(state.completedChallenges);
  const firstOpenIdx = CHALLENGES_CATALOG.findIndex((c) => !completedSet.has(c.key));
  const [selectedKey, setSelectedKey] = useState<string>(
    CHALLENGES_CATALOG[Math.max(0, firstOpenIdx)]?.key ?? CHALLENGES_CATALOG[0].key,
  );

  const selectedChallenge =
    CHALLENGES_CATALOG.find((c) => c.key === selectedKey) ?? CHALLENGES_CATALOG[0];
  const selectedDone = completedSet.has(selectedChallenge.key);

  const appliedSet = new Set(state.appliedRecommendations);
  const savedKwh = recommendations
    .filter((r) => appliedSet.has(r.key))
    .reduce((sum, r) => sum + r.estMonthlyKwhSaved, 0);
  const userPctReduced =
    summary.totalMonthlyKwh > 0
      ? Number(Math.min(45, (savedKwh / summary.totalMonthlyKwh) * 100).toFixed(1))
      : 0;

  const board = [
    ...COMMUNITY_BENCHMARKS,
    ...(state.user.communityOptIn
      ? [
          {
            pseudonym: `${state.user.pseudonym} (You)`,
            pctReduced: userPctReduced,
            city: state.household.city,
          },
        ]
      : []),
  ].sort((a, b) => b.pctReduced - a.pctReduced);

  const allDone = completedSet.size === CHALLENGES_CATALOG.length;

  // Build glowing SVG Bezier path connecting the centers of the winding quest stones
  const stepY = 128;
  const centerX = 160;
  const points = CHALLENGES_CATALOG.map((_, idx) => ({
    x: centerX + NODE_OFFSETS[idx % NODE_OFFSETS.length],
    y: 44 + idx * stepY,
  }));
  const svgHeight = Math.max(200, points[points.length - 1].y + 56);
  const buildPath = (pts: Array<{ x: number; y: number }>) =>
    pts.reduce((d, p, i) => {
      if (i === 0) return `M ${p.x} ${p.y}`;
      const prev = pts[i - 1];
      const midY = (prev.y + p.y) / 2;
      return `${d} C ${prev.x} ${midY}, ${p.x} ${midY}, ${p.x} ${p.y}`;
    }, '');

  const fullPathD = buildPath(points);

  return (
    <div className="flow-stagger space-y-6">
      {/* Unit Header Banner */}
      <HoloCard
        className="card-3d-forest p-6 text-white"
        glareColor="rgba(231, 182, 92, 0.25)"
        maxTilt={2.5}
      >
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-bold text-[#E7B65C]">
              Level {stats.level} · {stats.levelTitle}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">Tamil Nadu Energy Path</h1>
            <p className="mt-1 text-sm text-white/80">
              Step through practical quests at your own pace. Zero anxiety streaks, zero guilt.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <div className="rounded-2xl bg-black/25 px-4 py-2.5 text-center backdrop-blur-sm">
              <p className="font-mono text-xl font-bold tabular-nums">
                <AnimatedNumber value={stats.xp} />
              </p>
              <p className="text-[11px] text-white/75">Watt-XP</p>
            </div>
            <div className="rounded-2xl bg-black/25 px-4 py-2.5 text-center backdrop-blur-sm">
              <p className="font-mono text-xl font-bold tabular-nums">
                {completedSet.size}/{CHALLENGES_CATALOG.length}
              </p>
              <p className="text-[11px] text-white/75">Quests</p>
            </div>
          </div>
        </div>
      </HoloCard>

      {/* Main Split: Winding Stepping-Stone Journey + Active Quest Card & League */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <section className="card-3d flex flex-col items-center px-6 py-8 lg:col-span-6">
          <div className="mb-4 flex items-center gap-3">
            <BijuAvatar mood={allDone ? 'celebrate' : 'happy'} size="sm" interactive />
            <p className="text-xs font-bold text-[#68736D]">
              Tap any stone to inspect & complete (+100 XP)
            </p>
          </div>

          <div className="relative flex w-full max-w-[320px] flex-col items-center gap-7 py-2">
            {/* Surreal flowing curved SVG energy ribbon behind stepping stones */}
            <svg
              width={320}
              height={svgHeight}
              viewBox={`0 0 320 ${svgHeight}`}
              className="pointer-events-none absolute left-1/2 top-0 -translate-x-1/2"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="questFlow" x1="0%" y1="0%" x2="0%" y2="100%">
                  <stop offset="0%" stopColor="#E7B65C" stopOpacity="0.9" />
                  <stop offset="50%" stopColor="#1B8A78" stopOpacity="0.7" />
                  <stop offset="100%" stopColor="#DCE3DB" stopOpacity="0.9" />
                </linearGradient>
              </defs>
              <path
                d={fullPathD}
                fill="none"
                stroke="#E4EAE2"
                strokeWidth="8"
                strokeLinecap="round"
              />
              <path
                d={fullPathD}
                fill="none"
                stroke="url(#questFlow)"
                strokeWidth="4"
                strokeLinecap="round"
                strokeDasharray="10 12"
              />
            </svg>

            {CHALLENGES_CATALOG.map((ch, idx) => {
              const done = completedSet.has(ch.key);
              const isSelected = ch.key === selectedKey;
              const isNext = idx === firstOpenIdx;
              const Icon = NODE_ICONS[idx % NODE_ICONS.length];
              const offset = NODE_OFFSETS[idx % NODE_OFFSETS.length];

              return (
                <div
                  key={ch.key}
                  className="relative z-10 flex flex-col items-center"
                  style={{ transform: `translateX(${offset}px)` }}
                >
                  {isNext && !done && (
                    <div className="animate-biju-bob mb-2 rounded-xl border-2 border-[#DCE2DA] bg-white px-2.5 py-0.5 text-[11px] font-bold text-[#145C45] shadow-sm">
                      START
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedKey(ch.key)}
                    aria-label={ch.title}
                    className={`node-3d flex h-20 w-20 items-center justify-center rounded-full cursor-pointer ${
                      done
                        ? 'border-2 border-[#C49133] border-b-[7px] bg-gradient-to-b from-[#F4CD7E] to-[#E7B65C] text-[#202824] shadow-[0_10px_24px_-6px_rgba(231,182,92,0.75)]'
                        : isSelected || isNext
                          ? 'border-2 border-[#0D3F2F] border-b-[7px] bg-gradient-to-b from-[#1A7357] to-[#145C45] text-white node-glow-next'
                          : 'border-2 border-[#CFD6CE] border-b-[7px] bg-[#E7ECE5] text-[#68736D]'
                    } ${isSelected ? 'ring-4 ring-[#1B8A78]/35' : ''}`}
                  >
                    {done ? (
                      <Check className="h-8 w-8" strokeWidth={3} />
                    ) : (
                      <Icon className="h-8 w-8" strokeWidth={2.2} />
                    )}
                  </button>
                  <span className="mt-2 max-w-[140px] text-center text-xs font-bold text-[#202824]">
                    {ch.badgeLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Selected Quest Card + Optional Cohort Board */}
        <div className="space-y-5 lg:col-span-6">
          <HoloCard
            key={selectedChallenge.key}
            className="card-3d animate-pop-in p-6"
            glareColor="rgba(231, 182, 92, 0.2)"
            maxTilt={3.5}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-bold capitalize text-[#1B8A78]">
                  {selectedChallenge.period} quest · {selectedChallenge.badgeLabel}
                </p>
                <h2 className="mt-1 text-xl font-bold text-[#202824]">
                  {selectedChallenge.title}
                </h2>
              </div>
              <Award
                className={`h-7 w-7 shrink-0 ${
                  selectedDone ? 'text-[#E7B65C]' : 'text-[#CED5CD]'
                }`}
              />
            </div>

            <p className="mt-3 text-sm leading-relaxed text-[#68736D]">
              {selectedChallenge.description}
            </p>

            {selectedChallenge.estKwhImpact > 0 && (
              <p className="mt-3 font-mono text-xs font-bold text-[#145C45] tabular-nums">
                Est. impact: ~{selectedChallenge.estKwhImpact} kWh saved
              </p>
            )}

            <button
              type="button"
              onClick={() =>
                onToggleChallenge(
                  selectedChallenge.key,
                  !selectedDone,
                  !selectedDone ? `+100 XP · ${selectedChallenge.badgeLabel}` : 'Quest reopened',
                )
              }
              className={`btn-3d mt-5 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl text-sm font-bold cursor-pointer ${
                selectedDone ? 'btn-3d-amber' : 'btn-3d-primary'
              }`}
            >
              {selectedDone ? (
                <>
                  <Check className="w-5 h-5" />
                  <span>Badge earned — tap to undo</span>
                </>
              ) : (
                <span>Complete quest · +100 XP</span>
              )}
            </button>
          </HoloCard>

          {/* Optional Friendly Cohort League (% reduction only) */}
          <section className="card-3d p-6">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Users className="w-5 h-5 text-[#145C45]" />
                <h2 className="text-base font-bold text-[#202824]">Friendly league (optional)</h2>
              </div>
              <Lock className="w-4 h-4 text-[#68736D]" aria-label="Pseudonym protected" />
            </div>
            <p className="mt-1 text-xs text-[#68736D]">
              Ranks normalized percentage saved using pseudonyms only—raw electricity bills are never shown.
            </p>

            <label className="mt-4 flex min-h-[46px] cursor-pointer items-center justify-between rounded-2xl border-2 border-[#E6EBE4] bg-[#FAFBF9] px-4 py-2 text-xs font-bold text-[#202824]">
              <span>Join with pseudonym</span>
              <input
                type="checkbox"
                checked={state.user.communityOptIn}
                onChange={(e) => onUpdateCommunity({ communityOptIn: e.target.checked })}
                className="h-5 w-5 accent-[#145C45]"
              />
            </label>

            {state.user.communityOptIn && (
              <input
                value={state.user.pseudonym}
                onChange={(e) => onUpdateCommunity({ pseudonym: e.target.value })}
                maxLength={24}
                placeholder="Choose pseudonym"
                className="mt-3 min-h-[44px] w-full rounded-xl border-2 border-[#DCE2DA] px-3 text-sm font-semibold text-[#202824]"
              />
            )}

            <div className="mt-4 space-y-2">
              {board.map((row, idx) => {
                const isMe = row.pseudonym.endsWith('(You)');
                return (
                  <div
                    key={row.pseudonym}
                    className={`flex items-center justify-between rounded-xl px-3 py-2.5 text-sm ${
                      isMe ? 'bg-[#EDF5F1] font-bold text-[#145C45]' : 'bg-[#FAFBF9] text-[#202824]'
                    }`}
                  >
                    <div className="min-w-0 truncate">
                      <span className="mr-2 font-mono text-xs text-[#68736D] tabular-nums">
                        {idx + 1}
                      </span>
                      <span>{row.pseudonym}</span>
                      <span className="ml-1.5 text-xs font-normal text-[#68736D]">
                        · {row.city}
                      </span>
                    </div>
                    <span className="font-mono text-sm font-bold text-[#145C45] tabular-nums shrink-0">
                      −{row.pctReduced}%
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
