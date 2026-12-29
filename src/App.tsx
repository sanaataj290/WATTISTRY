import { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Camera,
  Home,
  LayoutGrid,
  Map,
  MessageSquare,
  User as UserIcon,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from './lib/firebase.ts';
import { generateRecommendations, summarizeHousehold } from './lib/energyEngine.ts';
import {
  computeGamificationStats,
  playCelebrateChime,
  playClaimChime,
  playTapChime,
} from './lib/feedback.ts';
import type { HouseholdStateDTO } from './lib/types.ts';
import { AuthGate } from './components/AuthGate.tsx';
import { HomeView } from './components/HomeView.tsx';
import { MyHomeView } from './components/MyHomeView.tsx';
import { CompanionView } from './components/CompanionView.tsx';
import { ChallengesView } from './components/ChallengesView.tsx';
import { ProfileView } from './components/ProfileView.tsx';
import { ApplianceScanModal } from './components/ApplianceScanModal.tsx';
import { CelebrationBurst, type BurstEvent } from './components/CelebrationBurst.tsx';
import { AmbientEnergyField } from './components/AmbientEnergyField.tsx';
import { OfflineIndicator } from './components/PWAInstall.tsx';

type Tab = 'home' | 'my-home' | 'companion' | 'challenges' | 'profile';

const NAV_ITEMS: Array<{ id: Tab; label: string; icon: typeof Home }> = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'my-home', label: 'My Home', icon: LayoutGrid },
  { id: 'challenges', label: 'Quests', icon: Map },
  { id: 'companion', label: 'Biju', icon: MessageSquare },
  { id: 'profile', label: 'Profile', icon: UserIcon },
];

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [state, setState] = useState<HouseholdStateDTO | null>(null);
  const [loadingState, setLoadingState] = useState(false);
  const [stateError, setStateError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [burst, setBurst] = useState<BurstEvent | null>(null);

  const [tab, setTab] = useState<Tab>('home');
  const [showScan, setShowScan] = useState(false);
  const [selectedApplianceId, setSelectedApplianceId] = useState<number | null>(null);
  const [downloadingZip, setDownloadingZip] = useState(false);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((curr) => (curr === msg ? null : curr)), 2600);
  };

  const triggerBurst = (label: string, celebrate = false) => {
    if (celebrate) playCelebrateChime();
    else playClaimChime();
    const id = Date.now();
    setBurst({ id, label });
    window.setTimeout(() => setBurst((curr) => (curr?.id === id ? null : curr)), 1200);
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setState(null);
      }
    });
    return unsub;
  }, []);

  const fetchState = async () => {
    setLoadingState(true);
    setStateError(null);
    try {
      const res = await authFetch('/api/state');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not load your household data.');
      setState(data as HouseholdStateDTO);
    } catch (err) {
      setStateError(err instanceof Error ? err.message : 'Connection failed.');
    } finally {
      setLoadingState(false);
    }
  };

  useEffect(() => {
    if (user) {
      fetchState();
    }
  }, [user]);

  const handleSignIn = async () => {
    playTapChime();
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithGoogle();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign-in was cancelled or blocked.');
    } finally {
      setSigningIn(false);
    }
  };

  const mutate = async (url: string, init: RequestInit, toastMsg?: string, burstLabel?: string, celebrate = false) => {
    setBusy(true);
    setStateError(null);
    try {
      const res = await authFetch(url, init);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Request failed.');
      setState(data as HouseholdStateDTO);
      if (burstLabel) triggerBurst(burstLabel, celebrate);
      if (toastMsg) showToast(toastMsg);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save change.';
      setStateError(msg);
      showToast(msg);
    } finally {
      setBusy(false);
    }
  };

  const summary = useMemo(() => {
    if (!state) return null;
    return summarizeHousehold(state.household, state.rooms, state.appliances);
  }, [state]);

  const recommendations = useMemo(() => {
    if (!state || !summary) return [];
    return generateRecommendations(state.household, summary);
  }, [state, summary]);

  const stats = useMemo(() => {
    if (!state) return null;
    return computeGamificationStats(state);
  }, [state]);

  const handleExportJson = () => {
    if (!state) return;
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `wattistry-household-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Household data exported.');
  };

  const handleDownloadProjectZip = async () => {
    setDownloadingZip(true);
    try {
      const res = await authFetch('/api/export-project-zip');
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || 'Could not download project ZIP.');
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wattistry-project.zip';
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast('Downloading wattistry-project.zip...');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'ZIP download failed.');
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDeleteAll = async () => {
    setBusy(true);
    try {
      const res = await authFetch('/api/account-data', { method: 'DELETE' });
      if (!res.ok) throw new Error('Could not delete data.');
      await logOut();
      setState(null);
      showToast('All household data deleted.');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Deletion failed.');
    } finally {
      setBusy(false);
    }
  };

  const switchTab = (next: Tab) => {
    playTapChime();
    setTab(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (!authReady) {
    return (
      <div className="relative flex min-h-screen flex-col items-center justify-center gap-3 overflow-hidden bg-[#F7F8F5] text-sm font-bold text-[#145C45]">
        <AmbientEnergyField />
        <div className="relative z-10 flex flex-col items-center gap-3">
          <div className="h-10 w-10 rounded-full border-4 border-[#145C45]/20 border-t-[#145C45] animate-spin" />
          <span>Waking up Wattistry...</span>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthGate onSignIn={handleSignIn} signingIn={signingIn} error={authError} />
        <OfflineIndicator />
      </>
    );
  }

  return (
    <div className="relative min-h-screen overflow-x-clip bg-[#F7F8F5] text-[#202824]">
      <AmbientEnergyField />

      {/* Compact single-row Top Bar (52px height, 3-zone contract) */}
      <header className="sticky top-0 z-30 border-b-2 border-[#E3E8E1]/90 bg-[#F7F8F5]/85 backdrop-blur-xl pt-safe">
        <div className="mx-auto flex h-[54px] max-w-6xl items-center justify-between gap-8 px-4 sm:px-6">
          <button
            type="button"
            onClick={() => switchTab('home')}
            className="text-xl font-bold tracking-tight text-[#145C45] whitespace-nowrap shrink-0 cursor-pointer"
          >
            Wattistry
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-bold text-[#68736D]" aria-label="Main navigation">
            {NAV_ITEMS.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => switchTab(item.id)}
                className={`whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === item.id
                    ? 'text-[#145C45] underline decoration-2 underline-offset-8'
                    : 'hover:text-[#202824]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </nav>

          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                playTapChime();
                setShowScan(true);
              }}
              className="btn-3d btn-3d-amber inline-flex min-h-[38px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Scan</span>
            </button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-4 pb-24 pt-5 sm:px-6 md:pb-12">
        {stateError && (
          <div className="mb-4 flex items-center justify-between rounded-2xl border-2 border-[#E8BBBB] bg-[#FDF4F4]/95 px-4 py-3 text-sm font-medium text-[#8E2B2B] backdrop-blur-md" role="alert">
            <span>{stateError}</span>
            <button
              type="button"
              onClick={fetchState}
              className="min-h-[36px] text-xs font-bold underline cursor-pointer ml-4"
            >
              Retry
            </button>
          </div>
        )}

        {loadingState && !state ? (
          <div className="card-3d p-10 text-center text-sm font-semibold text-[#68736D]">
            Loading your household energy map...
          </div>
        ) : state && summary && stats ? (
          <div key={tab} className="animate-scene-enter">
            {tab === 'home' && (
              <HomeView
                state={state}
                summary={summary}
                recommendations={recommendations}
                stats={stats}
                busy={busy}
                onToggleRec={(recKey, applied, xpLabel) =>
                  mutate(
                    '/api/recommendations/toggle',
                    { method: 'POST', body: JSON.stringify({ recKey, applied }) },
                    applied ? undefined : 'Action removed',
                    applied ? xpLabel : undefined,
                  )
                }
                onUpdateTarget={(monthlyTargetInr) =>
                  mutate(
                    '/api/settings',
                    { method: 'PATCH', body: JSON.stringify({ monthlyTargetInr }) },
                    'Monthly target updated',
                  )
                }
                onLoadSample={() =>
                  mutate(
                    '/api/seed-sample',
                    { method: 'POST' },
                    'Chennai sample home loaded',
                    '+120 XP · Welcome!',
                    true,
                  )
                }
                onNavigate={switchTab}
                onOpenScan={() => setShowScan(true)}
                onSelectAppliance={(id) => {
                  playTapChime();
                  setSelectedApplianceId(id);
                  setTab('my-home');
                }}
              />
            )}

            {tab === 'my-home' && (
              <MyHomeView
                state={state}
                summary={summary}
                selectedApplianceId={selectedApplianceId}
                onSelectAppliance={setSelectedApplianceId}
                onOpenScan={() => setShowScan(true)}
                onAddRoom={(name, roomType) =>
                  mutate(
                    '/api/rooms',
                    { method: 'POST', body: JSON.stringify({ name, roomType }) },
                    'Room added',
                  )
                }
                onAddAppliance={(payload) =>
                  mutate(
                    '/api/appliances',
                    { method: 'POST', body: JSON.stringify(payload) },
                    'Appliance added',
                    '+15 XP',
                  )
                }
                onUpdateAppliance={(id, patch) =>
                  mutate(
                    `/api/appliances/${id}`,
                    { method: 'PATCH', body: JSON.stringify(patch) },
                    'Appliance updated',
                  )
                }
                onDeleteAppliance={(id) =>
                  mutate(`/api/appliances/${id}`, { method: 'DELETE' }, 'Appliance removed')
                }
              />
            )}

            {tab === 'companion' && (
              <CompanionView
                state={state}
                onEnableAi={(aiEnabled) =>
                  mutate(
                    '/api/settings',
                    { method: 'PATCH', body: JSON.stringify({ aiEnabled }) },
                    aiEnabled ? 'Biju is awake' : 'Biju disabled',
                  )
                }
              />
            )}

            {tab === 'challenges' && (
              <ChallengesView
                state={state}
                summary={summary}
                recommendations={recommendations}
                stats={stats}
                onToggleChallenge={(challengeKey, completed, xpLabel) =>
                  mutate(
                    '/api/challenges/toggle',
                    { method: 'POST', body: JSON.stringify({ challengeKey, completed }) },
                    completed ? undefined : 'Quest reopened',
                    completed ? xpLabel : undefined,
                    completed,
                  )
                }
                onUpdateCommunity={(patch) =>
                  mutate('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) })
                }
              />
            )}

            {tab === 'profile' && (
              <ProfileView
                state={state}
                summary={summary}
                onUpdateSettings={(patch) =>
                  mutate('/api/settings', { method: 'PATCH', body: JSON.stringify(patch) }, 'Settings saved')
                }
                onToggleRule={(applianceId, enabled, requireAway) =>
                  mutate(
                    '/api/automation/rules',
                    { method: 'POST', body: JSON.stringify({ applianceId, enabled, requireAway }) },
                    enabled ? 'Away rule approved' : 'Rule disabled',
                  )
                }
                onTestSafetyAction={async (applianceId) => {
                  setBusy(true);
                  try {
                    const res = await authFetch('/api/automation/test-action', {
                      method: 'POST',
                      body: JSON.stringify({ applianceId }),
                    });
                    const data = await res.json();
                    if (!res.ok) throw new Error(data.error || 'Safety test failed.');
                    setState(data.state);
                    showToast(
                      data.decision.allowed ? 'Policy allowed action' : 'Blocked by safety policy',
                    );
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Test failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                onExportJson={handleExportJson}
                onDownloadProjectZip={handleDownloadProjectZip}
                downloadingZip={downloadingZip}
                onSignOut={logOut}
                onDeleteAccountData={handleDeleteAll}
              />
            )}
          </div>
        ) : null}
      </main>

      {/* Fixed Mobile Bottom Tab Bar (64px height -> combined sticky <= 15% of phone screen) */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-40 grid h-16 grid-cols-5 items-center border-t-2 border-[#E3E8E1] bg-white/95 backdrop-blur-md pb-safe md:hidden"
        aria-label="Mobile navigation"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => switchTab(item.id)}
              className={`flex min-h-[44px] flex-col items-center justify-center gap-0.5 cursor-pointer ${
                active ? 'text-[#145C45]' : 'text-[#68736D]'
              }`}
            >
              <div
                className={`flex h-7 w-10 items-center justify-center rounded-xl transition-all duration-200 ease-out ${
                  active ? 'scale-105 bg-[#EDF5F1] border border-[#145C45]/25 shadow-xs' : 'scale-100'
                }`}
              >
                <Icon className="h-[20px] w-[20px] transition-transform duration-200" strokeWidth={active ? 2.4 : 1.8} />
              </div>
              <span className="text-[10px] font-bold tracking-tight whitespace-nowrap">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {showScan && state && (
        <ApplianceScanModal
          rooms={state.rooms}
          onClose={() => setShowScan(false)}
          onSaveAppliance={(payload) =>
            mutate(
              '/api/appliances',
              { method: 'POST', body: JSON.stringify(payload) },
              'Scanned appliance saved',
              payload.verificationStatus === 'verified' ? '+60 XP · Verified!' : '+35 XP',
              payload.verificationStatus === 'verified',
            )
          }
          onRecordConsent={(granted) =>
            mutate('/api/privacy/consent', {
              method: 'POST',
              body: JSON.stringify({ consentType: 'camera_scan', granted }),
            })
          }
        />
      )}

      <CelebrationBurst event={burst} />

      {toast && (
        <div
          role="status"
          className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 rounded-2xl border-2 border-[#0D3F2F] bg-[#202824] px-4 py-2.5 text-xs font-bold text-white shadow-lg md:bottom-6"
        >
          {toast}
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
