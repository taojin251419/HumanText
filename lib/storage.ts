import type { ApiCallUsage, HistoryRecord, StyleProfile, UsageLedger } from './types';

const KEYS = {
  HISTORY: 'humantext_history_v1',
  STYLES: 'humantext_styles_v1',
  USAGE: 'humantext_usage_v1',
  THEME: 'humantext_theme_v1',
  DRAFT: 'humantext_draft_v1',
} as const;

export const EMPTY_USAGE_LEDGER: UsageLedger = {
  totalCalls: 0,
  totalInputTokens: 0,
  totalOutputTokens: 0,
  totalTokens: 0,
  estimatedCostUsd: 0,
  estimatedCostCny: 0,
  lastUpdatedAt: null,
  recentEvents: [],
};

function isBrowser(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function safeReadJson<T>(key: string, fallback: T): T {
  if (!isBrowser()) return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function safeWriteJson<T>(key: string, value: T): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function loadHistory(): HistoryRecord[] {
  const data = safeReadJson<HistoryRecord[]>(KEYS.HISTORY, []);
  return Array.isArray(data) ? data : [];
}

export function saveHistory(records: HistoryRecord[]): void {
  safeWriteJson(KEYS.HISTORY, records.slice(0, 50));
}

export function loadStyleProfiles(): StyleProfile[] {
  const data = safeReadJson<StyleProfile[]>(KEYS.STYLES, []);
  return Array.isArray(data) ? data : [];
}

export function saveStyleProfiles(profiles: StyleProfile[]): void {
  safeWriteJson(KEYS.STYLES, profiles.slice(0, 30));
}

export function loadUsageLedger(): UsageLedger {
  const data = safeReadJson<Partial<UsageLedger>>(KEYS.USAGE, EMPTY_USAGE_LEDGER);
  if (!data || typeof data.totalCalls !== 'number') return EMPTY_USAGE_LEDGER;
  return {
    totalCalls: data.totalCalls ?? 0,
    totalInputTokens: data.totalInputTokens ?? 0,
    totalOutputTokens: data.totalOutputTokens ?? 0,
    totalTokens: data.totalTokens ?? 0,
    estimatedCostUsd: data.estimatedCostUsd ?? 0,
    estimatedCostCny: data.estimatedCostCny ?? 0,
    lastUpdatedAt: data.lastUpdatedAt ?? null,
    recentEvents: Array.isArray(data.recentEvents) ? data.recentEvents : [],
  };
}

export function recordUsageEvent(
  action: 'diagnose' | 'optimize' | 'style_extract' | 'connection_test',
  usage: ApiCallUsage
): UsageLedger {
  const current = loadUsageLedger();
  const next: UsageLedger = {
    totalCalls: current.totalCalls + usage.calls,
    totalInputTokens: current.totalInputTokens + usage.inputTokens,
    totalOutputTokens: current.totalOutputTokens + usage.outputTokens,
    totalTokens: current.totalTokens + usage.totalTokens,
    estimatedCostUsd: Number(
      (current.estimatedCostUsd + (usage.estimatedCostUsd ?? 0)).toFixed(6)
    ),
    estimatedCostCny: Number(
      (current.estimatedCostCny + (usage.estimatedCostCny ?? 0)).toFixed(5)
    ),
    lastUpdatedAt: new Date().toISOString(),
    recentEvents: [
      {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        timestamp: new Date().toISOString(),
        action,
        model: usage.model,
        calls: usage.calls,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        totalTokens: usage.totalTokens,
        estimatedCostUsd: usage.estimatedCostUsd ?? 0,
        estimatedCostCny: usage.estimatedCostCny ?? 0,
      },
      ...current.recentEvents,
    ].slice(0, 40),
  };
  safeWriteJson(KEYS.USAGE, next);
  return next;
}

export function loadThemePreference(): 'light' | 'dark' {
  if (!isBrowser()) return 'light';
  const stored = window.localStorage.getItem(KEYS.THEME);
  return stored === 'dark' ? 'dark' : 'light';
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEYS.THEME, theme);
  } catch {
    // ignore
  }
}

export function loadDraftText(): string {
  if (!isBrowser()) return '';
  return window.localStorage.getItem(KEYS.DRAFT) ?? '';
}

export function saveDraftText(text: string): void {
  if (!isBrowser()) return;
  try {
    if (!text) {
      window.localStorage.removeItem(KEYS.DRAFT);
    } else {
      window.localStorage.setItem(KEYS.DRAFT, text);
    }
  } catch {
    // ignore
  }
}

export function clearAllLocalData(): void {
  if (!isBrowser()) return;
  for (const key of Object.values(KEYS)) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // ignore
    }
  }
}
