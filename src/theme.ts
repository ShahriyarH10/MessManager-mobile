/**
 * Design tokens — ported from css/01-variables.css.
 * The web app defaults to the dark theme; we follow the device setting and
 * fall back to dark.
 */
import { useColorScheme } from 'react-native';

export type Palette = {
  accent: string;
  accent2: string;
  amber: string;
  accentBg: string;
  amberBg: string;
  green: string;
  greenBg: string;
  red: string;
  redBg: string;
  blue: string;
  blueBg: string;
  purple: string;
  purpleBg: string;

  bg: string;
  bg1: string;
  bg2: string;
  bg3: string;
  bg4: string;
  bg5: string;
  border: string;
  border2: string;
  text: string;
  text2: string;
  text3: string;
};

/*
 * iOS system colours (Human Interface Guidelines). The grouped-background
 * ladder mirrors systemGroupedBackground / secondarySystemGroupedBackground /
 * tertiarySystemFill so cards read as inset-grouped lists.
 */
export const dark: Palette = {
  accent: '#0a84ff',
  accent2: '#409cff',
  accentBg: 'rgba(10,132,255,0.18)',
  amber: '#ff9f0a',
  amberBg: 'rgba(255,159,10,0.18)',
  green: '#30d158',
  greenBg: 'rgba(48,209,88,0.18)',
  red: '#ff453a',
  redBg: 'rgba(255,69,58,0.18)',
  blue: '#64d2ff',
  blueBg: 'rgba(100,210,255,0.16)',
  purple: '#bf5af2',
  purpleBg: 'rgba(191,90,242,0.18)',
  bg: '#000000',
  bg1: '#1c1c1e',
  bg2: '#1c1c1e',
  bg3: '#2c2c2e',
  bg4: '#3a3a3c',
  bg5: '#48484a',
  border: 'rgba(84,84,88,0.65)',
  border2: 'rgba(84,84,88,0.9)',
  text: '#ffffff',
  text2: 'rgba(235,235,245,0.6)',
  text3: 'rgba(235,235,245,0.4)',
};

export const light: Palette = {
  accent: '#007aff',
  accent2: '#0062cc',
  accentBg: 'rgba(0,122,255,0.12)',
  amber: '#ff9500',
  amberBg: 'rgba(255,149,0,0.15)',
  green: '#34c759',
  greenBg: 'rgba(52,199,89,0.15)',
  red: '#ff3b30',
  redBg: 'rgba(255,59,48,0.12)',
  blue: '#32ade6',
  blueBg: 'rgba(50,173,230,0.15)',
  purple: '#af52de',
  purpleBg: 'rgba(175,82,222,0.14)',
  bg: '#f2f2f7',
  bg1: '#f9f9f9',
  bg2: '#ffffff',
  bg3: '#e5e5ea',
  bg4: '#dcdce1',
  bg5: '#d1d1d6',
  border: 'rgba(60,60,67,0.18)',
  border2: 'rgba(60,60,67,0.29)',
  text: '#000000',
  text2: 'rgba(60,60,67,0.6)',
  text3: 'rgba(60,60,67,0.45)',
};

export const radius = 16;
export const radiusSm = 12;

export function useTheme(): { colors: Palette; scheme: 'light' | 'dark' } {
  const scheme = useColorScheme() === 'light' ? 'light' : 'dark';
  return { colors: scheme === 'light' ? light : dark, scheme };
}

/** Avatar colour pairs — ported from PALETTE in js/core/config.js. */
export const AVATAR_PALETTE = [
  { bg: '#1a2a3a', fg: '#5b9bd5' },
  { bg: '#1a2e25', fg: '#4caf82' },
  { bg: '#2e1a1a', fg: '#e05252' },
  { bg: '#2a2218', fg: '#d4a853' },
  { bg: '#251a2e', fg: '#9b7fd4' },
  { bg: '#1e2a2a', fg: '#4cb8b8' },
  { bg: '#2e1f1a', fg: '#d47a4c' },
  { bg: '#1a1a2e', fg: '#7a7dd4' },
  { bg: '#1e2a1e', fg: '#6abf6a' },
  { bg: '#2e2420', fg: '#c49a6c' },
  { bg: '#2a1a24', fg: '#d47aaa' },
  { bg: '#1a2428', fg: '#5bbbd4' },
];

export function avatarCol(idOrIndex: string | number) {
  if (typeof idOrIndex === 'number') return AVATAR_PALETTE[idOrIndex % AVATAR_PALETTE.length];
  let h = 0;
  const s = String(idOrIndex);
  for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0;
  return AVATAR_PALETTE[Math.abs(h) % AVATAR_PALETTE.length];
}
