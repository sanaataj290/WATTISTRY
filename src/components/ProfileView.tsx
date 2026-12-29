import { useState } from 'react';
import {
  Download,
  Lock,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { formatInr, type HouseholdSummary } from '../lib/energyEngine.ts';
import { isSoundMuted, playTapChime, setSoundMuted } from '../lib/feedback.ts';
import { NEVER_DISCONNECT_CATEGORIES } from '../lib/safetyPolicy.ts';
import type { HouseholdStateDTO, OccupancyMode, TariffMode } from '../lib/types.ts';
import { PWAInstallButton } from './PWAInstall.tsx';

export function ProfileView({
  state,
  summary,
  onUpdateSettings,
  onToggleRule,
  onTestSafetyAction,
  onExportJson,
  onDownloadProjectZip,
  downloadingZip,
  onSignOut,
  onDeleteAccountData,
}: {
  state: HouseholdStateDTO;
  summary: HouseholdSummary;
  onUpdateSettings: (patch: Record<string, unknown>) => Promise<void>;
  onToggleRule: (applianceId: number, enabled: boolean, requireAway: boolean) => Promise<void>;
  onTestSafetyAction: (applianceId: number) => Promise<void>;
  onExportJson: () => void;
  onDownloadProjectZip: () => Promise<void>;
  downloadingZip: boolean;
  onSignOut: () => Promise<void>;
  onDeleteAccountData: () => Promise<void>;
}) {
  const [name, setName] = useState(state.household.name);
  const [city, setCity] = useState(state.household.city);
  const [dutyPct, setDutyPct] = useState(String(state.household.dutyPct));
  const [flatRate, setFlatRate] = useState(String(state.household.flatRateInr));
  const [monthlyTarget, setMonthlyTarget] = useState(String(state.household.monthlyTargetInr));
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [muted, setMuted] = useState(() => isSoundMuted());

  const toggleSound = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
    if (!next) playTapChime();
  };

  const handleSaveProfile = async () => {
    setSaving(true);
    try {
      await onUpdateSettings({
        name: name.trim() || 'My Home',
        city: city.trim() || 'Chennai',
        dutyPct: Number(dutyPct) || 5,
        flatRateInr: Number(flatRate) || 6.5,
        monthlyTargetInr: Number(monthlyTarget) || 2000,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202824]">Profile & Settings</h1>
          <p className="mt-1 text-sm text-[#68736D]">
            {state.user.email} · Free tier · Privacy & tariff configuration
          </p>
        </div>
        <div className="flex items-center gap-2">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#202824]/15 bg-white px-4 text-sm font-semibold text-[#202824] hover:bg-[#F7F8F5] cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign out</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Household & Tariff Configuration */}
        <section className="rounded-3xl bg-white p-6 shadow-xs lg:col-span-6 space-y-4">
          <h2 className="text-lg font-semibold text-[#202824]">Household & electricity tariff</h2>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-[#68736D]">
              Household name
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 text-sm text-[#202824]"
              />
            </label>
            <label className="text-xs font-medium text-[#68736D]">
              City
              <input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 text-sm text-[#202824]"
              />
            </label>
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-[#68736D]">Tariff structure</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {(
                [
                  { id: 'tnpdcl_lt1a', label: 'TNPDCL LT-IA' },
                  { id: 'custom_slabs', label: 'Custom slabs' },
                  { id: 'flat_rate', label: 'Flat rate' },
                ] as Array<{ id: TariffMode; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onUpdateSettings({ tariffMode: opt.id })}
                  className={`min-h-[44px] rounded-xl px-3 text-xs font-semibold cursor-pointer ${
                    state.household.tariffMode === opt.id
                      ? 'bg-[#145C45] text-white'
                      : 'bg-[#F7F8F5] text-[#202824] hover:bg-[#ECEEE8]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="text-xs font-medium text-[#68736D]">
              Duty (%)
              <input
                type="number"
                step="0.5"
                value={dutyPct}
                onChange={(e) => setDutyPct(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
              />
            </label>
            <label className="text-xs font-medium text-[#68736D]">
              Monthly target (₹)
              <input
                type="number"
                value={monthlyTarget}
                onChange={(e) => setMonthlyTarget(e.target.value)}
                className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
              />
            </label>
            {state.household.tariffMode === 'flat_rate' && (
              <label className="text-xs font-medium text-[#68736D]">
                Flat ₹/kWh
                <input
                  type="number"
                  step="0.1"
                  value={flatRate}
                  onChange={(e) => setFlatRate(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
                />
              </label>
            )}
          </div>

          <button
            type="button"
            disabled={saving}
            onClick={handleSaveProfile}
            className="min-h-[44px] rounded-xl bg-[#145C45] px-5 text-sm font-semibold text-white hover:bg-[#0F4A37] cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save tariff & profile'}
          </button>

          {/* Live Slab Breakdown Table */}
          <div className="border-t border-[#202824]/8 pt-4">
            <p className="text-xs font-semibold text-[#202824]">
              Current estimated monthly slab breakdown
            </p>
            <div className="mt-2 divide-y divide-[#202824]/8 text-xs">
              {summary.bill.rows.map((r) => (
                <div key={r.label} className="flex items-center justify-between py-2">
                  <span className="text-[#68736D]">{r.label}</span>
                  <span className="font-mono text-[#202824] tabular-nums">
                    {r.units} kWh × ₹{r.rate.toFixed(2)} = {formatInr(r.amount)}
                  </span>
                </div>
              ))}
              <div className="flex items-center justify-between py-2 font-medium">
                <span className="text-[#68736D]">Electricity duty ({state.household.dutyPct}%)</span>
                <span className="font-mono text-[#202824] tabular-nums">
                  {formatInr(summary.bill.dutyAmount)}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 text-sm font-semibold">
                <span>Estimated total</span>
                <span className="font-mono text-[#145C45] tabular-nums">
                  {formatInr(summary.bill.totalBill)} / mo
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Privacy, AI Companion Toggle & Processors */}
        <section className="rounded-3xl bg-white p-6 shadow-xs lg:col-span-6 space-y-5">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#145C45]" />
            <h2 className="text-lg font-semibold text-[#202824]">Privacy & AI controls</h2>
          </div>

          <label className="flex min-h-[48px] cursor-pointer items-center justify-between rounded-2xl border-2 border-[#E6EBE4] bg-[#FAFBF9] px-4 py-2 text-sm font-bold text-[#202824]">
            <span>Enable optional AI Companion (Biju)</span>
            <input
              type="checkbox"
              checked={state.user.aiEnabled}
              onChange={(e) => onUpdateSettings({ aiEnabled: e.target.checked })}
              className="h-5 w-5 accent-[#145C45]"
            />
          </label>

          <button
            type="button"
            onClick={toggleSound}
            className="btn-3d btn-3d-white flex min-h-[48px] w-full items-center justify-between rounded-2xl px-4 py-2 text-sm font-bold text-[#202824] cursor-pointer"
          >
            <span className="flex items-center gap-2">
              {muted ? <VolumeX className="w-4 h-4 text-[#68736D]" /> : <Volume2 className="w-4 h-4 text-[#145C45]" />}
              <span>Playful reward chimes</span>
            </span>
            <span className="text-xs font-semibold text-[#1B8A78]">
              {muted ? 'Muted' : 'On'}
            </span>
          </button>

          <div className="space-y-2 text-xs leading-relaxed text-[#68736D]">
            <p className="font-semibold text-[#202824]">Third-party processors disclosure</p>
            <p>• <strong>Google Firebase Auth:</strong> Manages secure Google Sign-In sessions.</p>
            <p>• <strong>Google Cloud SQL (PostgreSQL, asia-south1):</strong> Stores your household inventory, tariff preferences, and consent records privately.</p>
            <p>• <strong>Google Gemini API (<span className="font-mono">store: false</span>):</strong> Transiently analyzes still frames you choose to scan and answers optional Companion questions. Raw photos are never persisted or sent to web search.</p>
          </div>

          <div className="flex flex-wrap gap-3 border-t border-[#202824]/8 pt-4">
            <button
              type="button"
              onClick={onExportJson}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#202824]/15 bg-white px-4 text-xs font-semibold text-[#202824] hover:bg-[#F7F8F5] cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>Export my data (JSON)</span>
            </button>

            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={onDownloadProjectZip}
                disabled={downloadingZip}
                className="btn-3d btn-3d-primary inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 text-xs font-bold disabled:opacity-60 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{downloadingZip ? 'Building ZIP...' : 'Download project ZIP'}</span>
              </button>
            )}

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#C74444]/30 px-4 text-xs font-semibold text-[#C74444] hover:bg-[#FDF4F4] cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
                <span>Delete all household data</span>
              </button>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={onDeleteAccountData}
                  className="min-h-[44px] rounded-xl bg-[#C74444] px-4 text-xs font-semibold text-white cursor-pointer"
                >
                  Confirm permanent deletion
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="min-h-[44px] px-3 text-xs text-[#68736D] cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Phase 6: Deterministic Smart-Home Safety Policy Engine */}
      <section className="rounded-3xl bg-white p-6 shadow-xs space-y-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-5 h-5 text-[#145C45]" />
              <h2 className="text-lg font-semibold text-[#202824]">
                Smart-home safety engine (Phase 6 preview)
              </h2>
            </div>
            <p className="mt-1 text-xs text-[#68736D]">
              Simulation & deterministic policy validator for future Home Assistant / Matter integrations.
              No ordinary appliance can be switched without compatible smart hardware, and essential loads are permanently blocked.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onUpdateSettings({ emergencyStop: !state.household.emergencyStop })}
            className={`min-h-[44px] rounded-xl px-4 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              state.household.emergencyStop
                ? 'bg-[#C74444] text-white'
                : 'border border-[#C74444]/35 bg-[#FDF4F4] text-[#C74444]'
            }`}
          >
            {state.household.emergencyStop ? 'Emergency stop active — resume' : 'Trigger emergency stop'}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-[#68736D] mr-1">Household occupancy:</span>
          {(['home', 'away', 'cooking'] as OccupancyMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onUpdateSettings({ occupancyMode: mode })}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold capitalize cursor-pointer ${
                state.household.occupancyMode === mode
                  ? 'bg-[#145C45] text-white'
                  : 'bg-[#F7F8F5] text-[#202824] hover:bg-[#ECEEE8]'
              }`}
            >
              {mode === 'cooking' ? 'Cooking in kitchen' : mode}
            </button>
          ))}
        </div>

        {state.appliances.length > 0 && (
          <div className="divide-y divide-[#202824]/8">
            {state.appliances.slice(0, 6).map((a) => {
              const locked = a.isEssentialLocked || NEVER_DISCONNECT_CATEGORIES.has(a.category);
              const rule = state.automationRules.find((r) => r.applianceId === a.id);
              return (
                <div key={a.id} className="flex flex-col gap-3 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="text-sm font-semibold text-[#202824]">{a.name}</p>
                      {locked && <Lock className="w-3.5 h-3.5 text-[#68736D]" />}
                    </div>
                    <p className="text-xs text-[#68736D]">
                      {locked
                        ? 'Hard-blocked essential device'
                        : a.smartPlugSupported
                          ? 'Smart plug ready'
                          : 'No smart hardware linked'}
                      {rule?.enabled ? ' · Away rule approved' : ''}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {!locked && a.smartPlugSupported && (
                      <button
                        type="button"
                        onClick={() => onToggleRule(a.id, !rule?.enabled, true)}
                        className={`min-h-[40px] rounded-xl px-3 text-xs font-semibold cursor-pointer ${
                          rule?.enabled
                            ? 'bg-[#145C45] text-white'
                            : 'bg-[#EDF2EF] text-[#145C45]'
                        }`}
                      >
                        {rule?.enabled ? 'Rule approved' : 'Approve away rule'}
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onTestSafetyAction(a.id)}
                      className="min-h-[40px] rounded-xl border border-[#202824]/15 px-3 text-xs font-semibold text-[#202824] hover:bg-[#F7F8F5] cursor-pointer"
                    >
                      Test safety policy
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {state.executionLogs.length > 0 && (
          <div className="border-t border-[#202824]/8 pt-4">
            <p className="text-xs font-semibold text-[#202824]">Recent safety policy log</p>
            <div className="mt-2 space-y-2">
              {state.executionLogs.slice(0, 6).map((log) => (
                <div
                  key={log.id}
                  className="flex flex-col gap-0.5 rounded-xl bg-[#F7F8F5] px-3 py-2 text-xs sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <span
                      className={`font-semibold uppercase mr-2 ${
                        log.outcome === 'allowed' ? 'text-[#145C45]' : 'text-[#C74444]'
                      }`}
                    >
                      {log.outcome}
                    </span>
                    <span className="font-medium text-[#202824]">{log.applianceName}</span>
                    <span className="text-[#68736D]"> — {log.reason}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
