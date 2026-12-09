import React, { useEffect, useRef } from 'react';

interface AmbientHorizonCanvasProps {
  className?: string;
  density?: number;
}

export const AmbientHorizonCanvas: React.FC<AmbientHorizonCanvasProps> = ({
  className = '',
  density = 46,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let pointerX = 0.5;
    let pointerY = 0.5;

    const particles = Array.from({ length: density }, (_, idx) => ({
      x: Math.random(),
      y: Math.random(),
      z: 0.25 + (idx % 5) * 0.18,
      vx: (Math.random() - 0.5) * 0.00018,
      vy: (Math.random() - 0.5) * 0.00016,
      size: 0.8 + (idx % 3) * 0.65,
      gold: idx % 5 === 0,
    }));

    const resize = () => {
      const parent = canvas.parentElement;
      width = parent ? parent.clientWidth : window.innerWidth;
      height = parent ? parent.clientHeight : window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener('resize', resize);

    const onPointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      pointerX = e.clientX / Math.max(window.innerWidth, 1);
      pointerY = e.clientY / Math.max(window.innerHeight, 1);
    };
    window.addEventListener('pointermove', onPointerMove, { passive: true });

    const drawFrame = () => {
      ctx.clearRect(0, 0, width, height);

      const offsetX = (pointerX - 0.5) * 24;
      const offsetY = (pointerY - 0.5) * 18;

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        if (!prefersReducedMotion) {
          p.x = (p.x + p.vx + 1) % 1;
          p.y = (p.y + p.vy + 1) % 1;
        }

        const px = p.x * width + offsetX * p.z;
        const py = p.y * height + offsetY * p.z;

        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fillStyle = p.gold
          ? `rgba(226, 199, 146, ${0.28 * p.z + 0.14})`
          : `rgba(129, 140, 248, ${0.24 * p.z + 0.12})`;
        ctx.fill();

        // Subtle neural links between nearby depth particles
        for (let j = i + 1; j < particles.length; j++) {
          const q = particles[j];
          const qx = q.x * width + offsetX * q.z;
          const qy = q.y * height + offsetY * q.z;
          const dx = px - qx;
          const dy = py - qy;
          const distSq = dx * dx + dy * dy;
          if (distSq < 15000) {
            const alpha = (1 - distSq / 15000) * 0.085;
            ctx.beginPath();
            ctx.moveTo(px, py);
            ctx.lineTo(qx, qy);
            ctx.strokeStyle = `rgba(129, 140, 248, ${alpha})`;
            ctx.lineWidth = 0.75;
            ctx.stroke();
          }
        }
      }

      if (!prefersReducedMotion && !document.hidden) {
        rafId = requestAnimationFrame(drawFrame);
      }
    };

    drawFrame();

    const handleVisibility = () => {
      if (!document.hidden && !prefersReducedMotion) {
        cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(drawFrame);
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [density]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 w-full h-full ${className}`}
    />
  );
};
