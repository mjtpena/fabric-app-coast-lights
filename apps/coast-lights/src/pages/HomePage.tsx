import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HelpCircle, Minus, Plus, RotateCcw, RotateCw } from 'lucide-react';
import { AppShell, useApp } from '@x10/shared/runtime';
import { useAsync, usePolling } from '@x10/shared/lib';
import {
  Dialog,
  IconButton,
  Kbd,
  Legend,
  LensBar,
  StageMessage,
  StagePage,
  TodayPanel,
  ViewAsSwitch,
  ViewToggle,
  supportsWebGL,
  useHotkeys,
  useIsDesktop,
  useReducedMotion,
  useThemeColors,
  type LegendItem,
  type LensOption,
} from '@x10/shared/ui';

import { CoastInspector } from '../coast/CoastInspector';
import { CoastList } from '../coast/CoastList';
import type { CoastlineApi } from '../coast/CoastlineCanvas';
import { CoastlineSvg } from '../coast/CoastlineSvg';
import { buildCoastPalette } from '../coast/theme';
import { loadCoastSnapshot } from '../domain/coast';
import {
  buildTodayItems,
  type CoastLens,
  type CoastRole,
  type CoastTodayItem,
} from '../domain/today';
import type { Schema } from '../model';

const CoastlineCanvas = lazy(() => import('../coast/CoastlineCanvas'));

const LENSES: LensOption<CoastLens>[] = [
  { value: 'attendance', label: 'Attended', description: 'Lighthouse height and lamp tier by total attendance' },
  { value: 'newcomers', label: 'New', description: 'Lantern beam intensity by newcomer share' },
  { value: 'format', label: 'Format', description: 'In-person, online, hybrid, and high no-show alerts' },
  { value: 'retention', label: 'Retention', description: 'Sight-lines between lighthouses with shared attendees' },
  { value: 'points', label: 'Points', description: 'Offshore contributor buoys scaled by weighted points' },
];

const ROLES: { value: CoastRole; label: string }[] = [
  { value: 'keeper', label: 'Keeper' },
  { value: 'organiser', label: 'Organiser' },
];

export function HomePage() {
  const { store, me } = useApp<Schema>();
  const colors = useThemeColors();
  const palette = useMemo(() => buildCoastPalette(colors), [colors]);
  const reduced = useReducedMotion();
  const isDesktop = useIsDesktop();

  const [view, setView] = useState<'stage' | 'list'>('stage');
  const [lens, setLens] = useState<CoastLens>('attendance');
  const [role, setRole] = useState<CoastRole>(me.isAdmin ? 'keeper' : 'organiser');
  const [focusEventId, setFocusEventId] = useState<string | null>(null);
  const [focusCapsule, setFocusCapsule] = useState(false);
  const [sideOpen, setSideOpen] = useState(true);
  const [webglFailed, setWebglFailed] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  const apiRef = useRef<CoastlineApi | null>(null);

  useEffect(() => {
    setRole(me.isAdmin ? 'keeper' : 'organiser');
  }, [me.isAdmin]);

  const loader = useCallback(() => loadCoastSnapshot(store), [store]);
  const state = useAsync(loader, [loader]);
  usePolling(state.reload, 5000);

  const snapshot = state.data ?? null;
  const effectiveRole: CoastRole = me.isAdmin ? role : 'organiser';

  const today = useMemo(
    () => (snapshot ? buildTodayItems(snapshot, effectiveRole) : []),
    [snapshot, effectiveRole],
  );

  const focusedMetric = useMemo(
    () =>
      snapshot && focusEventId
        ? snapshot.eventMetrics.find((m) => m.event.id === focusEventId) ?? null
        : null,
    [snapshot, focusEventId],
  );

  const use3D = supportsWebGL() && !webglFailed;

  const clearFocus = useCallback(() => {
    setFocusEventId(null);
    setFocusCapsule(false);
    apiRef.current?.resetView();
  }, []);

  useHotkeys({
    escape: () => {
      if (shortcutsOpen) setShortcutsOpen(false);
      else clearFocus();
    },
    'shift+?': () => setShortcutsOpen((o) => !o),
  });

  const legendItems = useMemo<LegendItem[]>(() => {
    switch (lens) {
      case 'attendance':
        return [
          { label: '58+ attended (tall beacon)', color: palette.brightLamp, shape: 'dot' },
          { label: '46–57 attended', color: palette.normalLamp, shape: 'dot' },
          { label: '< 46 attended', color: palette.buoyAnonymous, shape: 'dot' },
          { label: 'Quiet month fog bank', color: palette.fogColor, shape: 'square' },
        ];
      case 'newcomers':
        return [
          { label: '≥ 20% newcomers (bright beam)', color: palette.brightLamp, shape: 'dot' },
          { label: '14–19% newcomers', color: palette.normalLamp, shape: 'dot' },
          { label: '< 14% newcomers', color: palette.buoyAnonymous, shape: 'dot' },
        ];
      case 'format':
        return [
          { label: 'In person', color: palette.formatColors.in_person, shape: 'dot' },
          { label: 'Online', color: palette.formatColors.online, shape: 'dot' },
          { label: 'Hybrid', color: palette.formatColors.hybrid, shape: 'dot' },
          { label: 'High no-show (+10 pts)', color: palette.highNoShow, shape: 'ring' },
        ];
      case 'retention':
        return [
          { label: 'Sight-line (shared attendees)', color: palette.sightLine, shape: 'line' },
          { label: 'Quiet month fog', color: palette.fogColor, shape: 'square' },
        ];
      case 'points':
        return [
          { label: 'Consented contributor buoy', color: palette.buoyConsented, shape: 'dot' },
          { label: 'Anonymous contributor buoy', color: palette.buoyAnonymous, shape: 'dot' },
        ];
    }
  }, [lens, palette]);

  const handleTodaySelect = (item: CoastTodayItem) => {
    setLens(item.targetLens);
    if (item.focusCapsule) {
      setFocusEventId(null);
      setFocusCapsule(true);
    } else {
      setFocusCapsule(false);
      setFocusEventId(item.focusEventId);
    }
    if (view === 'list') setView('stage');
  };

  const metaText = snapshot
    ? `${snapshot.events.length} lighthouses · ${snapshot.totalAttended.toLocaleString()} attendances · ${snapshot.retention.overall.display} H1→H2 retention · bus factor ${snapshot.concentration.busFactor}`
    : 'Charting the coastline…';

  const stageBg = `linear-gradient(180deg, ${palette.skyTop} 0%, ${palette.skyMid} 48%, ${palette.horizonBand} 64%, ${palette.seaDeep} 76%, ${palette.seaNear} 100%)`;

  const stageNode =
    state.loading && !snapshot ? (
      <StageMessage title="Charting the coastline…">
        Loading events, attendance overlaps, contribution buoys, and the Keeper&apos;s chest.
      </StageMessage>
    ) : state.error ? (
      <StageMessage title="Unable to load Coast Lights">{state.error.message}</StageMessage>
    ) : !snapshot ? null : (
      <div className="relative h-full w-full">
        {use3D ? (
          <Suspense
            fallback={
              <CoastlineSvg
                snapshot={snapshot}
                lens={lens}
                focusEventId={focusEventId}
                focusCapsule={focusCapsule}
                reduced={reduced}
                label="Lit coastline showing community events as lighthouses, retention sight-lines, and contributor buoys"
                onPickEvent={(id) => {
                  setFocusCapsule(false);
                  setFocusEventId(id);
                }}
                onPickCapsule={() => {
                  setFocusEventId(null);
                  setFocusCapsule(true);
                }}
              />
            }
          >
            <CoastlineCanvas
              snapshot={snapshot}
              lens={lens}
              focusEventId={focusEventId}
              focusCapsule={focusCapsule}
              shiftPx={isDesktop && sideOpen ? 312 : 0}
              reduced={reduced}
              label="Lit coastline showing community events as lighthouses, retention sight-lines, and contributor buoys"
              onPickEvent={(id) => {
                setFocusCapsule(false);
                setFocusEventId(id);
              }}
              onPickCapsule={() => {
                setFocusEventId(null);
                setFocusCapsule(true);
              }}
              onError={() => setWebglFailed(true)}
              apiRef={apiRef}
            />
          </Suspense>
        ) : (
          <CoastlineSvg
            snapshot={snapshot}
            lens={lens}
            focusEventId={focusEventId}
            focusCapsule={focusCapsule}
            reduced={reduced}
            label="Lit coastline showing community events as lighthouses, retention sight-lines, and contributor buoys"
            onPickEvent={(id) => {
              setFocusCapsule(false);
              setFocusEventId(id);
            }}
            onPickCapsule={() => {
              setFocusEventId(null);
              setFocusCapsule(true);
            }}
          />
        )}

        {(focusedMetric || focusCapsule) && (
          <div className="pointer-events-auto absolute left-4 top-28 z-20 sm:left-6 sm:top-32">
            <CoastInspector
              metric={focusedMetric}
              capsuleFocused={focusCapsule}
              snapshot={snapshot}
              onClose={clearFocus}
            />
          </div>
        )}
      </div>
    );

  return (
    <AppShell immersive>
      <StagePage
        label="Lit coastline stage"
        view={view}
        background={stageBg}
        title="The lit coastline"
        meta={metaText}
        breadcrumb={
          focusedMetric
            ? [
                { label: 'Coastline', onClick: clearFocus },
                { label: focusedMetric.event.on.slice(0, 7) },
                { label: focusedMetric.event.title },
              ]
            : focusCapsule
              ? [{ label: 'Coastline', onClick: clearFocus }, { label: "Keeper's chest" }]
              : [{ label: 'Coastline', onClick: clearFocus }, { label: 'West → East (Jan–Dec)' }]
        }
        topRight={
          <div className="flex items-center gap-1.5">
            {view === 'stage' && use3D && isDesktop && (
              <div className="flex items-center gap-0.5 rounded-lg border border-line bg-surface/80 p-0.5 backdrop-blur-md">
                <IconButton label="Zoom in" icon={<Plus size={14} />} size="sm" onClick={() => apiRef.current?.zoom(0.85)} />
                <IconButton label="Zoom out" icon={<Minus size={14} />} size="sm" onClick={() => apiRef.current?.zoom(1.18)} />
                <IconButton label="Rotate left" icon={<RotateCcw size={14} />} size="sm" onClick={() => apiRef.current?.rotateBy(-0.24)} />
                <IconButton label="Rotate right" icon={<RotateCw size={14} />} size="sm" onClick={() => apiRef.current?.rotateBy(0.24)} />
              </div>
            )}
            <IconButton
              label="Keyboard shortcuts"
              icon={<HelpCircle size={15} />}
              size="sm"
              variant="secondary"
              onClick={() => setShortcutsOpen(true)}
            />
            <ViewToggle
              value={view}
              onChange={setView}
              stageLabel="Coast"
              listLabel="List"
              glass={view === 'stage'}
            />
          </div>
        }
        lenses={<LensBar lenses={LENSES} value={lens} onChange={setLens} />}
        legend={<Legend title="Coast key" items={legendItems} collapsible />}
        bottomRight={
          me.isAdmin ? <ViewAsSwitch options={ROLES} value={role} onChange={setRole} /> : undefined
        }
        side={
          <TodayPanel
            bare
            items={today}
            activeId={
              focusCapsule
                ? 'capsule-slots'
                : focusEventId
                  ? today.find((t) => t.focusEventId === focusEventId)?.id ?? null
                  : null
            }
            onSelect={(it) => handleTodaySelect(it as CoastTodayItem)}
          />
        }
        sideTitle="Today"
        sideCount={today.length}
        sideOpen={sideOpen}
        onSideOpenChange={setSideOpen}
        stage={stageNode}
        list={
          snapshot ? (
            <CoastList
              metrics={snapshot.eventMetrics}
              focusEventId={focusEventId}
              onSelect={(id) => {
                setFocusCapsule(false);
                setFocusEventId(id);
                setView('stage');
              }}
            />
          ) : null
        }
      />

      <Dialog open={shortcutsOpen} onClose={() => setShortcutsOpen(false)} title="Keyboard shortcuts">
        <div className="space-y-2 text-sm">
          <div className="flex items-center justify-between py-1">
            <span className="text-muted">Switch lens (Attendance, Newcomers, Format, Retention, Points)</span>
            <span className="flex gap-1"><Kbd>1</Kbd>–<Kbd>5</Kbd></span>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-muted">Cycle View as (Keeper / Organiser / Viewer)</span>
            <Kbd>V</Kbd>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-muted">Clear focus &amp; reset sea camera</span>
            <Kbd>Esc</Kbd>
          </div>
          <div className="flex items-center justify-between py-1">
            <span className="text-muted">Show shortcuts</span>
            <Kbd>?</Kbd>
          </div>
        </div>
      </Dialog>
    </AppShell>
  );
}
