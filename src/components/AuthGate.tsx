import { ArrowRight, ShieldCheck, Zap } from 'lucide-react';
import { AmbientEnergyField } from './AmbientEnergyField.tsx';
import { BijuAvatar } from './BijuAvatar.tsx';
import { HoloCard } from './HoloCard.tsx';
import { PWAInstallButton } from './PWAInstall.tsx';

export function AuthGate({
  onSignIn,
  signingIn,
  error,
}: {
  onSignIn: () => void;
  signingIn: boolean;
  error: string | null;
}) {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#F7F8F5] text-[#202824]">
      <AmbientEnergyField />

      <div className="relative z-10">
        <header className="mx-auto flex max-w-6xl items-center justify-between gap-8 px-6 py-4">
          <span className="text-xl font-bold tracking-tight text-[#145C45] whitespace-nowrap shrink-0">
            Wattistry
          </span>
          <div className="flex items-center gap-3">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={onSignIn}
              disabled={signingIn}
              className="btn-3d btn-3d-white min-h-[44px] rounded-2xl px-5 py-2 text-sm font-bold disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {signingIn ? 'Opening...' : 'Sign in'}
            </button>
          </div>
        </header>

        <main className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-10 px-6 pb-16 pt-6 lg:grid-cols-12 lg:pt-12">
          <div className="animate-scene-enter flex flex-col items-center text-center lg:col-span-6 lg:items-start lg:text-left">
            <div className="flex items-center gap-4">
              <BijuAvatar mood="happy" size="lg" interactive />
              <div className="card-3d max-w-[240px] px-4 py-3 text-left">
                <p className="text-sm font-bold text-[#202824]">Hi, I’m Biju.</p>
                <p className="mt-0.5 text-xs leading-relaxed text-[#68736D]">
                  Tap me anytime! Let’s tame your power bill together—one small quest at a time.
                </p>
              </div>
            </div>

            <h1 className="mt-7 text-balance text-4xl font-bold leading-[1.08] tracking-tight text-[#202824] sm:text-5xl">
              The smarter way to lower your electricity bill.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#68736D]">
              Spot Tamil Nadu’s 500-unit TNPDCL subsidy cliff, scan appliance labels privately,
              claim daily energy-saving wins, and keep your household on target without guesswork.
            </p>

            <div className="mt-8 flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <button
                type="button"
                onClick={onSignIn}
                disabled={signingIn}
                className="btn-3d btn-3d-primary inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl px-8 text-base font-bold disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <span>{signingIn ? 'Opening Google Sign-In...' : 'Get started with Google'}</span>
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>

            {error && (
              <p className="mt-4 text-sm font-semibold text-[#C74444]" role="alert">
                {error}
              </p>
            )}

            <div className="mt-8 grid w-full grid-cols-1 gap-4 sm:grid-cols-2">
              <HoloCard className="card-3d p-4 text-left" glareColor="rgba(231, 182, 92, 0.24)" maxTilt={3.5}>
                <div className="flex items-center gap-2 text-sm font-bold text-[#145C45]">
                  <Zap className="w-4 h-4 text-[#E7B65C]" />
                  <span>Real TNPDCL Slab Math</span>
                </div>
                <p className="mt-1 text-xs text-[#68736D]">
                  Warns before 500 bi-monthly units cost you 100 free units.
                </p>
              </HoloCard>
              <HoloCard className="card-3d p-4 text-left" glareColor="rgba(27, 138, 120, 0.22)" maxTilt={3.5}>
                <div className="flex items-center gap-2 text-sm font-bold text-[#145C45]">
                  <ShieldCheck className="w-4 h-4 text-[#1B8A78]" />
                  <span>Private Label Scanning</span>
                </div>
                <p className="mt-1 text-xs text-[#68736D]">
                  No raw video stored or sent to web search—ever.
                </p>
              </HoloCard>
            </div>
          </div>

          <div className="animate-scene-enter lg:col-span-6">
            <HoloCard className="card-3d overflow-hidden p-3" glareColor="rgba(231, 182, 92, 0.28)" maxTilt={5}>
              <div className="relative h-72 overflow-hidden rounded-2xl bg-[#1A2A22] lg:h-[400px]">
                <img
                  src="/src/assets/images/wattistry_sanctuary_hero_1798558033721.jpg"
                  alt="Golden-dusk South Indian living room illuminated by gentle drifting energy threads"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover transition-transform duration-700 hover:scale-[1.03]"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-5 text-white">
                  <p className="text-xs font-medium text-white/85">Sample Chennai Quest</p>
                  <div className="mt-1 flex items-baseline justify-between gap-4">
                    <p className="font-mono text-2xl font-bold tabular-nums">Save ₹478 / cycle</p>
                    <p className="text-xs font-bold text-[#E7B65C]">+100 Watt-XP</p>
                  </div>
                </div>
              </div>
            </HoloCard>
          </div>
        </main>
      </div>
    </div>
  );
}
