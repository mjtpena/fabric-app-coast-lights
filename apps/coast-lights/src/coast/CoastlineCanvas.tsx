/** Default export so Three.js is lazy-loaded into a separate chunk. */
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { useThemeColors } from '@x10/shared/ui';

import type { CoastSnapshot } from '../domain/coast';
import type { CoastLens } from '../domain/today';
import { CoastlineScene } from './CoastlineScene';
import { buildCoastPalette } from './theme';

export interface CoastlineApi {
  zoom(factor: number): void;
  rotateBy(rad: number): void;
  resetView(): void;
}

export interface CoastlineCanvasProps {
  snapshot: CoastSnapshot;
  lens: CoastLens;
  focusEventId: string | null;
  focusCapsule: boolean;
  shiftPx: number;
  reduced: boolean;
  label: string;
  onPickEvent(eventId: string | null): void;
  onPickCapsule(): void;
  onError(message: string): void;
  apiRef?: Ref<CoastlineApi | null>;
}

export default function CoastlineCanvas({
  snapshot,
  lens,
  focusEventId,
  focusCapsule,
  shiftPx,
  reduced,
  label,
  onPickEvent,
  onPickCapsule,
  onError,
  apiRef,
}: CoastlineCanvasProps) {
  const host = useRef<HTMLDivElement>(null);
  const scene = useRef<CoastlineScene | null>(null);
  const [ready, setReady] = useState(false);
  const colors = useThemeColors();

  const pickEventRef = useRef(onPickEvent);
  pickEventRef.current = onPickEvent;
  const pickCapRef = useRef(onPickCapsule);
  pickCapRef.current = onPickCapsule;
  const errRef = useRef(onError);
  errRef.current = onError;

  useEffect(() => {
    const s = new CoastlineScene(host.current!, {
      onPickEvent: (id) => pickEventRef.current(id),
      onPickCapsule: () => pickCapRef.current(),
      onReady: () => setReady(true),
      onError: (msg) => errRef.current(msg),
    });
    scene.current = s;
    return () => {
      s.dispose();
      scene.current = null;
    };
  }, []);

  useEffect(() => {
    scene.current?.setTheme(buildCoastPalette(colors));
  }, [colors]);

  useEffect(() => {
    scene.current?.setData(snapshot, lens);
  }, [snapshot, lens]);

  useEffect(() => {
    scene.current?.setFocus(focusEventId, focusCapsule);
  }, [focusEventId, focusCapsule]);

  useEffect(() => {
    scene.current?.setShift(shiftPx);
  }, [shiftPx]);

  useEffect(() => {
    scene.current?.setReduced(reduced);
  }, [reduced]);

  useImperativeHandle(
    apiRef,
    () => ({
      zoom: (f: number) => scene.current?.zoom(f),
      rotateBy: (rad: number) => scene.current?.rotateBy(rad),
      resetView: () => scene.current?.resetView(),
    }),
    [],
  );

  return (
    <div
      ref={host}
      role="group"
      aria-label={label}
      className="absolute inset-0 overflow-hidden"
      data-testid="coastline-canvas"
      data-renderer="webgl"
      data-ready={ready ? 'true' : 'false'}
    />
  );
}
