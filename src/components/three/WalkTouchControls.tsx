import React, { useCallback, useEffect, useRef, useState } from 'react';

export interface TouchMoveVector {
  /** Forward/backward input in [-1, 1] (+1 = forward, -1 = backward) */
  forward: number;
  /** Left/right strafe input in [-1, 1] (+1 = right, -1 = left) */
  strafe: number;
}

interface WalkTouchControlsProps {
  moveRef: React.MutableRefObject<TouchMoveVector>;
  onInputChange: () => void;
}

const MAX_RADIUS_PX = 38;

/**
 * Translucent virtual thumbstick for mobile/tablet Walk Mode navigation.
 * Updates a shared mutable ref with zero React re-renders during drag beyond the knob offset.
 */
export const WalkTouchControls: React.FC<WalkTouchControlsProps> = ({
  moveRef,
  onInputChange,
}) => {
  const baseRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knobOffset, setKnobOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [active, setActive] = useState(false);

  const updateFromClient = useCallback(
    (clientX: number, clientY: number) => {
      const rect = baseRef.current?.getBoundingClientRect();
      if (!rect) return;
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      const rawDx = clientX - cx;
      const rawDy = clientY - cy;
      const dist = Math.hypot(rawDx, rawDy);
      const clamped = Math.min(dist, MAX_RADIUS_PX);
      const nx = dist > 1e-3 ? (rawDx / dist) * clamped : 0;
      const ny = dist > 1e-3 ? (rawDy / dist) * clamped : 0;

      setKnobOffset({ x: nx, y: ny });
      moveRef.current.strafe = nx / MAX_RADIUS_PX;
      moveRef.current.forward = -ny / MAX_RADIUS_PX;
      onInputChange();
    },
    [moveRef, onInputChange],
  );

  const resetStick = useCallback(() => {
    pointerIdRef.current = null;
    setActive(false);
    setKnobOffset({ x: 0, y: 0 });
    moveRef.current.forward = 0;
    moveRef.current.strafe = 0;
  }, [moveRef]);

  // Always clear movement vector if the joystick unmounts while held
  useEffect(() => {
    const move = moveRef.current;
    return () => {
      move.forward = 0;
      move.strafe = 0;
    };
  }, [moveRef]);

  return (
    <div
      className="pointer-events-auto absolute bottom-20 left-4 z-20 flex flex-col items-center gap-1.5 select-none touch-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div
        ref={baseRef}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.preventDefault();
          pointerIdRef.current = e.pointerId;
          setActive(true);
          try {
            e.currentTarget.setPointerCapture(e.pointerId);
          } catch {
            // Ignore capture errors
          }
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          updateFromClient(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          resetStick();
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          resetStick();
        }}
        className={`relative flex h-28 w-28 items-center justify-center rounded-full border backdrop-blur-md transition-colors ${
          active
            ? 'border-[#D97706]/70 bg-[#1C1917]/40 shadow-lg'
            : 'border-[#DFDBD0]/80 bg-[#FCFBF8]/55 shadow-md'
        }`}
        aria-label="Виртуальный джойстик ходьбы"
      >
        {/* Crosshair guide ticks */}
        <span className="pointer-events-none absolute top-2 text-[9px] font-semibold text-[#57534E]/75">
          W
        </span>
        <span className="pointer-events-none absolute bottom-2 text-[9px] font-semibold text-[#57534E]/75">
          S
        </span>
        <span className="pointer-events-none absolute left-2.5 text-[9px] font-semibold text-[#57534E]/75">
          A
        </span>
        <span className="pointer-events-none absolute right-2.5 text-[9px] font-semibold text-[#57534E]/75">
          D
        </span>

        {/* Draggable thumb knob */}
        <div
          className={`pointer-events-none h-11 w-11 rounded-full border-2 shadow-md transition-colors ${
            active
              ? 'border-[#FEF3C7] bg-[#D97706]'
              : 'border-[#FAF8F3] bg-[#27272A]/85'
          }`}
          style={{
            transform: `translate3d(${knobOffset.x}px, ${knobOffset.y}px, 0)`,
          }}
        />
      </div>
      <span className="rounded-md bg-[#1C1917]/65 px-2 py-0.5 text-[10px] font-medium text-[#FAF8F3] backdrop-blur-xs">
        Ходьба · свайп = обзор
      </span>
    </div>
  );
};
