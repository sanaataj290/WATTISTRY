import { useEffect, useRef } from 'react';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  alpha: number;
  pulse: number;
  pulseSpeed: number;
  hue: 'emerald' | 'amber' | 'teal';
}

const COLOR_MAP: Record<Particle['hue'], string> = {
  emerald: '20, 92, 69',
  teal: '27, 138, 120',
  amber: '231, 182, 92',
};

export function AmbientEnergyField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let raf = 0;
    let w = window.innerWidth;
    let h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();

    const count = Math.min(34, Math.max(16, Math.floor((w * h) / 42000)));
    const hues: Particle['hue'][] = ['teal', 'amber', 'emerald'];
    const particles: Particle[] = Array.from({ length: count }, (_, i) => ({
      x: Math.random() * w,
      y: Math.random() * h,
      vx: (Math.random() - 0.5) * 0.24,
      vy: -0.12 - Math.random() * 0.24,
      r: 1.5 + Math.random() * 2.6,
      alpha: 0.14 + Math.random() * 0.24,
      pulse: Math.random() * Math.PI * 2,
      pulseSpeed: 0.012 + Math.random() * 0.02,
      hue: hues[i % hues.length],
    }));

    const pointer = { x: w * 0.5, y: h * 0.35, active: false };
    const onMove = (e: PointerEvent) => {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.active = true;
    };
    const onLeave = () => {
      pointer.active = false;
    };

    window.addEventListener('resize', resize, { passive: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerleave', onLeave, { passive: true });

    let t = 0;
    const render = () => {
      t += 0.008;
      ctx.clearRect(0, 0, w, h);

      // Subtle silk ambient filament curving gracefully behind the app
      ctx.save();
      ctx.beginPath();
      const baseY = h * 0.22;
      ctx.moveTo(-20, baseY);
      for (let x = 0; x <= w + 40; x += 48) {
        const pull = pointer.active
          ? Math.exp(-Math.pow((x - pointer.x) / 220, 2)) * (pointer.y - baseY) * 0.12
          : 0;
        const y = baseY + Math.sin(x * 0.0045 + t) * 28 + Math.cos(x * 0.002 + t * 0.7) * 14 + pull;
        ctx.lineTo(x, y);
      }
      const grad = ctx.createLinearGradient(0, 0, w, 0);
      grad.addColorStop(0, 'rgba(27, 138, 120, 0)');
      grad.addColorStop(0.35, 'rgba(27, 138, 120, 0.09)');
      grad.addColorStop(0.65, 'rgba(231, 182, 92, 0.11)');
      grad.addColorStop(1, 'rgba(20, 92, 69, 0)');
      ctx.strokeStyle = grad;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();

      // Gentle drifting energy motes
      for (const p of particles) {
        p.pulse += p.pulseSpeed;
        p.x += p.vx + Math.sin(t + p.pulse) * 0.08;
        p.y += p.vy;

        if (pointer.active) {
          const dx = pointer.x - p.x;
          const dy = pointer.y - p.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 10 && dist < 170) {
            const force = (1 - dist / 170) * 0.025;
            p.x -= dx * force;
            p.y -= dy * force;
          }
        }

        if (p.y < -20) {
          p.y = h + 16;
          p.x = Math.random() * w;
        }
        if (p.x < -20) p.x = w + 16;
        if (p.x > w + 20) p.x = -16;

        const a = p.alpha * (0.65 + 0.35 * Math.sin(p.pulse));
        const rgb = COLOR_MAP[p.hue];
        const glow = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 5.2);
        glow.addColorStop(0, `rgba(${rgb}, ${a})`);
        glow.addColorStop(0.45, `rgba(${rgb}, ${a * 0.35})`);
        glow.addColorStop(1, `rgba(${rgb}, 0)`);
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 5.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = `rgba(${rgb}, ${Math.min(0.65, a * 1.4)})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * 0.65, 0, Math.PI * 2);
        ctx.fill();
      }

      raf = requestAnimationFrame(render);
    };

    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerleave', onLeave);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Ultra-soft drifting aurora wash behind the crisp light canvas */}
      <div className="aurora-blob-emerald absolute -top-28 -left-24 h-[420px] w-[420px] rounded-full" />
      <div className="aurora-blob-amber absolute top-1/3 -right-28 h-[380px] w-[380px] rounded-full" />
      <div className="aurora-blob-teal absolute -bottom-28 left-1/4 h-[340px] w-[340px] rounded-full" />
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}
