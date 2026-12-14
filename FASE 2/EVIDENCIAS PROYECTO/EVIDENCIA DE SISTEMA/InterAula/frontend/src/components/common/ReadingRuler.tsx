import { useEffect, useRef } from 'react';
import { useCalmMode } from '../../context/CalmModeContext';

const BAND_HALF_HEIGHT = 28;
const INITIAL_Y = 280;

/**
 * Regla de lectura guiada global y no intrusiva de alto rendimiento (60/120fps).
 * Actualiza únicamente transformaciones GPU (translate3d) dentro de requestAnimationFrame
 * sin disparar re-renders de React ni recalcular layout (height/top) en cada movimiento.
 */
export default function ReadingRuler() {
  const { preferences } = useCalmMode();
  const enabled = Boolean(preferences.readingRuler);
  const intensity = preferences.readingRulerIntensity || 'medium';

  const topShadeRef = useRef<HTMLDivElement | null>(null);
  const bandRef = useRef<HTMLDivElement | null>(null);
  const bottomShadeRef = useRef<HTMLDivElement | null>(null);
  const targetYRef = useRef<number>(280);
  const rafIdRef = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) return;

    const applyPosition = (y: number) => {
      const clampedY = Math.max(BAND_HALF_HEIGHT, Math.min(window.innerHeight - BAND_HALF_HEIGHT, y));
      const topEdge = clampedY - BAND_HALF_HEIGHT;
      const bottomEdge = clampedY + BAND_HALF_HEIGHT;

      if (topShadeRef.current) {
        topShadeRef.current.style.transform = `translate3d(0, calc(-100vh + ${topEdge}px), 0)`;
      }
      if (bandRef.current) {
        bandRef.current.style.transform = `translate3d(0, ${topEdge}px, 0)`;
      }
      if (bottomShadeRef.current) {
        bottomShadeRef.current.style.transform = `translate3d(0, ${bottomEdge}px, 0)`;
      }
    };

    const scheduleFrame = () => {
      if (rafIdRef.current !== null) return;
      rafIdRef.current = window.requestAnimationFrame(() => {
        rafIdRef.current = null;
        applyPosition(targetYRef.current);
      });
    };

    // Posición inicial inmediata sin esperar primer movimiento
    applyPosition(targetYRef.current);

    const handlePointerMove = (e: PointerEvent) => {
      targetYRef.current = e.clientY;
      scheduleFrame();
    };

    const handleFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && typeof target.getBoundingClientRect === 'function') {
        const rect = target.getBoundingClientRect();
        if (rect.height > 0) {
          targetYRef.current = rect.top + rect.height / 2;
          scheduleFrame();
        }
      }
    };

    const handleResize = () => {
      scheduleFrame();
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('focusin', handleFocusIn, { passive: true });
    window.addEventListener('resize', handleResize, { passive: true });

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('focusin', handleFocusIn);
      window.removeEventListener('resize', handleResize);
      if (rafIdRef.current !== null) {
        window.cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, [enabled]);

  if (!enabled) return null;

  const dimAlpha =
    intensity === 'soft' ? 0.14 : intensity === 'strong' ? 0.42 : 0.26;
  const initialTop = Math.max(0, INITIAL_Y - BAND_HALF_HEIGHT);
  const initialBottom = initialTop + BAND_HALF_HEIGHT * 2;

  return (
    <div
      className="ia-reading-ruler-layer"
      aria-hidden="true"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9990,
        pointerEvents: 'none',
        overflow: 'hidden',
        contain: 'strict',
      }}
    >
      <div
        ref={topShadeRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: '100vh',
          backgroundColor: `rgba(15, 23, 42, ${dimAlpha})`,
          pointerEvents: 'none',
          willChange: 'transform',
          transform: `translate3d(0, calc(-100vh + ${initialTop}px), 0)`,
        }}
      />
      <div
        ref={bandRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: `${BAND_HALF_HEIGHT * 2}px`,
          borderTop: '2px solid rgba(59, 130, 246, 0.42)',
          borderBottom: '2px solid rgba(59, 130, 246, 0.42)',
          backgroundColor: 'rgba(255, 251, 235, 0.05)',
          pointerEvents: 'none',
          willChange: 'transform',
          transform: `translate3d(0, ${initialTop}px, 0)`,
        }}
      />
      <div
        ref={bottomShadeRef}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          height: '100vh',
          backgroundColor: `rgba(15, 23, 42, ${dimAlpha})`,
          pointerEvents: 'none',
          willChange: 'transform',
          transform: `translate3d(0, ${initialBottom}px, 0)`,
        }}
      />
    </div>
  );
}
