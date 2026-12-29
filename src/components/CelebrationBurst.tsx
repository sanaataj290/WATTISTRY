import { useEffect } from 'react';
import { Sparkles } from 'lucide-react';

export interface BurstEvent {
  id: number;
  label: string;
}

const PIECES = [
  { tx: '-115px', ty: '-85px', rot: '220deg', color: '#E7B65C', size: 12, shape: 'diamond' },
  { tx: '112px', ty: '-92px', rot: '-260deg', color: '#1B8A78', size: 11, shape: 'dot' },
  { tx: '-74px', ty: '-132px', rot: '310deg', color: '#145C45', size: 13, shape: 'bar' },
  { tx: '68px', ty: '-128px', rot: '-210deg', color: '#F5D388', size: 10, shape: 'diamond' },
  { tx: '-138px', ty: '-26px', rot: '160deg', color: '#1B8A78', size: 10, shape: 'bar' },
  { tx: '142px', ty: '-34px', rot: '-185deg', color: '#E7B65C', size: 12, shape: 'diamond' },
  { tx: '-34px', ty: '-154px', rot: '340deg', color: '#E7B65C', size: 9, shape: 'dot' },
  { tx: '36px', ty: '-148px', rot: '-315deg', color: '#2CA591', size: 11, shape: 'bar' },
  { tx: '-98px', ty: '34px', rot: '140deg', color: '#F5D388', size: 8, shape: 'dot' },
  { tx: '104px', ty: '28px', rot: '-130deg', color: '#145C45', size: 10, shape: 'diamond' },
  { tx: '-56px', ty: '52px', rot: '190deg', color: '#1B8A78', size: 9, shape: 'bar' },
  { tx: '58px', ty: '48px', rot: '-200deg', color: '#E7B65C', size: 9, shape: 'dot' },
  { tx: '-12px', ty: '-104px', rot: '270deg', color: '#FFFFFF', size: 8, shape: 'diamond' },
  { tx: '16px', ty: '-88px', rot: '-240deg', color: '#E7B65C', size: 11, shape: 'dot' },
  { tx: '-146px', ty: '-72px', rot: '295deg', color: '#2CA591', size: 8, shape: 'dot' },
  { tx: '148px', ty: '-76px', rot: '-280deg', color: '#F5D388', size: 9, shape: 'diamond' },
];

export function CelebrationBurst({ event }: { event: BurstEvent | null }) {
  useEffect(() => {
    if (!event) return;
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate([12, 24, 30]);
    }
  }, [event]);

  if (!event) return null;

  return (
    <div
      key={event.id}
      className="pointer-events-none fixed inset-x-0 top-1/3 z-[60] flex items-center justify-center"
      aria-live="polite"
    >
      <div className="relative h-0 w-0">
        {/* Expanding luminous shockwave halos */}
        <span className="shockwave-ring absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#E7B65C]/80" />
        <span className="shockwave-ring-delay absolute -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#1B8A78]/60" />

        {/* Faceted prism shards & glowing embers */}
        {PIECES.map((p, idx) => (
          <span
            key={idx}
            className={`confetti-piece absolute shadow-[0_0_12px_rgba(231,182,92,0.55)] ${
              p.shape === 'dot'
                ? 'rounded-full'
                : p.shape === 'diamond'
                  ? 'rounded-[2px] rotate-45'
                  : 'rounded-sm'
            }`}
            style={
              {
                width: `${p.size}px`,
                height: p.shape === 'bar' ? `${Math.round(p.size * 0.45)}px` : `${p.size}px`,
                backgroundColor: p.color,
                '--tx': p.tx,
                '--ty': p.ty,
                '--rot': p.rot,
              } as React.CSSProperties
            }
          />
        ))}

        {/* Luminous floating XP medallion */}
        <div className="animate-xp-float absolute left-1/2 inline-flex items-center gap-1.5 whitespace-nowrap rounded-2xl border-2 border-[#C49133] border-b-4 bg-gradient-to-b from-[#F4CD7E] to-[#E7B65C] px-4 py-2 font-mono text-sm font-bold text-[#202824] shadow-[0_14px_32px_-8px_rgba(231,182,92,0.85)]">
          <Sparkles className="h-4 w-4 text-[#145C45]" />
          <span>{event.label}</span>
        </div>
      </div>
    </div>
  );
}
