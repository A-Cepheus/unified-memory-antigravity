import os from 'node:os';
import path from 'node:path';
import { resolvePluginDataDir, type HostRuleProfile } from './core/index.js';

export const ANTIGRAVITY_HOST_NAME = 'Antigravity';

export const ANTIGRAVITY_NATIVE_RULE_FILENAMES: readonly string[] = [
  'AGENTS.md',
  'GEMINI.md',
] as const;

export const ANTIGRAVITY_HOST_PROFILE: HostRuleProfile = Object.freeze({
  hostName: ANTIGRAVITY_HOST_NAME,
  nativeRuleFilenames: ANTIGRAVITY_NATIVE_RULE_FILENAMES,
});

export function resolveAntigravityDataDir(
  env: NodeJS.ProcessEnv = process.env,
  explicitDataDir?: string,
): string {
  return resolvePluginDataDir(env, {
    explicitDataDir,
    envVars: ['PLUGIN_DATA', 'UNIFIED_MEMORY_DATA_DIR'],
    defaultDir: path.join(
      os.homedir(),
      '.gemini',
      'antigravity',
      'plugin_data',
      'unified-memory-antigravity',
    ),
    fallbackDirName: 'unified-memory-antigravity',
  });
}
