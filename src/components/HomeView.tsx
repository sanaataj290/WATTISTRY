import { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  Flame,
  Plus,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import {
  computeMonthlyBill,
  formatInr,
  type HouseholdSummary,
} from '../lib/energyEngine.ts';
import type { GamificationStats } from '../lib/feedback.ts';
import type { HouseholdStateDTO, RecommendationDTO } from '../lib/types.ts';
import { AnimatedNumber } from './AnimatedNumber.tsx';
import { ApplianceThumb } from './ApplianceIcon.tsx';
import { BijuAvatar, type BijuMood } from './BijuAvatar.tsx';
import { HoloCard } from './HoloCard.tsx';

export function HomeView({
  state,
  summary,
  recommendations,
  stats,
  onToggleRec,
  onUpdateTarget,
  onLoadSample,
  onNavigate,
  onOpenScan,
  onSelectAppliance,
  busy,
}: {
  state: HouseholdStateDTO;
  summary: HouseholdSummary;
  recommendations: RecommendationDTO[];
  stats: GamificationStats;
  onToggleRec: (recKey: string, applied: boolean, xpLabel: string) => Promise<void>;
  onUpdateTarget: (newTarget: number) => Promise<void>;
  onLoadSample: () => Promise<void>;
  onNavigate: (tab: 'home' | 'my-home' | 'companion' | 'challenges' | 'profile') => void;
  onOpenScan: () => void;
  onSelectAppliance: (id: number) => void;
  busy: boolean;
}) {
  const [editingTarget, setEditingTarget] = useState(false);
  const [targetDraft, setTargetDraft] = useState(String(state.household.monthlyTargetInr));

  const appliedSet = new Set(state.appliedRecommendations);
  const appliedKwhSaved = recommendations
    .filter((r) => appliedSet.has(r.key))
    .reduce((sum, r) => sum + r.estMonthlyKwhSaved, 0);
  const projectedAfterActionsKwh = Math.max(0, summary.totalMonthlyKwh - appliedKwhSaved);
  const projectedAfterActionsBill = computeMonthlyBill(
    projectedAfterActionsKwh,
    state.household,
  ).totalBill;
  const totalInrSaved = Math.max(0, Math.round(summary.bill.totalBill - projectedAfterActionsBill));

  const target = Math.max(100, state.household.monthlyTargetInr);
  const gapToTarget = Math.round(projectedAfterActionsBill - target);
  const progressPct =
    projectedAfterActionsBill <= target
      ? 100
      : Math.max(10, Math.min(98, Math.round((target / projectedAfterActionsBill) * 100)));

  const biMonthlyProjected = projectedAfterActionsKwh * 2;
  const cliffBarPct = Math.min(100, Math.max(5, Math.round((biMonthlyProjected / 650) * 100)));

  const mood: BijuMood =
    gapToTarget <= 0 && state.appliances.length > 0
      ? 'celebrate'
      : summary.subsidyCliffAlert?.status === 'exceeded'
        ? 'curious'
        : 'happy';

  const bijuLine =
    state.appliances.length === 0
      ? 'Add one room or load the sample Chennai home to wake up your energy meter!'
      : gapToTarget <= 0
        ? `Woohoo! You’re projected ${formatInr(Math.abs(gapToTarget))} under your target. Keep that calm momentum!`
        : summary.subsidyCliffAlert?.status === 'exceeded'
          ? `Ooh, we’re just past 500 bi-monthly units! Tap an action below to pull back into the free 200-unit zone.`
          : `Claim quick actions below to earn +45 XP each and shrink your ${state.household.city} bill toward ${formatInr(target)}.`;

  const handleSaveTarget = async () => {
    const val = Number(targetDraft);
    if (!Number.isFinite(val) || val < 100) return;
    await onUpdateTarget(Math.round(val));
    setEditingTarget(false);
  };

  if (state.appliances.length === 0) {
    return (
      <div className="mx-auto max-w-2xl space-y-5 pt-4">
        <HoloCard className="card-3d flex flex-col items-center p-8 text-center" maxTilt={3.5}>
          <div className="flex flex-col items-center">
            <BijuAvatar mood="happy" size="xl" interactive />
            <h1 className="mt-5 text-balance text-2xl font-bold tracking-tight text-[#202824] sm:text-3xl">
              Let’s build your home energy map!
            </h1>
            <p className="mt-2 max-w-md text-sm leading-relaxed text-[#68736D]">
              {bijuLine}
            </p>
            <div className="mt-6 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <button
                type="button"
                onClick={onLoadSample}
                disabled={busy}
                className="btn-3d btn-3d-primary min-h-[50px] rounded-2xl px-6 text-sm font-bold disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Loading sample...' : 'Load sample Chennai home'}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('my-home')}
                className="btn-3d btn-3d-white inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-6 text-sm font-bold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add manually</span>
              </button>
              <button
                type="button"
                onClick={onOpenScan}
                className="btn-3d btn-3d-amber inline-flex min-h-[50px] items-center justify-center gap-2 rounded-2xl px-6 text-sm font-bold cursor-pointer"
              >
                <Camera className="w-4 h-4" />
                <span>Scan label</span>
              </button>
            </div>
          </div>
        </HoloCard>
      </div>
    );
  }

  return (
    <div className="flow-stagger space-y-5">
      {/* Playful XP / Level / Gentle Rhythm Strip */}
      <div className="grid grid-cols-3 gap-3">
        <button
          type="button"
          onClick={() => onNavigate('challenges')}
          className="btn-3d btn-3d-white flex min-h-[60px] items-center justify-center gap-2 rounded-2xl px-3 cursor-pointer"
        >
          <Zap className="h-5 w-5 text-[#E7B65C] shrink-0" fill="#E7B65C" />
          <div className="text-left">
            <p className="font-mono text-base font-bold leading-none text-[#202824] tabular-nums">
              <AnimatedNumber value={stats.xp} />
            </p>
            <p className="text-[11px] font-medium text-[#68736D]">Watt-XP</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('challenges')}
          className="btn-3d btn-3d-white flex min-h-[60px] items-center justify-center gap-2 rounded-2xl px-3 cursor-pointer"
        >
          <Flame className="h-5 w-5 text-[#1B8A78] shrink-0" />
          <div className="text-left">
            <p className="font-mono text-base font-bold leading-none text-[#202824] tabular-nums">
              Day {stats.rhythmDays}
            </p>
            <p className="text-[11px] font-medium text-[#68736D]">Rhythm</p>
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('challenges')}
          className="btn-3d btn-3d-white flex min-h-[60px] items-center justify-center gap-2 rounded-2xl px-3 cursor-pointer"
        >
          <Target className="h-5 w-5 text-[#145C45] shrink-0" />
          <div className="text-left">
            <p className="font-mono text-base font-bold leading-none text-[#202824] tabular-nums">
              Lv. {stats.level}
            </p>
            <p className="truncate text-[11px] font-medium text-[#68736D] max-w-[82px]">
              {stats.levelTitle}
            </p>
          </div>
        </button>
      </div>

      {/* Realistic Biju Coach Bubble */}
      <HoloCard className="card-3d p-4 sm:p-5" glareColor="rgba(27, 138, 120, 0.16)" maxTilt={2.5}>
        <div className="flex items-center gap-4">
          <BijuAvatar mood={mood} size="md" interactive />
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold text-[#1B8A78]">Biju’s daily check-in</p>
            <p className="mt-1 text-sm font-medium leading-relaxed text-[#202824]">{bijuLine}</p>
            {state.user.aiEnabled && (
              <button
                type="button"
                onClick={() => onNavigate('companion')}
                className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-[#145C45] hover:underline cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Chat with Biju</span>
              </button>
            )}
          </div>
        </div>
      </HoloCard>

      {/* Hero Bill Meter + Target Progress */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <HoloCard
          className="card-3d-forest p-6 text-white lg:col-span-7"
          glareColor="rgba(231, 182, 92, 0.25)"
          maxTilt={3.5}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-white/80">
            <span>{state.household.name} · {summary.bill.tierLabel}</span>
            <span>Estimated consumption</span>
          </div>

          <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-5xl">
              <AnimatedNumber value={projectedAfterActionsBill} format={formatInr} />
            </h1>
            <span className="text-sm text-white/80">/ mo est.</span>
            {totalInrSaved > 0 && (
              <span className="font-mono text-sm font-bold text-[#E7B65C] tabular-nums">
                −<AnimatedNumber value={totalInrSaved} format={formatInr} /> claimed
              </span>
            )}
          </div>

          {/* Liquid Shimmer TNPDCL 500-Unit Bi-Monthly Cliff Meter */}
          {state.household.tariffMode === 'tnpdcl_lt1a' && (
            <div className="mt-5">
              <div className="flex items-center justify-between text-xs text-white/85">
                <span>2-month TNPDCL meter</span>
                <span className="font-mono font-bold tabular-nums">
                  <AnimatedNumber value={biMonthlyProjected} /> / 500 free-tier cap
                </span>
              </div>
              <div className="relative mt-2 h-4 w-full overflow-hidden rounded-full bg-black/30">
                <div
                  className={`progress-shimmer h-full rounded-full transition-all duration-500 ${
                    biMonthlyProjected <= 500 ? 'bg-gradient-to-r from-[#D5A345] to-[#F2CB7B]' : 'bg-gradient-to-r from-[#B83939] to-[#E25A5A]'
                  }`}
                  style={{ width: `${cliffBarPct}%` }}
                />
                <div
                  className="absolute bottom-0 top-0 w-0.5 bg-white shadow-[0_0_8px_#ffffff]"
                  style={{ left: `${Math.round((500 / 650) * 100)}%` }}
                  aria-hidden="true"
                />
              </div>
            </div>
          )}

          <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-4">
            <div>
              <p className="text-xs text-white/75">Monthly kWh</p>
              <p className="font-mono text-lg font-bold tabular-nums">
                <AnimatedNumber value={projectedAfterActionsKwh} />
              </p>
            </div>
            <div>
              <p className="text-xs text-white/75">Daily avg</p>
              <p className="font-mono text-lg font-bold tabular-nums">
                <AnimatedNumber
                  value={projectedAfterActionsKwh / 30}
                  format={(n) => n.toFixed(1)}
                />
              </p>
            </div>
            <div>
              <p className="text-xs text-white/75">2-mo bill</p>
              <p className="font-mono text-lg font-bold tabular-nums">
                <AnimatedNumber
                  value={computeMonthlyBill(projectedAfterActionsKwh, state.household).totalBill * 2}
                  format={formatInr}
                />
              </p>
            </div>
          </div>
        </HoloCard>

        {/* Target Card */}
        <HoloCard
          className="card-3d flex flex-col justify-between p-6 lg:col-span-5"
          glareColor="rgba(27, 138, 120, 0.16)"
          maxTilt={3.5}
        >
          <div className="flex h-full flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <span className="text-sm font-bold text-[#202824]">Monthly target</span>
                {!editingTarget && (
                  <button
                    type="button"
                    onClick={() => {
                      setTargetDraft(String(state.household.monthlyTargetInr));
                      setEditingTarget(true);
                    }}
                    className="min-h-[36px] text-xs font-bold text-[#145C45] hover:underline cursor-pointer"
                  >
                    Edit
                  </button>
                )}
              </div>

              {editingTarget ? (
                <div className="mt-3 flex items-center gap-2">
                  <input
                    type="number"
                    min={100}
                    max={100000}
                    value={targetDraft}
                    onChange={(e) => setTargetDraft(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border-2 border-[#DCE2DA] px-3 font-mono text-sm font-semibold tabular-nums"
                  />
                  <button
                    type="button"
                    onClick={handleSaveTarget}
                    className="btn-3d btn-3d-primary min-h-[44px] rounded-xl px-4 text-xs font-bold cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <>
                  <div className="mt-2 flex items-baseline justify-between">
                    <p className="font-mono text-3xl font-bold text-[#202824] tabular-nums">
                      {formatInr(target)}
                    </p>
                    <p
                      className={`text-xs font-bold tabular-nums ${
                        gapToTarget <= 0 ? 'text-[#145C45]' : 'text-[#9A6E1C]'
                      }`}
                    >
                      {gapToTarget <= 0 ? 'Target crushed' : `${formatInr(gapToTarget)} to go`}
                    </p>
                  </div>
                  <div className="mt-3 h-4 w-full overflow-hidden rounded-full bg-[#E9EDE7]">
                    <div
                      className={`progress-shimmer h-full rounded-full transition-all duration-500 ${
                        gapToTarget <= 0
                          ? 'bg-gradient-to-r from-[#145C45] to-[#1B8A78]'
                          : 'bg-gradient-to-r from-[#D5A345] to-[#F0C673]'
                      }`}
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                </>
              )}
            </div>

            <div className="mt-5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => onNavigate('challenges')}
                className="btn-3d btn-3d-amber min-h-[48px] rounded-2xl px-3 text-xs font-bold cursor-pointer"
              >
                Open quest path
              </button>
              <button
                type="button"
                onClick={onOpenScan}
                className="btn-3d btn-3d-white inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-2xl px-3 text-xs font-bold cursor-pointer"
              >
                <Camera className="w-4 h-4 text-[#145C45]" />
                <span>Scan label</span>
              </button>
            </div>
          </div>
        </HoloCard>
      </section>

      {summary.subsidyCliffAlert && (
        <div
          className={`flex items-start gap-3 rounded-2xl border-2 p-4 text-sm backdrop-blur-md ${
            summary.subsidyCliffAlert.status === 'exceeded'
              ? 'border-[#E8BBBB] bg-[#FDF4F4]/95 text-[#8E2B2B]'
              : 'border-[#EED192] bg-[#FCF7EC]/95 text-[#7D5713]'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-bold">
              {summary.subsidyCliffAlert.status === 'exceeded'
                ? 'Past 500-unit bi-monthly subsidy threshold'
                : 'Close to 500-unit bi-monthly subsidy threshold'}
            </p>
            <p className="mt-0.5 text-xs">{summary.subsidyCliffAlert.message}</p>
          </div>
        </div>
      )}

      {/* Actionable Daily Energy Wins + Top Consumers */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <section className="card-3d p-5 lg:col-span-7 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#202824]">Claimable savings</h2>
              <p className="text-xs text-[#68736D]">Tap to apply an action and earn +45 Watt-XP</p>
            </div>
            <span className="font-mono text-xs font-bold text-[#1B8A78] tabular-nums">
              {appliedSet.size}/{recommendations.length} done
            </span>
          </div>

          <div className="mt-4 space-y-3">
            {recommendations.map((rec) => {
              const applied = appliedSet.has(rec.key);
              return (
                <div
                  key={rec.key}
                  className={`flex flex-col gap-3 rounded-2xl border-2 p-4 transition-all duration-200 sm:flex-row sm:items-center sm:justify-between ${
                    applied
                      ? 'border-[#145C45]/30 bg-[#EDF6F2] shadow-[0_6px_18px_-10px_rgba(20,92,69,0.3)]'
                      : 'border-[#E6EBE4] bg-[#FAFBF9]/95 hover:border-[#1B8A78]/35 hover:shadow-sm'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-medium text-[#68736D]">
                      {rec.applianceName} ·{' '}
                      <span className="font-mono font-bold text-[#145C45] tabular-nums">
                        −{formatInr(rec.estMonthlyInrSaved)}/mo
                      </span>{' '}
                      · <span className="capitalize">{rec.confidence} confidence</span>
                    </p>
                    <h3 className="mt-0.5 text-sm font-bold text-[#202824]">{rec.title}</h3>
                    <p className="mt-0.5 text-xs text-[#68736D]">{rec.instructions}</p>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      onToggleRec(
                        rec.key,
                        !applied,
                        !applied ? `+45 XP · −${formatInr(rec.estMonthlyInrSaved)}/mo` : 'Action removed',
                      )
                    }
                    className={`btn-3d inline-flex min-h-[46px] min-w-[128px] items-center justify-center gap-1.5 rounded-2xl px-4 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                      applied ? 'btn-3d-primary' : 'btn-3d-teal'
                    }`}
                  >
                    {applied ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>Claimed</span>
                      </>
                    ) : (
                      <span>Claim +45 XP</span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        <section className="card-3d p-5 lg:col-span-5 sm:p-6">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-bold text-[#202824]">Biggest power users</h2>
            <button
              type="button"
              onClick={() => onNavigate('my-home')}
              className="inline-flex min-h-[36px] items-center gap-1 text-xs font-bold text-[#145C45] hover:underline cursor-pointer"
            >
              <span>All rooms</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="mt-4 space-y-3">
            {summary.applianceEstimates.slice(0, 5).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectAppliance(item.id)}
                className="flex w-full items-center gap-3 rounded-2xl border-2 border-[#EDF0EB] bg-[#FAFBF9]/95 p-3 text-left transition-all duration-200 hover:-translate-y-0.5 hover:border-[#145C45]/35 hover:shadow-sm cursor-pointer"
              >
                <ApplianceThumb category={item.category} name={item.name} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-bold text-[#202824]">{item.name}</p>
                    <p className="font-mono text-sm font-bold text-[#202824] tabular-nums shrink-0">
                      {formatInr(item.estimatedMonthlyInr)}
                    </p>
                  </div>
                  <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-[#E5EAE3]">
                    <div
                      className="progress-shimmer h-full rounded-full bg-gradient-to-r from-[#145C45] to-[#1B8A78]"
                      style={{ width: `${Math.max(6, Math.min(100, item.sharePct))}%` }}
                    />
                  </div>
                  <p className="mt-1 text-[11px] text-[#68736D]">
                    {item.roomName} · {item.sharePct}% share · {item.monthlyKwh} kWh
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
