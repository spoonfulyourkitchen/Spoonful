import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo } from 'react-native';
import { applyTheme, getThemeId, themeById } from '../theme';

/**
 * Ink-wipe theme change (~1.4 s).
 */

const INK_MS = 1400;
const CLEAR_MARGIN = 140;

type InkRequest = { key: number; targetId: string; x: number; y: number };

let listener: ((req: InkRequest) => void) | null = null;
let seq = 0;

export function startThemeInk(themeId: string, origin: { x: number; y: number }) {
  if (getThemeId() === themeId) return;
  if (!listener) {
    applyTheme(themeId);
    return;
  }
  seq += 1;
  listener({ key: seq, targetId: themeId, x: origin.x, y: origin.y });
}

export function ThemeInkHost() {
  return null;
}
