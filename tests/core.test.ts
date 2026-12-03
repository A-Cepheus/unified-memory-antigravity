import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  createEmptySessionState,
  detectCompaction,
  expandAtImports,
  loadClaudeRulesForWorkspaces,
} from '../src/core/index.js';
import {
  ANTIGRAVITY_HOST_PROFILE,
  resolveAntigravityDataDir,
} from '../src/host-defaults.js';

function mkTempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('Antigravity host-core adapter bindings', () => {
  it('resolves Antigravity plugin data dir with PLUGIN_DATA & explicit precedence', () => {
    const root = mkTempDir('um-ag-data-');
    try {
      const pluginData = path.join(root, 'plugin-data');
      const customData = path.join(root, 'custom-data');
      const explicitDir = path.join(root, 'explicit-data');

      const fromPluginData = resolveAntigravityDataDir({
        PLUGIN_DATA: pluginData,
        UNIFIED_MEMORY_DATA_DIR: customData,
      });
      assert.equal(fromPluginData, pluginData);
      assert.ok(fs.existsSync(fromPluginData));

      const fromUnifiedEnv = resolveAntigravityDataDir({
        UNIFIED_MEMORY_DATA_DIR: customData,
      });
      assert.equal(fromUnifiedEnv, customData);

      const fromExplicit = resolveAntigravityDataDir({ PLUGIN_DATA: pluginData }, explicitDir);
      assert.equal(fromExplicit, explicitDir);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('dedupes Antigravity native AGENTS.md & GEMINI.md with Antigravity label', () => {
    const root = mkTempDir('um-ag-rules-');
    try {
      const fakeClaude = path.join(root, '.claude');
      const ws = path.join(root, 'repo');
      fs.mkdirSync(fakeClaude, { recursive: true });
      fs.mkdirSync(ws, { recursive: true });
      fs.writeFileSync(path.join(ws, 'AGENTS.md'), 'NATIVE_AGENTS\n');
      fs.writeFileSync(path.join(ws, 'GEMINI.md'), 'NATIVE_GEMINI\n');
      fs.writeFileSync(path.join(ws, 'CLAUDE.md'), '@AGENTS.md\n@GEMINI.md\nPROJ_BODY\n');

      const loaded = loadClaudeRulesForWorkspaces([ws], {
        claudeConfigDir: fakeClaude,
        deduplicateNativeAgentsMd: true,
        ...ANTIGRAVITY_HOST_PROFILE,
      });
      const body = loaded.workspaces[0].alwaysOn.map((r) => r.content).join('\n');
      assert.ok(body.includes('PROJ_BODY'));
      assert.ok(!body.includes('NATIVE_AGENTS'));
      assert.ok(!body.includes('NATIVE_GEMINI'));

      const exp = expandAtImports('@GEMINI.md\nBODY\n', path.join(ws, 'CLAUDE.md'), {
        workspaceRoots: [ws],
        ...ANTIGRAVITY_HOST_PROFILE,
      });
      assert.ok(exp.content.includes('already natively loaded by Antigravity'));
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });

  it('detects Antigravity compaction via initialNumSteps drop and transcript markers', () => {
    const root = mkTempDir('um-ag-compact-');
    try {
      const state = createEmptySessionState('conv-ag-1', [root]);
      state.sessionStarted = true;
      state.lastInitialNumSteps = 20;

      assert.equal(detectCompaction(state, { initialNumSteps: 22 }).compacted, false);
      assert.equal(detectCompaction(state, { initialNumSteps: 5 }).compacted, true);

      const transcript = path.join(root, 'transcript_full.jsonl');
      fs.writeFileSync(transcript, '{"type":"USER_INPUT"}\n{"type":"CHECKPOINT"}\n');
      const res = detectCompaction(state, { initialNumSteps: 22, transcriptPath: transcript });
      assert.equal(res.compacted, true);
      assert.ok(res.newOffset > 0);
    } finally {
      fs.rmSync(root, { recursive: true, force: true });
    }
  });
});
