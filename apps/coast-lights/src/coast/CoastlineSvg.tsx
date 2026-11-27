import { useMemo } from 'react';
import { useThemeColors } from '@x10/shared/ui';

import type { CoastSnapshot } from '../domain/coast';
import type { CoastLens } from '../domain/today';
import {
  buildCoastPalette,
  lighthouseColorForLens,
  normalizedTowerHeight,
} from './theme';

export interface CoastlineSvgProps {
  snapshot: CoastSnapshot;
  lens: CoastLens;
  focusEventId: string | null;
  focusCapsule: boolean;
  reduced: boolean;
  label: string;
  onPickEvent(eventId: string | null): void;
  onPickCapsule(): void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function CoastlineSvg({
  snapshot,
  lens,
  focusEventId,
  focusCapsule,
  label,
  onPickEvent,
  onPickCapsule,
}: CoastlineSvgProps) {
  const colors = useThemeColors();
  const palette = useMemo(() => buildCoastPalette(colors), [colors]);

  const W = 1120;
  const H = 620;
  const shoreY = 390;
  const padX = 72;
  const usableW = W - padX * 2;

  const dateToX = (iso: string) => {
    const m = Number(iso.slice(5, 7)) - 1;
    const d = Number(iso.slice(8, 10)) - 1;
    return padX + ((m + d / 31) / 12) * usableW;
  };

  const monthToX = (m: number) => padX + ((m + 0.5) / 12) * usableW;

  const lighthouseCoords = useMemo(() => {
    const map = new Map<string, { x: number; topY: number; baseY: number; h: number }>();
    for (const m of snapshot.eventMetrics) {
      const x = dateToX(m.event.on);
      const h = 42 + normalizedTowerHeight(m.event.attended) * 76;
      const baseY = shoreY - 6 + Math.sin(x * 0.015) * 8;
      map.set(m.event.id, { x, topY: baseY - h, baseY, h });
    }
    return map;
  }, [snapshot.eventMetrics]);

  const buoys = snapshot.contributors.slice(0, 32);
  const maxPts = Math.max(1, buoys[0]?.totalPoints ?? 1);
  const capsuleOpened = snapshot.capsule?.status === 'opened';

  return (
    <div
      className="flex h-full w-[calc(100%-var(--side-w,0px))] items-center justify-center overflow-hidden"
      data-testid="coastline-svg"
      data-renderer="svg"
    >
      <svg
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={label}
        className="h-full w-full max-w-[1280px] select-none"
        preserveAspectRatio="xMidYMid slice"
        onClick={(e) => {
          if (e.target === e.currentTarget) onPickEvent(null);
        }}
      >
        <defs>
          <linearGradient id="cl-sky" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.skyTop} />
            <stop offset="56%" stopColor={palette.skyMid} />
            <stop offset="100%" stopColor={palette.horizonBand} />
          </linearGradient>
          <linearGradient id="cl-sea" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={palette.seaDeep} />
            <stop offset="100%" stopColor={palette.seaNear} />
          </linearGradient>
          <radialGradient id="cl-fog" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={palette.fogColor} stopOpacity={palette.isDark ? 0.34 : 0.55} />
            <stop offset="100%" stopColor={palette.fogColor} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Sky & dusk horizon */}
        <rect x="0" y="0" width={W} height={shoreY + 20} fill="url(#cl-sky)" />

        {/* Distant headlands */}
        <path
          d={`M0 ${shoreY} Q160 ${shoreY - 82} 310 ${shoreY - 26} T640 ${shoreY - 58} T940 ${shoreY - 34} L${W} ${shoreY - 48} L${W} ${shoreY + 20} L0 ${shoreY + 20} Z`}
          fill={palette.headlandFar}
          opacity="0.72"
        />

        {/* Near rocky shore */}
        <path
          d={`M0 ${shoreY + 8} Q120 ${shoreY - 22} 250 ${shoreY - 6} T540 ${shoreY - 14} T840 ${shoreY - 8} T${W} ${shoreY - 12} L${W} ${shoreY + 24} L0 ${shoreY + 24} Z`}
          fill={palette.headlandNear}
        />

        {/* Sea */}
        <rect x="0" y={shoreY + 10} width={W} height={H - shoreY} fill="url(#cl-sea)" />

        {/* Subtle sea swell lines */}
        {[430, 468, 512, 558].map((y, idx) => (
          <path
            key={y}
            d={`M0 ${y} Q280 ${y - 6 + idx * 2} 560 ${y + 4} T${W} ${y - 3}`}
            fill="none"
            stroke={palette.horizonBand}
            strokeOpacity={palette.isDark ? 0.12 : 0.2}
            strokeWidth="1.2"
          />
        ))}

        {/* Fog banks over quiet months (months with 0 events) */}
        {snapshot.fogMonths.map((mIdx) => {
          const fx = monthToX(mIdx);
          return (
            <g key={`fog-${mIdx}`} aria-label={`Fog bank over ${MONTHS[mIdx]}`}>
              <ellipse cx={fx} cy={shoreY - 18} rx="58" ry="28" fill="url(#cl-fog)" />
              <text
                x={fx}
                y={shoreY - 22}
                textAnchor="middle"
                fontSize="10"
                fill={palette.labelFg}
                opacity="0.7"
              >
                {MONTHS[mIdx]} fog
              </text>
            </g>
          );
        })}

        {/* Retention sight-lines joining lighthouses that shared attendees */}
        {snapshot.overlaps.map((link) => {
          const a = lighthouseCoords.get(link.fromEventId);
          const b = lighthouseCoords.get(link.toEventId);
          if (!a || !b) return null;
          const midX = (a.x + b.x) / 2;
          const midY = Math.min(a.topY, b.topY) - 18 - Math.min(34, link.sharedCount * 1.4);
          const strokeW = Math.min(3.2, 0.7 + link.sharedCount * 0.09);
          const opacity = lens === 'retention' ? 0.82 : 0.32;
          return (
            <path
              key={`${link.fromEventId}-${link.toEventId}`}
              d={`M ${a.x} ${a.topY} Q ${midX} ${midY} ${b.x} ${b.topY}`}
              fill="none"
              stroke={palette.sightLine}
              strokeWidth={strokeW}
              strokeOpacity={opacity}
            />
          );
        })}

        {/* Lighthouses (events west to east) */}
        {snapshot.eventMetrics.map((m) => {
          const pos = lighthouseCoords.get(m.event.id);
          if (!pos) return null;
          const lampColor = lighthouseColorForLens(m, lens, palette);
          const selected = focusEventId === m.event.id;
          const beamSpan = 34 + m.newcomerShare * 95;
          const beamOpacity = Math.min(0.45, 0.14 + m.newcomerShare * 0.9);
          return (
            <g
              key={m.event.id}
              role="button"
              tabIndex={0}
              aria-label={`${m.event.title}: ${m.event.attended} attended, ${m.event.newcomers} newcomers`}
              className="cursor-pointer focus:outline-none"
              onClick={(e) => {
                e.stopPropagation();
                onPickEvent(m.event.id);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  onPickEvent(m.event.id);
                }
              }}
            >
              {/* Lamp beams */}
              <polygon
                points={`${pos.x},${pos.topY} ${pos.x - beamSpan},${pos.topY - 14} ${pos.x - beamSpan},${pos.topY + 10}`}
                fill={lampColor}
                fillOpacity={beamOpacity}
              />
              <polygon
                points={`${pos.x},${pos.topY} ${pos.x + beamSpan},${pos.topY - 10} ${pos.x + beamSpan},${pos.topY + 14}`}
                fill={lampColor}
                fillOpacity={beamOpacity}
              />
              {/* Water reflection */}
              <line
                x1={pos.x}
                y1={shoreY + 14}
                x2={pos.x}
                y2={shoreY + 18 + pos.h * 0.45}
                stroke={lampColor}
                strokeWidth={selected ? 4 : 2}
                strokeOpacity={selected ? 0.6 : 0.25}
              />
              {/* Tower */}
              <polygon
                points={`${pos.x - 5},${pos.baseY} ${pos.x + 5},${pos.baseY} ${pos.x + 3},${pos.topY + 6} ${pos.x - 3},${pos.topY + 6}`}
                fill={palette.towerBody}
              />
              {/* Color band */}
              <rect
                x={pos.x - 4}
                y={pos.baseY - pos.h * 0.55}
                width="8"
                height="8"
                fill={lampColor}
              />
              {/* Lantern */}
              <circle cx={pos.x} cy={pos.topY + 2} r={selected ? 6.5 : 4.5} fill={lampColor} />
              {selected && (
                <circle
                  cx={pos.x}
                  cy={pos.topY + 2}
                  r="11"
                  fill="none"
                  stroke={palette.focusRing}
                  strokeWidth="2"
                />
              )}
            </g>
          );
        })}

        {/* Offshore contributor buoys */}
        {buoys.map((c, idx) => {
          const bx = padX + 20 + ((idx + 0.5) / Math.max(1, buoys.length)) * (usableW - 140);
          const by = shoreY + 62 + ((idx * 37) % 5) * 20;
          const r = 3.2 + (c.totalPoints / maxPts) * (lens === 'points' ? 6.5 : 4.2);
          return (
            <circle
              key={c.memberKey}
              cx={bx}
              cy={by}
              r={r}
              fill={c.namedOk ? palette.buoyConsented : palette.buoyAnonymous}
              fillOpacity={c.namedOk ? 0.9 : 0.6}
              stroke={palette.towerBody}
              strokeOpacity="0.35"
              strokeWidth="0.8"
            >
              <title>{`${c.displayName}: ${c.totalPoints.toFixed(1)} pts`}</title>
            </circle>
          );
        })}

        {/* Keeper's chest on the foreground stone quay */}
        <g
          role="button"
          tabIndex={0}
          aria-label="Keeper's time capsule chest"
          className="cursor-pointer focus:outline-none"
          onClick={(e) => {
            e.stopPropagation();
            onPickCapsule();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              onPickCapsule();
            }
          }}
        >
          <rect x={W - 182} y={shoreY + 76} width="118" height="30" rx="4" fill={palette.quayStone} />
          <rect
            x={W - 146}
            y={shoreY + 52}
            width="46"
            height="26"
            rx="3"
            fill={palette.chestWood}
            stroke={focusCapsule ? palette.focusRing : palette.chestBrass}
            strokeWidth={focusCapsule ? 2.5 : 1.5}
          />
          <rect
            x={W - 148}
            y={capsuleOpened ? shoreY + 38 : shoreY + 46}
            width="50"
            height="9"
            rx="2"
            fill={palette.chestBrass}
          />
          <text
            x={W - 123}
            y={shoreY + 96}
            textAnchor="middle"
            fontSize="10"
            fill={palette.labelFg}
          >
            {snapshot.capsule?.status === 'sealed' ? 'Sealed chest' : capsuleOpened ? 'Opened chest' : 'Draft chest'}
          </text>
        </g>

        {/* Month axis labels along the shoreline */}
        {MONTHS.map((labelText, idx) => (
          <text
            key={labelText}
            x={monthToX(idx)}
            y={shoreY + 26}
            textAnchor="middle"
            fontSize="10"
            fill={palette.labelFg}
            opacity="0.72"
          >
            {labelText}
          </text>
        ))}
      </svg>
    </div>
  );
}
