import { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { playTapChime } from '../lib/feedback.ts';

export type BijuMood = 'happy' | 'celebrate' | 'curious';

// Preload both poses so mood transitions cross-fade seamlessly with zero flicker
const HAPPY_SRC = '/src/assets/images/biju_cute_happy.png';
const CHEER_SRC = '/src/assets/images/biju_cute_cheer.png';

export function BijuAvatar({
  mood = 'happy',
  size = 'md',
  animate = true,
  interactive = false,
}: {
  mood?: BijuMood;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  animate?: boolean;
  interactive?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  const [hopping, setHopping] = useState(false);

  const dims =
    size === 'xs'
      ? 'h-11 w-11'
      : size === 'sm'
        ? 'h-16 w-16'
        : size === 'md'
          ? 'h-24 w-24'
          : size === 'lg'
            ? 'h-32 w-32'
            : 'h-44 w-44';

  const isCheer = mood === 'celebrate';
  const isCurious = mood === 'curious';

  const handleTap = () => {
    if (!interactive) return;
    playTapChime();
    setHopping(true);
    window.setTimeout(() => setHopping(false), 520);
  };

  return (
    <div
      onClick={handleTap}
      role={interactive ? 'button' : undefined}
      tabIndex={interactive ? 0 : undefined}
      onKeyDown={
        interactive
          ? (e) => {
              if (e.key === 'Enter' || e.key === ' ') handleTap();
            }
          : undefined
      }
      aria-label={interactive ? 'Tap Biju' : undefined}
      className={`${dims} relative shrink-0 select-none ${
        animate ? 'animate-biju-bob' : ''
      } ${
        interactive
          ? 'cursor-pointer transition-transform duration-300 ease-out hover:-translate-y-1 hover:scale-[1.04] active:scale-95'
          : ''
      } ${hopping ? 'animate-biju-hop' : ''}`}
    >
      {/* Subtle ambient belly-lantern light blending Biju seamlessly into the card */}
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-1 bottom-2 top-3 rounded-full blur-xl transition-opacity duration-500 ${
          isCheer
            ? 'bg-[#E7B65C]/40 opacity-100'
            : 'bg-[#1B8A78]/18 opacity-80'
        }`}
      />

      {!imgFailed ? (
        <div
          className={`relative z-10 h-full w-full transition-transform duration-300 ease-out ${
            isCurious ? '-rotate-6' : 'rotate-0'
          }`}
        >
          <img
            src={HAPPY_SRC}
            alt="Biju mascot smiling"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`biju-sculpt-shadow absolute inset-0 h-full w-full object-contain transition-opacity duration-300 ease-out ${
              isCheer ? 'opacity-0' : 'opacity-100'
            }`}
          />
          <img
            src={CHEER_SRC}
            alt="Biju mascot cheering"
            referrerPolicy="no-referrer"
            onError={() => setImgFailed(true)}
            className={`biju-sculpt-shadow-celebrate absolute inset-0 h-full w-full object-contain transition-all duration-300 ease-out ${
              isCheer ? 'scale-[1.03] opacity-100' : 'scale-95 opacity-0'
            }`}
          />
        </div>
      ) : (
        <div className="relative z-10 flex h-full w-full items-center justify-center text-[#145C45]">
          <Sparkles className="h-2/3 w-2/3" />
        </div>
      )}
    </div>
  );
}
