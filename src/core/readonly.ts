// GENERATED FROM unified-memory-core — DO NOT EDIT DIRECTLY.
// Source: unified-memory-core/src/readonly.ts
// Run `npm run sync` in unified-memory-core to update.

/**
 * Read-only entry point for Mode A plugins (harnesses with their own native memory
 * system such as OpenAI Codex CLI or Claude Code).
 *
 * Intentionally excludes Claude write/delete helpers (`saveTopicMemory`,
 * `deleteTopicMemory`, `writeMemoryIndexRaw`, `withFileLock`, `atomicWriteFile`)
 * and Mode B session persistence (`session/state.ts`).
 */
export * from './types.js';
export { parseFrontmatter, type ParsedFrontmatter } from './claude/frontmatter.js';
export * from './claude/paths.js';
export {
  getWorkspaceExternalTrust,
  sanitizeExternalRuleTrust,
  sanitizePathArray,
} from './claude/trust.js';
export {
  MAX_MEMORY_INDEX_BYTES,
  MAX_MEMORY_INDEX_LINES,
  assertInsideMemoryDir,
  listTopicMemories,
  readMemoryIndex,
  readTopicMemory,
  sanitizeTopicFilename,
  truncateMemoryIndex,
} from './claude/memory.js';
export * from './claude/rules.js';
export * from './codex/memory.js';
