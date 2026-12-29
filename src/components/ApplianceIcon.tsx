import {
  AirVent,
  Cpu,
  Flame,
  HeartPulse,
  LampCeiling,
  Plug,
  Refrigerator,
  Router,
  Thermometer,
  Tv,
  WashingMachine,
  Wind,
} from 'lucide-react';
import { getApplianceImage } from '../lib/energyEngine.ts';

export function ApplianceGlyph({ category, className = 'w-5 h-5' }: { category: string; className?: string }) {
  switch (category) {
    case 'ac':
      return <AirVent className={className} />;
    case 'refrigerator':
      return <Refrigerator className={className} />;
    case 'washing_machine':
      return <WashingMachine className={className} />;
    case 'television':
      return <Tv className={className} />;
    case 'fan':
      return <Wind className={className} />;
    case 'lighting':
      return <LampCeiling className={className} />;
    case 'geyser':
      return <Thermometer className={className} />;
    case 'microwave':
    case 'induction':
      return <Flame className={className} />;
    case 'router':
      return <Router className={className} />;
    case 'medical':
      return <HeartPulse className={className} />;
    case 'water_purifier':
      return <Cpu className={className} />;
    default:
      return <Plug className={className} />;
  }
}

export function ApplianceThumb({
  category,
  name,
  size = 'sm',
}: {
  category: string;
  name: string;
  size?: 'sm' | 'lg';
}) {
  const src = getApplianceImage(category);
  const dims = size === 'lg' ? 'h-40 w-full rounded-xl' : 'h-12 w-12 rounded-xl shrink-0';

  if (src) {
    return (
      <div className={`${dims} relative overflow-hidden bg-[#ECEEE8]`}>
        <img
          src={src}
          alt={name}
          referrerPolicy="no-referrer"
          className="h-full w-full object-cover"
          onError={(e) => {
            (e.currentTarget as HTMLImageElement).style.display = 'none';
          }}
        />
      </div>
    );
  }

  return (
    <div
      className={`${dims} flex items-center justify-center bg-[#EDF2EF] text-[#145C45]`}
      aria-hidden="true"
    >
      <ApplianceGlyph category={category} className={size === 'lg' ? 'w-10 h-10' : 'w-5 h-5'} />
    </div>
  );
}
