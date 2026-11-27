import type { ThemeColors } from '@x10/shared/ui';

import type { EventFormat } from '../model';
import type { EventMetrics } from '../domain/coast';
import type { CoastLens } from '../domain/today';

export interface CoastPalette {
  isDark: boolean;
  skyTop: string;
  skyMid: string;
  horizonBand: string;
  seaDeep: string;
  seaNear: string;
  headlandFar: string;
  headlandNear: string;
  frostCap: string;
  fogColor: string;
  towerBody: string;
  towerBand: string;
  beamCore: string;
  beamHalo: string;
  sightLine: string;
  buoyConsented: string;
  buoyAnonymous: string;
  quayStone: string;
  chestWood: string;
  chestBrass: string;
  focusRing: string;
  labelBg: string;
  labelFg: string;
  formatColors: Record<EventFormat, string>;
  highNoShow: string;
  normalLamp: string;
  brightLamp: string;
}

/**
 * Coastal dusk (dark) and Nordic winter dawn (light) palettes.
 * Built around the cyan accent ramp, deep marine slate, and warm lantern amber — zero red+green pairing.
 */
export function buildCoastPalette(colors: ThemeColors): CoastPalette {
  if (colors.dark) {
    return {
      isDark: true,
      skyTop: '#06101f',
      skyMid: '#0d223c',
      horizonBand: '#355c7d',
      seaDeep: '#071726',
      seaNear: '#0b2236',
      headlandFar: '#102436',
      headlandNear: '#152d40',
      frostCap: '#4c6d87',
      fogColor: '#7ca3bd',
      towerBody: '#dce8f0',
      towerBand: '#1e7b93',
      beamCore: '#ffd98a',
      beamHalo: '#4cc9e0',
      sightLine: '#52d1e6',
      buoyConsented: '#38d3e8',
      buoyAnonymous: '#6e8194',
      quayStone: '#1f3344',
      chestWood: '#5c3c24',
      chestBrass: '#e6b85c',
      focusRing: '#4cc9e0',
      labelBg: 'rgba(7, 19, 32, 0.86)',
      labelFg: '#edf6fa',
      formatColors: {
        in_person: '#38d3e8',
        online: '#a78bfa',
        hybrid: '#f0b85b',
      },
      highNoShow: '#f0a243',
      normalLamp: '#4cc9e0',
      brightLamp: '#ffe08a',
    };
  }

  return {
    isDark: false,
    skyTop: '#1d3c5c',
    skyMid: '#48769b',
    horizonBand: '#d8e7f0',
    seaDeep: '#224b66',
    seaNear: '#2d627f',
    headlandFar: '#466173',
    headlandNear: '#334d5c',
    frostCap: '#dce9f2',
    fogColor: '#e4eff5',
    towerBody: '#f8fbfd',
    towerBand: '#0e7490',
    beamCore: '#f5b841',
    beamHalo: '#0891b2',
    sightLine: '#06b6d4',
    buoyConsented: '#0891b2',
    buoyAnonymous: '#7b8d9c',
    quayStone: '#4b6170',
    chestWood: '#6e492c',
    chestBrass: '#d49a2a',
    focusRing: '#0891b2',
    labelBg: 'rgba(255, 255, 255, 0.92)',
    labelFg: '#0f2230',
    formatColors: {
      in_person: '#0891b2',
      online: '#6d5bd0',
      hybrid: '#c98216',
    },
    highNoShow: '#d97706',
    normalLamp: '#0891b2',
    brightLamp: '#e69d1e',
  };
}

export function lighthouseColorForLens(
  m: EventMetrics,
  lens: CoastLens,
  palette: CoastPalette,
): string {
  switch (lens) {
    case 'attendance':
      if (m.event.attended >= 58) return palette.brightLamp;
      if (m.event.attended >= 46) return palette.normalLamp;
      return palette.buoyAnonymous;
    case 'newcomers':
      if (m.newcomerShare >= 0.2) return palette.brightLamp;
      if (m.newcomerShare >= 0.14) return palette.normalLamp;
      return palette.buoyAnonymous;
    case 'format':
      return m.isHighNoShow ? palette.highNoShow : palette.formatColors[m.event.format];
    case 'retention':
      return palette.sightLine;
    case 'points':
      return palette.buoyConsented;
  }
}

export function normalizedTowerHeight(attended: number): number {
  return Math.max(0.28, Math.min(1, (attended - 20) / 55));
}
