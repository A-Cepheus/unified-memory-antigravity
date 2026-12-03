// GENERATED FROM unified-memory-core — DO NOT EDIT DIRECTLY.
// Source: unified-memory-core/src/claude/trust.ts
// Run `npm run sync` in unified-memory-core to update.

import path from 'node:path';
import type { WorkspaceExternalTrustConfig } from '../types.js';
import { canonicalizeFsPath } from './paths.js';

export function sanitizePathArray(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item !== 'string' || !item.trim()) continue;
    const cleaned = item.trim();
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      out.push(cleaned);
    }
  }
  return out;
}

export function sanitizeExternalRuleTrust(
  input: unknown,
): Record<string, WorkspaceExternalTrustConfig> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return {};
  const result: Record<string, WorkspaceExternalTrustConfig> = {};
  for (const [rawKey, rawVal] of Object.entries(input as Record<string, unknown>)) {
    if (!rawKey.trim() || !rawVal || typeof rawVal !== 'object' || Array.isArray(rawVal)) {
      continue;
    }
    const rec = rawVal as Record<string, unknown>;
    const allowPaths = sanitizePathArray(rec.allowPaths);
    const denyPaths = sanitizePathArray(rec.denyPaths);
    if (allowPaths.length > 0 || denyPaths.length > 0) {
      result[rawKey.trim()] = { allowPaths, denyPaths };
    }
  }
  return result;
}

export function getWorkspaceExternalTrust(
  externalRuleTrust: Record<string, WorkspaceExternalTrustConfig> | undefined,
  workspaceRoot: string,
): WorkspaceExternalTrustConfig {
  if (!externalRuleTrust) return { allowPaths: [], denyPaths: [] };
  const resolvedWs = path.resolve(workspaceRoot);
  const realWs = canonicalizeFsPath(workspaceRoot);
  const allowSet = new Set<string>();
  const denySet = new Set<string>();

  for (const [key, entry] of Object.entries(externalRuleTrust)) {
    const normKey = path.resolve(key);
    if (normKey === resolvedWs || normKey === realWs || canonicalizeFsPath(normKey) === realWs) {
      for (const p of entry.allowPaths) allowSet.add(canonicalizeFsPath(p));
      for (const p of entry.denyPaths) denySet.add(canonicalizeFsPath(p));
    }
  }

  return {
    allowPaths: Array.from(allowSet).sort(),
    denyPaths: Array.from(denySet).sort(),
  };
}
