import { useState } from 'react';
import {
  Camera,
  ChevronRight,
  ExternalLink,
  Lock,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  calculateUpgradeRoi,
  formatInr,
  type HouseholdSummary,
} from '../lib/energyEngine.ts';
import { NEVER_DISCONNECT_CATEGORIES } from '../lib/safetyPolicy.ts';
import {
  APPLIANCE_CATEGORIES,
  ROOM_TYPES,
  type ApplianceDTO,
  type HouseholdStateDTO,
} from '../lib/types.ts';
import { ApplianceThumb } from './ApplianceIcon.tsx';

export function MyHomeView({
  state,
  summary,
  selectedApplianceId,
  onSelectAppliance,
  onAddRoom,
  onAddAppliance,
  onUpdateAppliance,
  onDeleteAppliance,
  onOpenScan,
}: {
  state: HouseholdStateDTO;
  summary: HouseholdSummary;
  selectedApplianceId: number | null;
  onSelectAppliance: (id: number | null) => void;
  onAddRoom: (name: string, roomType: string) => Promise<void>;
  onAddAppliance: (payload: Record<string, unknown>) => Promise<void>;
  onUpdateAppliance: (id: number, patch: Record<string, unknown>) => Promise<void>;
  onDeleteAppliance: (id: number) => Promise<void>;
  onOpenScan: () => void;
}) {
  const [activeRoomId, setActiveRoomId] = useState<number | 'all'>('all');
  const [showAddRoom, setShowAddRoom] = useState(false);
  const [roomName, setRoomName] = useState('');
  const [roomType, setRoomType] = useState('bedroom');

  const [showAddAppliance, setShowAddAppliance] = useState(false);
  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState('ac');
  const [newRoomId, setNewRoomId] = useState<number>(state.rooms[0]?.id ?? 0);
  const [newBrand, setNewBrand] = useState('');
  const [newModel, setNewModel] = useState('');
  const [newBee, setNewBee] = useState('');
  const [newWatts, setNewWatts] = useState('1500');
  const [newHours, setNewHours] = useState('6');
  const [newDays, setNewDays] = useState('30');
  const [saving, setSaving] = useState(false);

  // Selected appliance detail drawer state
  const selected = summary.applianceEstimates.find((a) => a.id === selectedApplianceId) ?? null;
  const [roiNewWatts, setRoiNewWatts] = useState('950');
  const [roiCost, setRoiCost] = useState('38000');

  const filtered =
    activeRoomId === 'all'
      ? summary.applianceEstimates
      : summary.applianceEstimates.filter((a) => a.roomId === activeRoomId);

  const handleCategoryChange = (val: string) => {
    setNewCategory(val);
    const meta = APPLIANCE_CATEGORIES.find((c) => c.value === val);
    if (meta) {
      setNewWatts(String(meta.defaultWatts));
      setNewHours(String(meta.defaultHours));
      if (!newName.trim()) setNewName(meta.label);
    }
  };

  const handleCreateRoom = async () => {
    if (!roomName.trim()) return;
    setSaving(true);
    try {
      await onAddRoom(roomName.trim(), roomType);
      setRoomName('');
      setShowAddRoom(false);
    } finally {
      setSaving(false);
    }
  };

  const handleCreateAppliance = async () => {
    const rid = newRoomId || state.rooms[0]?.id;
    if (!rid || !newName.trim() || Number(newWatts) <= 0) return;
    setSaving(true);
    try {
      const meta = APPLIANCE_CATEGORIES.find((c) => c.value === newCategory);
      await onAddAppliance({
        roomId: rid,
        name: newName.trim(),
        category: newCategory,
        brand: newBrand.trim() || null,
        modelNumber: newModel.trim() || null,
        beeStars: newBee ? Number(newBee) : null,
        ratedWatts: Number(newWatts),
        loadFactor: meta?.defaultLoadFactor ?? 0.85,
        dailyHours: Number(newHours) || 1,
        daysPerMonth: Number(newDays) || 30,
        verificationStatus: newModel.trim() ? 'user_provided' : 'estimated',
        confidenceLevel: newModel.trim() ? 'medium' : 'low',
        isEssentialLocked: Boolean(meta?.essential),
        smartPlugSupported: false,
      });
      setNewName('');
      setNewBrand('');
      setNewModel('');
      setNewBee('');
      setShowAddAppliance(false);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#202824]">My Home</h1>
          <p className="mt-1 text-sm text-[#68736D]">
            {state.rooms.length} rooms · {state.appliances.length} appliances ·{' '}
            <span className="font-mono tabular-nums">{summary.totalMonthlyKwh} kWh/mo</span> estimated
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={onOpenScan}
            className="btn-3d btn-3d-amber inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 text-sm font-bold whitespace-nowrap cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>Scan label</span>
          </button>
          <button
            type="button"
            onClick={() => setShowAddRoom(true)}
            className="btn-3d btn-3d-white inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 text-sm font-bold whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add room</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setNewRoomId(state.rooms[0]?.id ?? 0);
              setShowAddAppliance(true);
            }}
            disabled={state.rooms.length === 0}
            className="btn-3d btn-3d-primary inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 text-sm font-bold disabled:opacity-50 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add appliance</span>
          </button>
        </div>
      </div>

      {/* Room Filter Tabs */}
      {state.rooms.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1.5">
          <button
            type="button"
            onClick={() => setActiveRoomId('all')}
            className={`btn-3d min-h-[42px] rounded-2xl px-4 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
              activeRoomId === 'all' ? 'btn-3d-primary' : 'btn-3d-white text-[#68736D]'
            }`}
          >
            All rooms
          </button>
          {summary.roomTotals.map((rt) => (
            <button
              key={rt.roomId}
              type="button"
              onClick={() => setActiveRoomId(rt.roomId)}
              className={`btn-3d min-h-[42px] rounded-2xl px-4 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer ${
                activeRoomId === rt.roomId ? 'btn-3d-primary' : 'btn-3d-white text-[#68736D]'
              }`}
            >
              {rt.roomName} · {rt.monthlyKwh} kWh
            </button>
          ))}
        </div>
      )}

      {/* Appliance List */}
      <section className="card-3d p-4 sm:p-6">
        {filtered.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-[#202824]">No appliances in this view yet.</p>
            <p className="mt-1 text-xs text-[#68736D]">
              Add a room first if needed, then add appliances manually or scan a BEE label.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[#202824]/8">
            {filtered.map((item) => {
              const isLocked = item.isEssentialLocked || NEVER_DISCONNECT_CATEGORIES.has(item.category);
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectAppliance(item.id);
                    setRoiNewWatts(String(Math.max(10, Math.round(item.ratedWatts * 0.62))));
                    setRoiCost(item.category === 'ac' ? '38000' : item.category === 'fan' ? '3200' : '18000');
                  }}
                  className="flex min-h-[76px] w-full items-center gap-3.5 py-3 text-left transition-colors hover:bg-[#F7F8F5]/70 rounded-xl px-2 -mx-2 cursor-pointer"
                >
                  <ApplianceThumb category={item.category} name={item.name} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-semibold text-[#202824]">{item.name}</p>
                      {isLocked && (
                        <Lock className="h-3.5 w-3.5 shrink-0 text-[#68736D]" aria-label="Essential appliance locked" />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#68736D]">
                      {[
                        item.brand,
                        item.modelNumber,
                        item.beeStars ? `${item.beeStars}-Star` : null,
                        item.verificationStatus === 'verified'
                          ? 'Verified'
                          : item.verificationStatus === 'user_provided'
                            ? 'User provided'
                            : 'Estimated',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-[#68736D] tabular-nums">
                      {item.roomName} · {item.ratedWatts} W · {item.dailyHours} hrs/day
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-semibold text-[#202824] tabular-nums">
                      {formatInr(item.estimatedMonthlyInr)}/mo
                    </p>
                    <p className="font-mono text-xs text-[#1B8A78] tabular-nums">
                      {item.monthlyKwh} kWh
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#68736D] shrink-0 hidden sm:block" />
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Add Room Sheet */}
      {showAddRoom && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="w-full max-w-md rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#202824]">Add room</h2>
              <button
                type="button"
                onClick={() => setShowAddRoom(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[#68736D] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <label className="block text-xs font-medium text-[#68736D]">
                Room name
                <input
                  value={roomName}
                  onChange={(e) => setRoomName(e.target.value)}
                  placeholder="e.g., Kids Bedroom"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 text-sm text-[#202824]"
                />
              </label>
              <label className="block text-xs font-medium text-[#68736D]">
                Space type
                <select
                  value={roomType}
                  onChange={(e) => setRoomType(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 bg-white px-3 text-sm text-[#202824]"
                >
                  {ROOM_TYPES.map((rt) => (
                    <option key={rt.value} value={rt.value}>
                      {rt.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                disabled={saving || !roomName.trim()}
                onClick={handleCreateRoom}
                className="mt-2 min-h-[48px] w-full rounded-xl bg-[#145C45] text-sm font-semibold text-white hover:bg-[#0F4A37] disabled:opacity-50 cursor-pointer"
              >
                {saving ? 'Adding...' : 'Save room'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Add Appliance Sheet */}
      {showAddAppliance && (
        <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 backdrop-blur-xs sm:items-center sm:p-4">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-semibold text-[#202824]">Add appliance manually</h2>
              <button
                type="button"
                onClick={() => setShowAddAppliance(false)}
                className="flex h-11 w-11 items-center justify-center rounded-xl text-[#68736D] cursor-pointer"
                aria-label="Close"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="text-xs font-medium text-[#68736D]">
                Category
                <select
                  value={newCategory}
                  onChange={(e) => handleCategoryChange(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 bg-white px-3 text-sm text-[#202824]"
                >
                  {APPLIANCE_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Room
                <select
                  value={newRoomId}
                  onChange={(e) => setNewRoomId(Number(e.target.value))}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 bg-white px-3 text-sm text-[#202824]"
                >
                  {state.rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-medium text-[#68736D] sm:col-span-2">
                Display name
                <input
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g., Master Bedroom Split AC"
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 text-sm text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Brand (optional)
                <input
                  value={newBrand}
                  onChange={(e) => setNewBrand(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 text-sm text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Model number (optional)
                <input
                  value={newModel}
                  onChange={(e) => setNewModel(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Rated power (W)
                <input
                  type="number"
                  value={newWatts}
                  onChange={(e) => setNewWatts(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Hours used daily
                <input
                  type="number"
                  step="0.25"
                  min={0}
                  max={24}
                  value={newHours}
                  onChange={(e) => setNewHours(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                Days per month
                <input
                  type="number"
                  min={1}
                  max={31}
                  value={newDays}
                  onChange={(e) => setNewDays(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
                />
              </label>
              <label className="text-xs font-medium text-[#68736D]">
                BEE star rating
                <select
                  value={newBee}
                  onChange={(e) => setNewBee(e.target.value)}
                  className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 bg-white px-3 text-sm text-[#202824]"
                >
                  <option value="">Not sure</option>
                  {[1, 2, 3, 4, 5].map((s) => (
                    <option key={s} value={s}>
                      {s} Star
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <button
              type="button"
              disabled={saving || !newName.trim() || Number(newWatts) <= 0}
              onClick={handleCreateAppliance}
              className="mt-5 min-h-[48px] w-full rounded-xl bg-[#145C45] text-sm font-semibold text-white hover:bg-[#0F4A37] disabled:opacity-50 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Add to inventory'}
            </button>
          </div>
        </div>
      )}

      {/* Appliance Detail Drawer */}
      {selected && (
        <ApplianceDetailDrawer
          item={selected}
          effectiveRatePerKwh={summary.effectiveRatePerKwh}
          roiNewWatts={roiNewWatts}
          roiCost={roiCost}
          setRoiNewWatts={setRoiNewWatts}
          setRoiCost={setRoiCost}
          onClose={() => onSelectAppliance(null)}
          onUpdate={onUpdateAppliance}
          onDelete={async (id) => {
            await onDeleteAppliance(id);
            onSelectAppliance(null);
          }}
        />
      )}
    </div>
  );
}

function ApplianceDetailDrawer({
  item,
  effectiveRatePerKwh,
  roiNewWatts,
  roiCost,
  setRoiNewWatts,
  setRoiCost,
  onClose,
  onUpdate,
  onDelete,
}: {
  item: ApplianceDTO & {
    monthlyKwh: number;
    estimatedMonthlyInr: number;
    sharePct: number;
    roomName: string;
  };
  effectiveRatePerKwh: number;
  roiNewWatts: string;
  roiCost: string;
  setRoiNewWatts: (v: string) => void;
  setRoiCost: (v: string) => void;
  onClose: () => void;
  onUpdate: (id: number, patch: Record<string, unknown>) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}) {
  const [hours, setHours] = useState(String(item.dailyHours));
  const [watts, setWatts] = useState(String(item.ratedWatts));
  const [saving, setSaving] = useState(false);

  const roi = calculateUpgradeRoi(
    item,
    Math.max(5, Number(roiNewWatts) || item.ratedWatts),
    Math.max(0, Number(roiCost) || 0),
    effectiveRatePerKwh,
  );
  const categoryLocked = NEVER_DISCONNECT_CATEGORIES.has(item.category);

  const handleSave = async () => {
    setSaving(true);
    try {
      await onUpdate(item.id, {
        dailyHours: Math.min(24, Math.max(0, Number(hours) || 0)),
        ratedWatts: Math.min(25000, Math.max(1, Number(watts) || item.ratedWatts)),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 backdrop-blur-xs sm:items-center sm:p-4">
      <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-white p-6 shadow-xl sm:rounded-3xl">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#202824]/15 sm:hidden" />
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs text-[#68736D]">
              {item.roomName} ·{' '}
              {item.verificationStatus === 'verified'
                ? 'Verified specification'
                : item.verificationStatus === 'user_provided'
                  ? 'User provided'
                  : 'Estimated baseline'}
            </p>
            <h2 className="mt-0.5 text-xl font-bold text-[#202824]">{item.name}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-xl text-[#68736D] cursor-pointer"
            aria-label="Close details"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="mt-4">
          <ApplianceThumb category={item.category} name={item.name} size="lg" />
        </div>

        <div className="mt-4 grid grid-cols-3 gap-3 rounded-2xl bg-[#F7F8F5] p-4">
          <div>
            <p className="text-xs text-[#68736D]">Monthly cost</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-[#202824] tabular-nums">
              {formatInr(item.estimatedMonthlyInr)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#68736D]">Monthly kWh</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-[#202824] tabular-nums">
              {item.monthlyKwh}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#68736D]">Household share</p>
            <p className="mt-0.5 font-mono text-lg font-semibold text-[#1B8A78] tabular-nums">
              {item.sharePct}%
            </p>
          </div>
        </div>

        <div className="mt-4 space-y-1 text-xs text-[#68736D]">
          <p>
            Brand / Model:{' '}
            <span className="font-medium text-[#202824]">
              {item.brand || 'Not set'} {item.modelNumber ? `· ${item.modelNumber}` : '· Model not confirmed'}
            </span>
          </p>
          <p>
            BEE Rating:{' '}
            <span className="font-medium text-[#202824]">
              {item.beeStars ? `${item.beeStars} Star` : 'Unknown'}
              {item.ratingPeriod ? ` (${item.ratingPeriod})` : ''}
            </span>
          </p>
          <p>
            Confidence:{' '}
            <span className="font-medium capitalize text-[#202824]">{item.confidenceLevel}</span>
            {item.retrievedAt ? ` · Checked ${item.retrievedAt}` : ''}
          </p>
          {item.sourceUrl && (
            <a
              href={item.sourceUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 pt-1 font-medium text-[#145C45] underline"
            >
              <span>{item.sourceName || 'Verified source'}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 border-t border-[#202824]/8 pt-4">
          <label className="text-xs font-medium text-[#68736D]">
            Rated wattage (W)
            <input
              type="number"
              value={watts}
              onChange={(e) => setWatts(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
            />
          </label>
          <label className="text-xs font-medium text-[#68736D]">
            Daily usage (hours)
            <input
              type="number"
              step="0.25"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              className="mt-1 min-h-[44px] w-full rounded-xl border border-[#202824]/15 px-3 font-mono text-sm tabular-nums text-[#202824]"
            />
          </label>
        </div>

        {/* Upgrade ROI Estimator */}
        <div className="mt-5 rounded-2xl bg-[#F7F8F5] p-4">
          <p className="text-xs font-semibold text-[#202824]">
            Replacement payback calculator (optional)
          </p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <label className="text-xs text-[#68736D]">
              New efficient watts
              <input
                type="number"
                value={roiNewWatts}
                onChange={(e) => setRoiNewWatts(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-[#202824]/15 bg-white px-2.5 font-mono text-xs tabular-nums"
              />
            </label>
            <label className="text-xs text-[#68736D]">
              Upgrade cost (₹)
              <input
                type="number"
                value={roiCost}
                onChange={(e) => setRoiCost(e.target.value)}
                className="mt-1 min-h-[40px] w-full rounded-lg border border-[#202824]/15 bg-white px-2.5 font-mono text-xs tabular-nums"
              />
            </label>
          </div>
          <p className="mt-2.5 text-xs text-[#68736D]">
            Est. savings:{' '}
            <span className="font-mono font-semibold text-[#145C45] tabular-nums">
              {roi.monthlyKwhSaved} kWh/mo · {formatInr(roi.monthlyInrSaved)}/mo
            </span>
            {roi.paybackMonths ? ` · Approx. ${roi.paybackMonths} months payback` : ''}
          </p>
        </div>

        {categoryLocked && (
          <p className="mt-3 flex items-center gap-2 text-xs text-[#68736D]">
            <Lock className="w-3.5 h-3.5" />
            <span>Protected essential category — never automatically disconnected.</span>
          </p>
        )}

        <div className="mt-5 flex items-center gap-3">
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="min-h-[48px] flex-1 rounded-xl bg-[#145C45] text-sm font-semibold text-white hover:bg-[#0F4A37] cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save changes'}
          </button>
          <button
            type="button"
            onClick={() => onDelete(item.id)}
            className="inline-flex min-h-[48px] min-w-[48px] items-center justify-center rounded-xl border border-[#C74444]/25 text-[#C74444] hover:bg-[#FDF4F4] cursor-pointer"
            aria-label="Delete appliance"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
