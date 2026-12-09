import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link, LinkProps } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';

/* -------------------------------------------------------------------------- */
/*  Tilt3DCard — GPU-composited perspective tilt + subtle cursor light sheen   */
/* -------------------------------------------------------------------------- */

interface Tilt3DCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  maxTilt?: number;
  glowColor?: string;
  asLinkTo?: string;
}

export const Tilt3DCard: React.FC<Tilt3DCardProps> = ({
  children,
  className = '',
  maxTilt = 6,
  glowColor = 'rgba(226, 199, 146, 0.14)',
  onMouseMove,
  onMouseLeave,
  ...rest
}) => {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const prefersReducedMotion = useReducedMotion();
  const [transform, setTransform] = useState(
    'perspective(950px) rotateX(0deg) rotateY(0deg) translateZ(0px)'
  );
  const [sheen, setSheen] = useState({ x: 50, y: 50, opacity: 0 });

  const handleMove = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseMove?.(e);
    if (prefersReducedMotion) return;
    if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) return;
    const el = cardRef.current;
    if (!el) return;

    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / Math.max(rect.width, 1);
    const py = (e.clientY - rect.top) / Math.max(rect.height, 1);

    const rx = (0.5 - py) * (maxTilt * 2);
    const ry = (px - 0.5) * (maxTilt * 2);

    setTransform(
      `perspective(950px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg) translate3d(0, -3px, 6px)`
    );
    setSheen({ x: px * 100, y: py * 100, opacity: 1 });
  };

  const handleLeave = (e: React.MouseEvent<HTMLDivElement>) => {
    onMouseLeave?.(e);
    setTransform('perspective(950px) rotateX(0deg) rotateY(0deg) translate3d(0, 0px, 0px)');
    setSheen((prev) => ({ ...prev, opacity: 0 }));
  };

  return (
    <div
      ref={cardRef}
      onMouseMove={handleMove}
      onMouseLeave={handleLeave}
      style={{
        transform: prefersReducedMotion ? undefined : transform,
        transition: 'transform 260ms cubic-bezier(0.16, 1, 0.3, 1)',
        willChange: prefersReducedMotion ? undefined : 'transform',
      }}
      className={`relative overflow-hidden card-3d-surface ${className}`}
      {...rest}
    >
      {!prefersReducedMotion && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: sheen.opacity,
            background: `radial-gradient(420px circle at ${sheen.x}% ${sheen.y}%, ${glowColor}, transparent 60%)`,
          }}
        />
      )}
      <div className="relative z-10 h-full">{children}</div>
    </div>
  );
};

/* -------------------------------------------------------------------------- */
/*  PremiumButton — Light sweep + Ripple click effect + 3D press feedback      */
/* -------------------------------------------------------------------------- */

interface RipplePoint {
  id: number;
  x: number;
  y: number;
  size: number;
}

interface PremiumButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  loading?: boolean;
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}

export const PremiumButton: React.FC<PremiumButtonProps> = ({
  children,
  variant = 'primary',
  loading = false,
  iconLeft,
  iconRight,
  className = '',
  disabled,
  onClick,
  type = 'button',
  ...rest
}) => {
  const [ripples, setRipples] = useState<RipplePoint[]>([]);
  const prefersReducedMotion = useReducedMotion();

  const handleClick = useCallback(
    (e: React.MouseEvent<HTMLButtonElement>) => {
      if (!prefersReducedMotion && !disabled && !loading) {
        const rect = e.currentTarget.getBoundingClientRect();
        const size = Math.max(rect.width, rect.height) * 1.4;
        const x = e.clientX - rect.left - size / 2;
        const y = e.clientY - rect.top - size / 2;
        const id = Date.now() + Math.random();
        setRipples((prev) => [...prev.slice(-3), { id, x, y, size }]);
        window.setTimeout(() => {
          setRipples((prev) => prev.filter((r) => r.id !== id));
        }, 550);
      }
      onClick?.(e);
    },
    [disabled, loading, onClick, prefersReducedMotion]
  );

  const variantClasses =
    variant === 'primary'
      ? 'btn-futuristic-primary text-white font-display font-semibold'
      : variant === 'secondary'
      ? 'btn-futuristic-secondary text-slate-100 font-display font-semibold'
      : variant === 'danger'
      ? 'bg-rose-600/90 hover:bg-rose-500 text-white border border-rose-400/30 shadow-lg shadow-rose-900/30 font-display font-semibold transition-all'
      : 'text-slate-300 hover:text-white hover:bg-white/8 border border-transparent font-medium transition-colors';

  return (
    <button
      type={type}
      disabled={disabled || loading}
      onClick={handleClick}
      className={`group relative inline-flex items-center justify-center gap-2 rounded-xl overflow-hidden cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C792]/70 ${variantClasses} ${className}`}
      {...rest}
    >
      {ripples.map((r) => (
        <span
          key={r.id}
          aria-hidden="true"
          style={{ left: r.x, top: r.y, width: r.size, height: r.size }}
          className="pointer-events-none absolute rounded-full bg-white/25 animate-ping"
        />
      ))}
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
      ) : (
        iconLeft
      )}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      {!loading && iconRight && (
        <span className="relative z-10 inline-flex transition-transform duration-200 group-hover:translate-x-0.5">
          {iconRight}
        </span>
      )}
    </button>
  );
};

interface PremiumLinkButtonProps extends LinkProps {
  variant?: 'primary' | 'secondary' | 'ghost';
  iconLeft?: React.ReactNode;
  iconRight?: React.ReactNode;
}

export const PremiumLinkButton: React.FC<PremiumLinkButtonProps> = ({
  children,
  variant = 'primary',
  iconLeft,
  iconRight,
  className = '',
  ...rest
}) => {
  const variantClasses =
    variant === 'primary'
      ? 'btn-futuristic-primary text-white font-display font-semibold'
      : variant === 'secondary'
      ? 'btn-futuristic-secondary text-slate-100 font-display font-semibold'
      : 'text-slate-300 hover:text-white hover:bg-white/8 border border-transparent font-medium transition-colors';

  return (
    <Link
      className={`group relative inline-flex items-center justify-center gap-2 rounded-xl overflow-hidden focus:outline-none focus-visible:ring-2 focus-visible:ring-[#E2C792]/70 ${variantClasses} ${className}`}
      {...rest}
    >
      {iconLeft}
      <span className="relative z-10 inline-flex items-center gap-2">{children}</span>
      {iconRight && (
        <span className="relative z-10 inline-flex transition-transform duration-200 group-hover:translate-x-0.5">
          {iconRight}
        </span>
      )}
    </Link>
  );
};

/* -------------------------------------------------------------------------- */
/*  AnimatedCounter — Smooth tabular-nums count-up                             */
/* -------------------------------------------------------------------------- */

interface AnimatedCounterProps {
  value: number;
  suffix?: string;
  prefix?: string;
  durationMs?: number;
}

export const AnimatedCounter: React.FC<AnimatedCounterProps> = ({
  value,
  suffix = '',
  prefix = '',
  durationMs = 260,
}) => {
  const prefersReducedMotion = useReducedMotion();
  const [displayValue, setDisplayValue] = useState(prefersReducedMotion ? value : 0);

  useEffect(() => {
    if (prefersReducedMotion || value === 0) {
      setDisplayValue(value);
      return;
    }

    let frameId = 0;
    let start: number | null = null;
    const initial = 0;

    const tick = (now: number) => {
      if (start === null) {
        start = now;
      }
      const raw = durationMs > 0 ? (now - start) / durationMs : 1;
      const progress = Math.min(1, Math.max(0, raw));
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(initial + (value - initial) * eased));
      if (progress < 1) {
        frameId = requestAnimationFrame(tick);
      }
    };

    frameId = requestAnimationFrame(tick);
    const fallbackTimer = window.setTimeout(() => {
      setDisplayValue(value);
    }, durationMs + 60);

    return () => {
      cancelAnimationFrame(frameId);
      clearTimeout(fallbackTimer);
    };
  }, [value, durationMs, prefersReducedMotion]);

  return (
    <span className="tabular-nums">
      {prefix}
      {displayValue}
      {suffix}
    </span>
  );
};

/* -------------------------------------------------------------------------- */
/*  RevealSection / StaggerGrid / StaggerItem                                 */
/* -------------------------------------------------------------------------- */

export const RevealSection: React.FC<{
  children: React.ReactNode;
  className?: string;
  delay?: number;
}> = ({ children, className = '', delay = 0 }) => {
  const prefersReducedMotion = useReducedMotion();

  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 'some' }}
      transition={{ duration: 0.36, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const StaggerGrid: React.FC<{
  children: React.ReactNode;
  className?: string;
  'data-testid'?: string;
}> = ({ children, className = '', 'data-testid': dataTestId }) => {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion) {
    return (
      <div data-testid={dataTestId} className={className}>
        {children}
      </div>
    );
  }

  return (
    <motion.div
      data-testid={dataTestId}
      initial="hidden"
      animate="visible"
      variants={{
        hidden: {},
        visible: {
          transition: { staggerChildren: 0.04 },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

export const StaggerItem: React.FC<{
  children: React.ReactNode;
  className?: string;
}> = ({ children, className = '' }) => {
  const prefersReducedMotion = useReducedMotion();
  if (prefersReducedMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      variants={{
        hidden: { opacity: 0, y: 14 },
        visible: {
          opacity: 1,
          y: 0,
          transition: { duration: 0.38, ease: [0.16, 1, 0.3, 1] },
        },
      }}
      className={className}
    >
      {children}
    </motion.div>
  );
};

/* -------------------------------------------------------------------------- */
/*  PortalLoader — Futuristic orbital loader for ProtectedRoute                */
/* -------------------------------------------------------------------------- */

export const PortalLoader: React.FC<{ label?: string }> = ({
  label = 'Initializing Campus Recovery Matrix...',
}) => (
  <div className="min-h-screen bg-[#07090F] obsidian-grid-bg flex flex-col items-center justify-center p-6 text-slate-200">
    <div className="relative w-20 h-20 flex items-center justify-center mb-4">
      <div className="absolute inset-0 rounded-full border border-indigo-500/25 animate-spin" style={{ animationDuration: '3s' }} />
      <div
        className="absolute inset-2 rounded-full border-t-2 border-r-2 border-[#E2C792]/80 animate-spin"
        style={{ animationDuration: '1.35s' }}
      />
      <div className="w-3 h-3 rounded-full bg-indigo-400 shadow-[0_0_16px_rgba(99,102,241,0.9)]" />
    </div>
    <p className="text-xs font-mono tracking-wider uppercase text-slate-400">{label}</p>
  </div>
);
