// GENERATED FROM unified-memory-core — DO NOT EDIT DIRECTLY.
// Source: unified-memory-core/src/session/state.ts
// Run `npm run sync` in unified-memory-core to update.

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEFAULT_CONFIG,
  type DiagnosticEvent,
  type LocalePreference,
  type SessionState,
  type UnifiedMemoryConfig,
  type WorkspaceExternalTrustConfig,
} from '../types.js';
import { atomicWriteFile } from '../claude/memory.js';
import { canonicalizeFsPath, expandHome } from '../claude/paths.js';
import { getWorkspaceExternalTrust, sanitizeExternalRuleTrust } from '../claude/trust.js';

export { getWorkspaceExternalTrust };

const MAX_DIAGNOSTIC_LINES = 300;
const STALE_SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_DATA_DIR_ENV_VARS: readonly string[] = [
  'UNIFIED_MEMORY_DATA_DIR',
  'PLUGIN_DATA',
] as const;

function normalizeConfigLocalePreference(raw: unknown): LocalePreference {
  if (typeof raw !== 'string') return 'auto';
  const cleaned = raw.trim().split('.')[0]?.split('@')[0]?.trim().toLowerCase() ?? '';
  if (!cleaned || cleaned === 'auto') return 'auto';
  if (cleaned === 'zh' || cleaned.startsWith('zh-') || cleaned.startsWith('zh_')) return 'zh';
  if (cleaned === 'en' || cleaned.startsWith('en-') || cleaned.startsWith('en_')) return 'en';
  return 'auto';
}

export interface ResolvePluginDataDirOptions {
  /** Highest-priority explicit data directory (e.g. from host config or host storage helper). */
  explicitDataDir?: string;
  /** Ordered env var names checked when `explicitDataDir` is unset. Defaults to `['UNIFIED_MEMORY_DATA_DIR', 'PLUGIN_DATA']`. */
  envVars?: readonly string[];
  /** Host-specific default directory when neither explicit path nor env var is set. */
  defaultDir?: string;
  /** Fallback directory name under `os.tmpdir()` if preferred dir is unwritable. Defaults to `'unified-memory'`. */
  fallbackDirName?: string;
}

/**
 * Resolves the persistent plugin data directory for `config.json`, `sessions/`,
 * and `diagnostics.jsonl`.
 * Precedence:
 * 1. Explicit `explicitDataDir` argument
 * 2. First non-empty env var in `envVars` (defaults to `UNIFIED_MEMORY_DATA_DIR`, then `PLUGIN_DATA`)
 * 3. `defaultDir` (defaults to `~/.unified-memory`)
 * 4. Fallback `os.tmpdir()/<fallbackDirName>` if preferred dir is unwritable
 */
export function resolvePluginDataDir(
  env: NodeJS.ProcessEnv = process.env,
  options?: string | ResolvePluginDataDirOptions,
): string {
  const opts: ResolvePluginDataDirOptions =
    typeof options === 'string' ? { explicitDataDir: options } : (options ?? {});
  const envVars = opts.envVars ?? DEFAULT_DATA_DIR_ENV_VARS;

  let envDir = '';
  for (const key of envVars) {
    const raw = env[key]?.trim();
    if (raw) {
      envDir = expandHome(raw);
      break;
    }
  }

  const preferred =
    (opts.explicitDataDir?.trim() ? expandHome(opts.explicitDataDir.trim()) : '') ||
    envDir ||
    (opts.defaultDir?.trim()
      ? expandHome(opts.defaultDir.trim())
      : path.join(os.homedir(), '.unified-memory'));

  try {
    fs.mkdirSync(preferred, { recursive: true });
    return preferred;
  } catch {
    const fallbackName = opts.fallbackDirName?.trim() || 'unified-memory';
    const fallback = path.join(os.tmpdir(), fallbackName);
    fs.mkdirSync(fallback, { recursive: true });
    return fallback;
  }
}

export function loadPluginConfig(dataDir: string = resolvePluginDataDir()): UnifiedMemoryConfig {
  const cfgPath = path.join(dataDir, 'config.json');
  if (!fs.existsSync(cfgPath)) {
    return { ...DEFAULT_CONFIG, externalRuleTrust: {} };
  }
  try {
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<UnifiedMemoryConfig>;
    return {
      locale: normalizeConfigLocalePreference(raw.locale),
      injectCodexSummaryOnStart:
        typeof raw.injectCodexSummaryOnStart === 'boolean'
          ? raw.injectCodexSummaryOnStart
          : DEFAULT_CONFIG.injectCodexSummaryOnStart,
      codexSummaryMaxBytes:
        typeof raw.codexSummaryMaxBytes === 'number' && raw.codexSummaryMaxBytes >= 512
          ? raw.codexSummaryMaxBytes
          : DEFAULT_CONFIG.codexSummaryMaxBytes,
      injectCodexGlobalAgentsMd:
        typeof raw.injectCodexGlobalAgentsMd === 'boolean'
          ? raw.injectCodexGlobalAgentsMd
          : DEFAULT_CONFIG.injectCodexGlobalAgentsMd,
      deduplicateNativeAgentsMd:
        typeof raw.deduplicateNativeAgentsMd === 'boolean'
          ? raw.deduplicateNativeAgentsMd
          : DEFAULT_CONFIG.deduplicateNativeAgentsMd,
      maxStartupInjectBytes:
        typeof raw.maxStartupInjectBytes === 'number' && raw.maxStartupInjectBytes >= 4096
          ? raw.maxStartupInjectBytes
          : DEFAULT_CONFIG.maxStartupInjectBytes,
      trustClaudeCodeExternalApprovals:
        typeof raw.trustClaudeCodeExternalApprovals === 'boolean'
          ? raw.trustClaudeCodeExternalApprovals
          : DEFAULT_CONFIG.trustClaudeCodeExternalApprovals,
      externalRuleTrust: sanitizeExternalRuleTrust(raw.externalRuleTrust),
    };
  } catch {
    return { ...DEFAULT_CONFIG, externalRuleTrust: {} };
  }
}

export function savePluginConfig(
  patch: Partial<UnifiedMemoryConfig>,
  dataDir: string = resolvePluginDataDir(),
): UnifiedMemoryConfig {
  const current = loadPluginConfig(dataDir);
  const next: UnifiedMemoryConfig = {
    ...current,
    ...patch,
    locale:
      patch.locale !== undefined ? normalizeConfigLocalePreference(patch.locale) : current.locale,
    externalRuleTrust:
      patch.externalRuleTrust !== undefined
        ? sanitizeExternalRuleTrust(patch.externalRuleTrust)
        : current.externalRuleTrust,
  };
  atomicWriteFile(path.join(dataDir, 'config.json'), JSON.stringify(next, null, 2) + '\n');
  return next;
}

export type ExternalTrustAction = 'allow' | 'deny' | 'revoke' | 'clear_workspace';

export function updateWorkspaceExternalTrust(
  workspaceRoot: string,
  action: ExternalTrustAction,
  targetPath?: string,
  dataDir: string = resolvePluginDataDir(),
): {
  config: UnifiedMemoryConfig;
  workspaceKey: string;
  trust: WorkspaceExternalTrustConfig;
} {
  const config = loadPluginConfig(dataDir);
  const wsKey = canonicalizeFsPath(workspaceRoot);
  const resolvedWs = path.resolve(workspaceRoot);

  const existing = getWorkspaceExternalTrust(config.externalRuleTrust, workspaceRoot);
  const nextMap: Record<string, WorkspaceExternalTrustConfig> = {};
  for (const [k, v] of Object.entries(config.externalRuleTrust)) {
    const nk = path.resolve(k);
    if (nk === resolvedWs || nk === wsKey || canonicalizeFsPath(nk) === wsKey) continue;
    nextMap[k] = v;
  }

  if (action === 'clear_workspace') {
    const saved = savePluginConfig({ externalRuleTrust: nextMap }, dataDir);
    return { config: saved, workspaceKey: wsKey, trust: { allowPaths: [], denyPaths: [] } };
  }

  if (!targetPath || !targetPath.trim()) {
    throw new Error(`targetPath is required for action "${action}"`);
  }

  const canonicalTarget = canonicalizeFsPath(targetPath);
  const allowSet = new Set(existing.allowPaths);
  const denySet = new Set(existing.denyPaths);

  if (action === 'allow') {
    allowSet.add(canonicalTarget);
    denySet.delete(canonicalTarget);
  } else if (action === 'deny') {
    denySet.add(canonicalTarget);
    allowSet.delete(canonicalTarget);
  } else if (action === 'revoke') {
    allowSet.delete(canonicalTarget);
    denySet.delete(canonicalTarget);
  }

  const nextTrust: WorkspaceExternalTrustConfig = {
    allowPaths: Array.from(allowSet).sort(),
    denyPaths: Array.from(denySet).sort(),
  };
  if (nextTrust.allowPaths.length > 0 || nextTrust.denyPaths.length > 0) {
    nextMap[wsKey] = nextTrust;
  }

  const saved = savePluginConfig({ externalRuleTrust: nextMap }, dataDir);
  return { config: saved, workspaceKey: wsKey, trust: nextTrust };
}

function safeConversationKey(conversationId: string): string {
  return String(conversationId || 'unknown').replace(/[^a-zA-Z0-9._-]/g, '_');
}

function sessionsDir(dataDir: string): string {
  const dir = path.join(dataDir, 'sessions');
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

export function createEmptySessionState(
  conversationId: string,
  workspacePaths: string[] = [],
): SessionState {
  const now = new Date().toISOString();
  return {
    conversationId,
    sessionStarted: false,
    startedAt: now,
    workspacePaths,
    loadedRuleKeys: [],
    loadedSubdirPaths: [],
    indexedConditionalRules: [],
    pendingInjections: [],
    fileMtimes: {},
    lastInitialNumSteps: 0,
    transcriptByteOffset: 0,
    compactionCount: 0,
    updatedAt: now,
  };
}

export function loadSessionState(
  conversationId: string,
  dataDir: string = resolvePluginDataDir(),
): SessionState | null {
  const filePath = path.join(sessionsDir(dataDir), `${safeConversationKey(conversationId)}.json`);
  if (!fs.existsSync(filePath)) return null;
  try {
    return JSON.parse(fs.readFileSync(filePath, 'utf8')) as SessionState;
  } catch {
    return null;
  }
}

export function saveSessionState(
  state: SessionState,
  dataDir: string = resolvePluginDataDir(),
): void {
  state.updatedAt = new Date().toISOString();
  const filePath = path.join(
    sessionsDir(dataDir),
    `${safeConversationKey(state.conversationId)}.json`,
  );
  atomicWriteFile(filePath, JSON.stringify(state, null, 2) + '\n');
}

export function listRecentSessions(
  dataDir: string = resolvePluginDataDir(),
  limit: number = 20,
): SessionState[] {
  const dir = sessionsDir(dataDir);
  const results: SessionState[] = [];
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isFile() || !e.name.endsWith('.json')) continue;
      try {
        results.push(JSON.parse(fs.readFileSync(path.join(dir, e.name), 'utf8')) as SessionState);
      } catch {
        // ignore corrupt session file
      }
    }
  } catch {
    return [];
  }
  results.sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  return results.slice(0, limit);
}

export function gcStaleSessions(dataDir: string = resolvePluginDataDir()): void {
  const dir = sessionsDir(dataDir);
  const cutoff = Date.now() - STALE_SESSION_MS;
  try {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (!e.isFile() || !e.name.endsWith('.json')) continue;
      const full = path.join(dir, e.name);
      try {
        if (fs.statSync(full).mtimeMs < cutoff) {
          fs.unlinkSync(full);
        }
      } catch {
        // ignore
      }
    }
  } catch {
    // ignore
  }
}

/**
 * Detects conversation compaction via host `replaceGeneration` bump,
 * step counter drop (`initialNumSteps`), transcript shrinkage, or JSONL markers.
 */
export function detectCompaction(
  state: SessionState,
  options?: {
    replaceGeneration?: number | null;
    initialNumSteps?: number | null;
    transcriptPath?: string | null;
    compactionPatterns?: readonly RegExp[];
  },
): { compacted: boolean; newOffset: number } {
  let compacted = false;
  let newOffset = state.transcriptByteOffset;

  if (
    typeof options?.replaceGeneration === 'number' &&
    typeof state.lastReplaceGeneration === 'number' &&
    options.replaceGeneration > state.lastReplaceGeneration
  ) {
    compacted = true;
  }

  if (
    typeof options?.initialNumSteps === 'number' &&
    state.lastInitialNumSteps > 0 &&
    options.initialNumSteps < state.lastInitialNumSteps
  ) {
    compacted = true;
  }

  const transcriptPath = options?.transcriptPath ?? null;
  const patterns = options?.compactionPatterns ?? [
    /"type"\s*:\s*"[^"]*COMPACT[^"]*"/i,
    /"type"\s*:\s*"CONVERSATION_SUMMARY"/i,
    /"type"\s*:\s*"CHECKPOINT"/i,
  ];

  if (transcriptPath && fs.existsSync(transcriptPath)) {
    try {
      const st = fs.statSync(transcriptPath);
      if (st.size < state.transcriptByteOffset) {
        compacted = true;
        newOffset = st.size;
      } else if (st.size > state.transcriptByteOffset) {
        const toRead = Math.min(st.size - state.transcriptByteOffset, 256 * 1024);
        const startPos = st.size - toRead;
        const fd = fs.openSync(transcriptPath, 'r');
        try {
          const buf = Buffer.alloc(toRead);
          fs.readSync(fd, buf, 0, toRead, startPos);
          const chunk = buf.toString('utf8');
          for (const line of chunk.split('\n')) {
            if (!line.trim()) continue;
            if (patterns.some((re) => re.test(line))) {
              compacted = true;
              break;
            }
          }
        } finally {
          fs.closeSync(fd);
        }
        newOffset = st.size;
      }
    } catch {
      // ignore transcript read failure
    }
  }

  return { compacted, newOffset };
}

export function appendDiagnosticEvent(
  event: DiagnosticEvent,
  dataDir: string = resolvePluginDataDir(),
): void {
  const logPath = path.join(dataDir, 'diagnostics.jsonl');
  try {
    fs.appendFileSync(logPath, JSON.stringify(event) + '\n', 'utf8');
    const st = fs.statSync(logPath);
    if (st.size > 400 * 1024) {
      const lines = fs
        .readFileSync(logPath, 'utf8')
        .split('\n')
        .filter((l) => l.trim().length > 0);
      const trimmed = lines.slice(-MAX_DIAGNOSTIC_LINES).join('\n') + '\n';
      atomicWriteFile(logPath, trimmed);
    }
  } catch {
    // never fail a runtime hook due to diagnostic logging
  }
}

export function readDiagnosticEvents(
  dataDir: string = resolvePluginDataDir(),
  limit: number = 100,
): DiagnosticEvent[] {
  const logPath = path.join(dataDir, 'diagnostics.jsonl');
  if (!fs.existsSync(logPath)) return [];
  try {
    const lines = fs
      .readFileSync(logPath, 'utf8')
      .split('\n')
      .filter((l) => l.trim().length > 0);
    const slice = lines.slice(-limit).reverse();
    const events: DiagnosticEvent[] = [];
    for (const line of slice) {
      try {
        events.push(JSON.parse(line) as DiagnosticEvent);
      } catch {
        // ignore bad line
      }
    }
    return events;
  } catch {
    return [];
  }
}

export function clearDiagnosticEvents(dataDir: string = resolvePluginDataDir()): void {
  const logPath = path.join(dataDir, 'diagnostics.jsonl');
  if (fs.existsSync(logPath)) {
    atomicWriteFile(logPath, '');
  }
}
