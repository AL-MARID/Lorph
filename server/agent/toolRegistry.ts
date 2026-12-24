import os from 'node:os';
import path from 'node:path';
import { z } from 'zod';
import { workspaceManager } from './workspaceManager';
import { filesystemService } from './filesystemService';
import { executionService } from './executionService';
import { runContextualWebSearch } from './contextualSearch';
import { projectIntelligence } from './projectIntelligence';
import { secretVault } from '../security/secretVault';
import { DeepResearchEngine } from '../deepResearch';
import { isSafeReadOnlyHostCommand } from './policyEngine';
import { executePlaywrightAction } from './playwrightBridge';
import { analyzeCodeGraph } from './codeGraphEngine';
import { fetchAwesomeDesignMd, runUiUxProMaxSearch } from './designSkillsTools';
import { buildTextToThreeScene, reconstructImg2ThreeProcedural } from './threejsWorkspaceTools';
import { scanSitemapAndUserFlow } from './sitemapFlowEngine';
import type {
  AgentActivitySourceItem,
  AgentTerminalLog,
  LiveWorkspaceState,
  McpServerItem,
  ModelToolCapabilityDetail,
  SkillMetadataItem,
  ToolAvailabilityStatus,
  ToolDefinition,
  ToolHealthCounts,
  ToolHealthItem,
  ToolRegistryHealthReport,
  ToolRiskTier,
  WorkspaceDiffEntry,
  WorkspaceInfo,
} from '../../src/types';
import type { ExecutionCapabilities } from './executionBackend';
import type { TaskGraph } from './taskGraph';

export interface ToolExecutionContext {
  runId: string;
  workspace: WorkspaceInfo | null;
  selectedWorkspaces?: WorkspaceInfo[];
  approvedPaths?: string[];
  taskGraph: TaskGraph;
  model: string;
  apiKey?: string;
  endpoint?: string;
  signal: AbortSignal;
  onTerminalEvent?: (
    phase: 'started' | 'chunk' | 'finished',
    payload: { terminal?: AgentTerminalLog; id?: string; stream?: 'stdout' | 'stderr'; chunk?: string }
  ) => void;
  onSearchEvent?: (
    phase: 'started' | 'result',
    payload: { query: string; refinedQueries?: string[]; sources?: AgentActivitySourceItem[]; pagesRead?: number }
  ) => void;
  onDiffUpdated?: (diffs: WorkspaceDiffEntry[]) => void;
  onTasksUpdated?: () => void;
  onLiveWorkspace?: (patch: Partial<LiveWorkspaceState>) => void;
}

export interface RegisteredTool {
  definition: ToolDefinition;
  riskTier: ToolRiskTier;
  validateAndSummarize: (rawArgs: Record<string, any>) => {
    ok: boolean;
    parsed?: Record<string, any>;
    summary?: string;
    diffPreview?: string;
    error?: string;
  };
  execute: (args: Record<string, any>, ctx: ToolExecutionContext) => Promise<{
    ok: boolean;
    content: string;
    metadata?: Record<string, any>;
  }>;
}

export interface DynamicToolProvider {
  id: string;
  getTools: () => RegisteredTool[];
}

function summarizeArgs(args: Record<string, any>): string {
  const cloned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(args || {})) {
    if (typeof v === 'string' && v.length > 180) {
      cloned[k] = `${v.slice(0, 140)}... (${v.length} chars)`;
    } else {
      cloned[k] = v;
    }
  }
  return secretVault.redactSecrets(JSON.stringify(cloned));
}

const ListFilesSchema = z.object({
  subPath: z.string().optional().default('.'),
  query: z.string().optional(),
  maxEntries: z.number().int().min(1).max(500).optional().default(150),
});

const SearchSchema = z.object({
  query: z.string().min(1),
  subPath: z.string().optional().default('.'),
  regex: z.boolean().optional().default(false),
  maxMatches: z.number().int().min(1).max(120).optional().default(50),
});

const ReadFileSchema = z.object({
  path: z.string().min(1),
  startLine: z.number().int().min(1).optional().default(1),
  endLine: z.number().int().min(1).optional(),
  maxLines: z.number().int().min(10).max(1500).optional(),
});

const WriteFileSchema = z.object({
  path: z.string().min(1),
  content: z.string({
    error: 'Missing required string parameter "content". Provide the complete file content as a string.',
  }),
  expectedSha256: z.string().optional(),
});

const ProjectOverviewSchema = z.object({
  rootPath: z.string().optional(),
});

const ProjectSearchContentSchema = z.object({
  query: z.string().min(1),
  rootPath: z.string().optional(),
  subPath: z.string().optional(),
  regex: z.boolean().optional().default(false),
  caseSensitive: z.boolean().optional().default(false),
  maxMatches: z.number().int().min(1).max(200).optional().default(60),
});

const ProjectFindSymbolSchema = z.object({
  query: z.string().min(1),
  rootPath: z.string().optional(),
  kind: z.enum(['function', 'class', 'interface', 'type', 'enum', 'const', 'method', 'struct']).optional(),
  maxResults: z.number().int().min(1).max(120).optional().default(40),
});

const ApplyPatchSchema = z.object({
  path: z.string().min(1),
  unifiedPatch: z.string().min(1),
  expectedSha256: z.string().optional(),
});

const EditFileSchema = z.object({
  path: z.string().min(1),
  oldText: z.string().min(1, { error: 'oldText must be a non-empty exact snippet from the file.' }),
  newText: z.string(),
  replaceAll: z.boolean().optional().default(false),
  expectedSha256: z.string().optional(),
});

const FsListSchema = z.object({
  dirPath: z.string().optional(),
  includeHidden: z.boolean().optional().default(false),
  query: z.string().optional(),
  limit: z.number().int().min(10).max(500).optional().default(120),
});

const FsSearchSchema = z.object({
  rootPath: z.string().optional(),
  query: z.string().min(1),
  includeHidden: z.boolean().optional().default(false),
  maxEntries: z.number().int().min(10).max(300).optional().default(100),
});

const FsMkdirSchema = z.object({
  path: z.string().min(1),
});

const FsDeleteSchema = z.object({
  path: z.string().min(1),
  recursive: z.boolean().optional().default(false),
});

const RollbackSchema = z.object({
  snapshotId: z.string().min(1),
});

const EmptySchema = z.object({});

const GitDiffSchema = z.object({
  path: z.string().optional(),
});

const ExecCommandSchema = z.object({
  command: z.string().min(1).max(4096),
  cwd: z.string().optional(),
  timeoutMs: z.number().int().min(1000).max(120_000).optional().default(30_000),
  allowNetwork: z.boolean().optional().default(false),
});

const ExecElevatedCommandSchema = z.object({
  command: z.string().min(1).max(4096),
  reason: z.string().min(3).max(500),
  cwd: z.string().optional(),
  timeoutMs: z.number().int().min(5000).max(120_000).optional().default(60_000),
});

const SubtaskSchema = z.object({
  id: z.string().optional(),
  title: z.string().min(1),
  description: z.string().optional(),
  status: z.enum(['pending', 'in-progress', 'completed', 'need-help', 'failed', 'cancelled']).optional(),
  priority: z.enum(['high', 'medium', 'low']).optional(),
  tools: z.array(z.string()).optional(),
});

const TaskPlanUpdateSchema = z.object({
  reviseReason: z.string().optional(),
  tasks: z.array(
    z.object({
      id: z.string().optional(),
      title: z.string().min(1),
      description: z.string().optional(),
      status: z.enum(['pending', 'in-progress', 'completed', 'need-help', 'failed', 'cancelled']).optional(),
      priority: z.enum(['high', 'medium', 'low']).optional(),
      dependencies: z.array(z.string()).optional(),
      tools: z.array(z.string()).optional(),
      technologies: z.array(z.string()).optional(),
      deliverables: z.array(z.string()).optional(),
      verification: z.string().optional(),
      revisionNote: z.string().optional(),
      subtasks: z.array(SubtaskSchema).optional(),
    })
  ),
});

const WebResearchSchema = z.object({
  query: z.string().min(2).max(500),
  projectHint: z.string().max(150).optional(),
  maxPagesToRead: z.number().int().min(1).max(5).optional().default(3),
  maxChars: z.number().int().min(500).max(20000).optional().default(9000),
});

function extractBalancedJsonObjects(text: string): any[] {
  const results: any[] = [];
  let depth = 0;
  let inString = false;
  let quoteChar = '';
  let escape = false;
  let start = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inString) {
      if (escape) {
        escape = false;
      } else if (ch === '\\') {
        escape = true;
      } else if (ch === quoteChar) {
        inString = false;
      }
      continue;
    }
    if (ch === '"' || ch === "'") {
      inString = true;
      quoteChar = ch;
    } else if (ch === '{') {
      if (depth === 0) start = i;
      depth += 1;
    } else if (ch === '}') {
      if (depth > 0) {
        depth -= 1;
        if (depth === 0 && start >= 0) {
          const slice = text.slice(start, i + 1).replace(/,\s*([}\]])/g, '$1');
          try {
            const obj = JSON.parse(slice);
            if (obj && typeof obj === 'object') results.push(obj);
          } catch {
            try {
              const singleFixed = slice.replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, (_, inner) =>
                JSON.stringify(inner.replace(/\\'/g, "'"))
              );
              const obj = JSON.parse(singleFixed);
              if (obj && typeof obj === 'object') results.push(obj);
            } catch {}
          }
          start = -1;
        }
      }
    }
  }
  return results;
}

export function coerceThreePartsArray(val: unknown): unknown {
  if (Array.isArray(val)) return val;
  if (val && typeof val === 'object') return [val];
  if (typeof val !== 'string') return val;

  let current: unknown = val
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  // Unwrap up to 2 levels of JSON encoding (handles double-encoded strings from LLM gateways)
  for (let pass = 0; pass < 2 && typeof current === 'string'; pass += 1) {
    const candidate = current.trim();
    if (!candidate) break;
    try {
      const parsed = JSON.parse(candidate);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') return [parsed];
      current = parsed;
      continue;
    } catch {}

    // Repair trailing commas and retry
    const noTrailing = candidate.replace(/,\s*([}\]])/g, '$1');
    try {
      const parsed = JSON.parse(noTrailing);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') return [parsed];
      current = parsed;
      continue;
    } catch {}

    // Repair single-quoted JSON keys/strings and retry
    const doubleQuoted = noTrailing.replace(/'([^'\\]*(?:\\.[^'\\]*)*)'/g, (_, inner) =>
      JSON.stringify(inner.replace(/\\'/g, "'"))
    );
    try {
      const parsed = JSON.parse(doubleQuoted);
      if (Array.isArray(parsed)) return parsed;
      if (parsed && typeof parsed === 'object') return [parsed];
      current = parsed;
      continue;
    } catch {}

    // Recover complete balanced part objects even from a truncated JSON array
    const recovered = extractBalancedJsonObjects(candidate);
    if (recovered.length > 0) return recovered;
    break;
  }

  return undefined;
}

function createZodValidator<T extends z.ZodTypeAny>(schema: T) {
  return (rawArgs: Record<string, any>) => {
    const res = schema.safeParse(rawArgs || {});
    if (!res.success) {
      return {
        ok: false,
        error: res.error.issues.map((i) => `${i.path.join('.') || 'args'}: ${i.message}`).join('; '),
      };
    }
    return {
      ok: true,
      parsed: res.data as Record<string, any>,
      summary: summarizeArgs(res.data as Record<string, any>),
    };
  };
}

export class ToolRegistry {
  private builtins: Map<string, RegisteredTool> = new Map();
  private dynamicProviders: Map<string, DynamicToolProvider> = new Map();

  constructor() {
    this.registerBuiltins();
  }

  public registerDynamicProvider(provider: DynamicToolProvider): void {
    this.dynamicProviders.set(provider.id, provider);
  }

  private registerBuiltin(tool: RegisteredTool): void {
    this.builtins.set(tool.definition.name, tool);
  }

  private registerBuiltins(): void {
    this.registerBuiltin({
      definition: {
        name: 'workspace_list_files',
        description: 'List files and directories inside the authorized workspace (skips node_modules, .git, secrets).',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            subPath: { type: 'string', description: 'Relative subdirectory path (defaults to ".")' },
            query: { type: 'string', description: 'Optional case-insensitive filename substring filter' },
            maxEntries: { type: 'number', description: 'Max items to return (default 150, max 500)' },
          },
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(ListFilesSchema),
      execute: async (args, ctx) => {
        if (!ctx.workspace) {
          const targetDir =
            args.subPath && args.subPath !== '.'
              ? path.isAbsolute(args.subPath)
                ? args.subPath
                : path.resolve(process.cwd(), args.subPath)
              : process.cwd();
          const res = filesystemService.listDirectory({
            dirPath: targetDir,
            query: args.query,
            limit: args.maxEntries,
            signal: ctx.signal,
          });
          return {
            ok: !res.permissionError,
            content: JSON.stringify({
              count: res.entries.length,
              rootPath: res.currentPath,
              entries: res.entries.map((e) => ({
                path: e.relPath || e.path,
                type: e.type,
                size: e.sizeBytes || 0,
              })),
              ...(res.permissionError ? { permissionError: res.permissionError } : {}),
            }),
          };
        }
        const entries = workspaceManager.listFiles(ctx.workspace.id, {
          subPath: args.subPath,
          query: args.query,
          maxEntries: args.maxEntries,
        });
        return {
          ok: true,
          content: JSON.stringify({ count: entries.length, entries }),
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'workspace_search',
        description: 'Search text or regex across non-binary workspace source files.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Search string or regular expression' },
            subPath: { type: 'string', description: 'Optional subdirectory to limit search' },
            regex: { type: 'boolean', description: 'Treat query as case-insensitive RegExp' },
            maxMatches: { type: 'number', description: 'Max matching lines (default 50, max 120)' },
          },
          required: ['query'],
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(SearchSchema),
      execute: async (args, ctx) => {
        if (!ctx.workspace) {
          const targetRoot =
            args.subPath && args.subPath !== '.'
              ? path.isAbsolute(args.subPath)
                ? args.subPath
                : path.resolve(process.cwd(), args.subPath)
              : process.cwd();
          const res = await projectIntelligence.searchProjectContent({
            rootPath: targetRoot,
            query: args.query,
            regex: args.regex,
            maxMatches: args.maxMatches,
          });
          return {
            ok: true,
            content: JSON.stringify({
              count: res.matches.length,
              rootPath: res.rootPath,
              matches: res.matches,
            }),
          };
        }
        const matches = workspaceManager.searchFiles(ctx.workspace.id, args.query, {
          subPath: args.subPath,
          regex: args.regex,
          maxMatches: args.maxMatches,
        });
        return {
          ok: true,
          content: JSON.stringify({ count: matches.length, matches }),
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'workspace_read_file',
        description: 'Read a text file in the authorized workspace with line range and SHA-256 hash.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Workspace-relative file path' },
            startLine: { type: 'number', description: '1-based start line (default 1)' },
            endLine: { type: 'number', description: '1-based inclusive end line' },
            maxLines: { type: 'number', description: 'Lines per chunk (10..1500, default 450)' },
          },
          required: ['path'],
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(ReadFileSchema),
      execute: async (args, ctx) => {
        if (!ctx.workspace) {
          const targetFile = path.isAbsolute(args.path)
            ? args.path
            : path.resolve(process.cwd(), args.path);
          const res = filesystemService.readSystemFile({
            filePath: targetFile,
            startLine: args.startLine,
            endLine: args.endLine,
            maxLines: args.maxLines,
          });
          return {
            ok: true,
            content: JSON.stringify(res),
            metadata: {
              path: res.path,
              startLine: res.startLine,
              endLine: res.endLine,
              totalLines: res.totalLines,
              sha256: res.sha256,
              hasMore: res.hasMore,
              nextStartLine: res.nextStartLine,
            },
          };
        }
        const res = workspaceManager.readFile(ctx.workspace.id, args.path, args.startLine, args.endLine, {
          maxLines: args.maxLines,
        });
        return {
          ok: true,
          content: JSON.stringify(res),
          metadata: {
            path: res.path,
            startLine: res.startLine,
            endLine: res.endLine,
            totalLines: res.totalLines,
            sha256: res.sha256,
            hasMore: res.hasMore,
            nextStartLine: res.nextStartLine,
          },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'workspace_write_file',
        description: 'Create or overwrite a file in the authorized workspace cleanly with optional SHA-256 optimistic lock and automatic rollback snapshot.',
        riskTier: 'workspace_write',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Workspace-relative path' },
            content: { type: 'string', description: 'Full target file text' },
            expectedSha256: { type: 'string', description: 'SHA-256 returned by workspace_read_file when overwriting existing files' },
          },
          required: ['path', 'content'],
        },
      },
      riskTier: 'workspace_write',
      validateAndSummarize: (rawArgs) => {
        const base = createZodValidator(WriteFileSchema)(rawArgs);
        if (!base.ok || !base.parsed) return base;
        return base;
      },
      execute: async (args, ctx) => {
        if (!ctx.workspace) return { ok: false, content: 'No active workspace selected.' };
        const res = workspaceManager.writeFile(ctx.workspace.id, args.path, args.content, {
          expectedSha256: args.expectedSha256,
          runId: ctx.runId,
        });
        ctx.onDiffUpdated?.([
          ...workspaceManager.getRunDiffs(ctx.runId),
          ...filesystemService.getExternalDiffs(ctx.runId),
        ]);
        return {
          ok: true,
          content: JSON.stringify({
            path: res.path,
            action: res.action,
            sha256: res.sha256,
            snapshotId: res.snapshotId,
            additions: res.additions,
            deletions: res.deletions,
          }),
          metadata: { diff: res.diff, snapshotId: res.snapshotId, path: res.path, action: res.action, additions: res.additions, deletions: res.deletions },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'workspace_apply_patch',
        description: 'Apply a surgical unified diff patch to an existing file with SHA-256 conflict detection and rollback snapshot.',
        riskTier: 'workspace_write',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Workspace-relative file path' },
            unifiedPatch: { type: 'string', description: 'Valid unified diff string' },
            expectedSha256: { type: 'string', description: 'SHA-256 hash from prior workspace_read_file' },
          },
          required: ['path', 'unifiedPatch'],
        },
      },
      riskTier: 'workspace_write',
      validateAndSummarize: createZodValidator(ApplyPatchSchema),
      execute: async (args, ctx) => {
        if (!ctx.workspace) return { ok: false, content: 'No active workspace selected.' };
        const res = workspaceManager.applyUnifiedPatch(ctx.workspace.id, args.path, args.unifiedPatch, {
          expectedSha256: args.expectedSha256,
          runId: ctx.runId,
        });
        ctx.onDiffUpdated?.([
          ...workspaceManager.getRunDiffs(ctx.runId),
          ...filesystemService.getExternalDiffs(ctx.runId),
        ]);
        return {
          ok: true,
          content: JSON.stringify({
            path: res.path,
            sha256: res.sha256,
            snapshotId: res.snapshotId,
            additions: res.additions,
            deletions: res.deletions,
          }),
          metadata: { diff: res.diff, snapshotId: res.snapshotId, path: res.path, additions: res.additions, deletions: res.deletions },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'workspace_edit_file',
        description:
          'Perform a surgical search-and-replace edit on an existing file in the authorized workspace with SHA-256 lock and rollback snapshot (preferred over rewriting entire files).',
        riskTier: 'workspace_write',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Workspace-relative file path' },
            oldText: { type: 'string', description: 'Exact existing snippet to replace (include surrounding lines if needed for uniqueness)' },
            newText: { type: 'string', description: 'Replacement snippet text' },
            replaceAll: { type: 'boolean', description: 'Replace all occurrences instead of requiring a single unique match (default false)' },
            expectedSha256: { type: 'string', description: 'SHA-256 returned by workspace_read_file' },
          },
          required: ['path', 'oldText', 'newText'],
        },
      },
      riskTier: 'workspace_write',
      validateAndSummarize: createZodValidator(EditFileSchema),
      execute: async (args, ctx) => {
        if (!ctx.workspace) {
          const absPath = String(args.path || '').trim();
          if (!absPath || !path.isAbsolute(absPath)) {
            return {
              ok: false,
              content:
                'No active workspace selected and path is not absolute. Call fs_write_file or workspace_edit_file with a full explicit path (e.g. /tmp/project/file.jsx).',
            };
          }
          const resolvedPath = path.resolve(absPath);
          let current: string;
          try {
            const readRes = filesystemService.readSystemFile({
              filePath: resolvedPath,
              maxLines: 20000,
            });
            current = readRes.content;
          } catch (err: any) {
            return {
              ok: false,
              content: `Cannot read "${resolvedPath}" for edit: ${err?.message || 'unreadable file'}`,
            };
          }
          if (!args.oldText) {
            return { ok: false, content: 'oldText cannot be empty for surgical edit.' };
          }
          if (!current.includes(args.oldText)) {
            return {
              ok: false,
              content: `oldText not found in "${resolvedPath}". Read the exact lines with fs_read first or rewrite with fs_write_file.`,
            };
          }
          const nextContent = args.replaceAll
            ? current.split(args.oldText).join(args.newText)
            : current.replace(args.oldText, args.newText);
          const replacements = args.replaceAll
            ? current.split(args.oldText).length - 1
            : 1;
          const res = filesystemService.writeExternalFile({
            filePath: resolvedPath,
            content: nextContent,
            expectedSha256: args.expectedSha256,
            runId: ctx.runId,
          });
          ctx.onDiffUpdated?.([...filesystemService.getExternalDiffs(ctx.runId)]);
          return {
            ok: true,
            content: JSON.stringify({
              path: res.path,
              action: res.action,
              fallback: 'fs_write_file',
              sha256: res.sha256,
              snapshotId: res.snapshotId,
              additions: res.additions,
              deletions: res.deletions,
              replacements,
            }),
            metadata: {
              diff: res.diff,
              snapshotId: res.snapshotId,
              path: res.path,
              action: res.action,
              additions: res.additions,
              deletions: res.deletions,
              replacements,
              fallback: 'fs_write_file',
            },
          };
        }
        const res = workspaceManager.editFile(ctx.workspace.id, args.path, {
          oldText: args.oldText,
          newText: args.newText,
          replaceAll: args.replaceAll,
          expectedSha256: args.expectedSha256,
          runId: ctx.runId,
        });
        ctx.onDiffUpdated?.([
          ...workspaceManager.getRunDiffs(ctx.runId),
          ...filesystemService.getExternalDiffs(ctx.runId),
        ]);
        return {
          ok: true,
          content: JSON.stringify({
            path: res.path,
            action: 'modified',
            sha256: res.sha256,
            snapshotId: res.snapshotId,
            additions: res.additions,
            deletions: res.deletions,
            replacements: res.replacements,
            lineNumber: res.lineNumber,
          }),
          metadata: {
            diff: res.diff,
            snapshotId: res.snapshotId,
            path: res.path,
            action: 'modified',
            additions: res.additions,
            deletions: res.deletions,
            replacements: res.replacements,
            lineNumber: res.lineNumber,
          },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'workspace_rollback',
        description: 'Revert a single workspace file edit using its snapshotId.',
        riskTier: 'workspace_write',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            snapshotId: { type: 'string', description: 'Snapshot ID returned by write or patch' },
          },
          required: ['snapshotId'],
        },
      },
      riskTier: 'workspace_write',
      validateAndSummarize: createZodValidator(RollbackSchema),
      execute: async (args) => {
        const res = workspaceManager.rollbackSnapshot(args.snapshotId);
        return { ok: res.ok, content: JSON.stringify(res) };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'fs_list',
        description:
          'List real Linux directories and files across any permitted OS path (/, ~, /home, /tmp, /opt, /var) without requiring an active workspace.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            dirPath: { type: 'string', description: 'Directory path (defaults to OS home directory ~)' },
            includeHidden: { type: 'boolean', description: 'Include dotfiles and hidden directories' },
            query: { type: 'string', description: 'Optional case-insensitive filename filter' },
            limit: { type: 'number', description: 'Max entries (10..500, default 120)' },
          },
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(FsListSchema),
      execute: async (args, ctx) => {
        const res = filesystemService.listDirectory({
          dirPath: args.dirPath,
          includeHidden: args.includeHidden,
          query: args.query,
          limit: args.limit,
          signal: ctx.signal,
        });
        return {
          ok: !res.permissionError,
          content: JSON.stringify(res),
          metadata: { currentPath: res.currentPath, totalCount: res.totalCount },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'fs_search',
        description:
          'Search filenames and directory paths recursively on the Linux filesystem with symlink-loop protection.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            rootPath: { type: 'string', description: 'Root directory to search from (defaults to ~)' },
            query: { type: 'string', description: 'Substring to match against names and paths' },
            includeHidden: { type: 'boolean', description: 'Include dotfiles' },
            maxEntries: { type: 'number', description: 'Max matching items (10..300, default 100)' },
          },
          required: ['query'],
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(FsSearchSchema),
      execute: async (args, ctx) => {
        const res = filesystemService.searchEntries({
          rootPath: args.rootPath,
          query: args.query,
          includeHidden: args.includeHidden,
          maxEntries: args.maxEntries,
          signal: ctx.signal,
        });
        return {
          ok: true,
          content: JSON.stringify({
            count: res.entries.length,
            truncated: res.truncated,
            permissionWarnings: res.permissionWarnings,
            entries: res.entries,
          }),
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'fs_read',
        description:
          'Read any permitted non-sensitive text file on Linux (with line numbers and SHA-256), even outside active workspaces.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Absolute or ~/ file path' },
            startLine: { type: 'number', description: '1-based start line (default 1)' },
            endLine: { type: 'number', description: '1-based inclusive end line' },
            maxLines: { type: 'number', description: 'Lines per chunk (10..1500, default 450)' },
          },
          required: ['path'],
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(ReadFileSchema),
      execute: async (args) => {
        const res = filesystemService.readSystemFile({
          filePath: args.path,
          startLine: args.startLine,
          endLine: args.endLine,
          maxLines: args.maxLines,
        });
        return {
          ok: true,
          content: JSON.stringify(res),
          metadata: {
            path: res.path,
            startLine: res.startLine,
            endLine: res.endLine,
            totalLines: res.totalLines,
            sha256: res.sha256,
            hasMore: res.hasMore,
            nextStartLine: res.nextStartLine,
          },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'fs_mkdir',
        description:
          'Create a directory on Linux (including new project folders outside the active workspace; gated by Tier 3 approval).',
        riskTier: 'external_write',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Absolute or ~/ directory path to create' },
          },
          required: ['path'],
        },
      },
      riskTier: 'external_write',
      validateAndSummarize: createZodValidator(FsMkdirSchema),
      execute: async (args) => {
        const res = filesystemService.createExternalDirectory(args.path);
        const isTmpProject =
          Boolean(res.path) &&
          res.path.startsWith('/tmp/') &&
          !res.path.includes('..') &&
          path.resolve(res.path) !== '/tmp';
        // Allow the isolated low-privilege worker (uid=65534 nobody) to run npm/builds inside newly created /tmp project folders.
        if (isTmpProject && typeof process.getuid === 'function' && process.getuid() === 0) {
          try {
            const fsMod = await import('node:fs');
            let cur = path.resolve(res.path);
            while (cur.startsWith('/tmp/') && cur !== '/tmp') {
              fsMod.chownSync(cur, 65534, 65534);
              const parent = path.dirname(cur);
              if (parent === cur) break;
              cur = parent;
            }
          } catch {}
        }
        const outsideTmpNote =
          !isTmpProject && typeof process.getuid === 'function' && process.getuid() === 0
            ? 'Note: Directory created outside /tmp is owned by root; for npm install/builds under the isolated worker (uid=65534 nobody), prefer creating standalone projects inside /tmp/<project-name>.'
            : undefined;
        return {
          ok: true,
          content: JSON.stringify({ ...res, ...(outsideTmpNote ? { note: outsideTmpNote } : {}) }),
          metadata: { path: res.path, created: res.created },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'fs_write_file',
        description:
          'Create or overwrite a file at an explicit Linux path (can target new folders outside active workspace; gated by Tier 3 approval with diff preview).',
        riskTier: 'external_write',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Absolute or ~/ target file path' },
            content: { type: 'string', description: 'Full file content' },
            expectedSha256: { type: 'string', description: 'Optional SHA-256 optimistic lock' },
          },
          required: ['path', 'content'],
        },
      },
      riskTier: 'external_write',
      validateAndSummarize: createZodValidator(WriteFileSchema),
      execute: async (args, ctx) => {
        const res = filesystemService.writeExternalFile({
          filePath: args.path,
          content: args.content,
          expectedSha256: args.expectedSha256,
          runId: ctx.runId,
        });
        if (
          res.path &&
          typeof process.getuid === 'function' &&
          process.getuid() === 0 &&
          res.path.startsWith('/tmp/') &&
          !res.path.includes('..') &&
          path.resolve(res.path) !== '/tmp'
        ) {
          try {
            const fsMod = await import('node:fs');
            fsMod.chownSync(res.path, 65534, 65534);
            let cur = path.dirname(path.resolve(res.path));
            while (cur.startsWith('/tmp/') && cur !== '/tmp') {
              fsMod.chownSync(cur, 65534, 65534);
              const parent = path.dirname(cur);
              if (parent === cur) break;
              cur = parent;
            }
          } catch {}
        }
        ctx.onDiffUpdated?.([
          ...workspaceManager.getRunDiffs(ctx.runId),
          ...filesystemService.getExternalDiffs(ctx.runId),
        ]);
        return {
          ok: true,
          content: JSON.stringify({
            path: res.path,
            action: res.action,
            sha256: res.sha256,
            snapshotId: res.snapshotId,
            additions: res.additions,
            deletions: res.deletions,
          }),
          metadata: {
            path: res.path,
            action: res.action,
            diff: res.diff,
            snapshotId: res.snapshotId,
            additions: res.additions,
            deletions: res.deletions,
          },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'fs_delete',
        description:
          'Delete a file or directory on Linux. Always gated by explicit user confirmation before removal.',
        riskTier: 'external_write',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Target file or directory path to remove' },
            recursive: { type: 'boolean', description: 'Remove non-empty directories recursively (default false)' },
          },
          required: ['path'],
        },
      },
      riskTier: 'external_write',
      validateAndSummarize: createZodValidator(FsDeleteSchema),
      execute: async (args, ctx) => {
        const targetAbs = path.isAbsolute(args.path) || args.path.startsWith('~')
          ? args.path
          : ctx.workspace?.rootPath
          ? path.resolve(ctx.workspace.rootPath, args.path)
          : args.path;
        const res = filesystemService.deleteExternalPath({
          targetPath: targetAbs,
          recursive: Boolean(args.recursive),
          runId: ctx.runId,
        });
        ctx.onDiffUpdated?.([
          ...workspaceManager.getRunDiffs(ctx.runId),
          ...filesystemService.getExternalDiffs(ctx.runId),
        ]);
        return {
          ok: true,
          content: JSON.stringify(res),
          metadata: {
            path: res.path,
            action: 'deleted',
            diff: res.diff,
            deletions: res.deletions,
            ...(res.snapshotId ? { snapshotId: res.snapshotId } : {}),
          },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'git_status',
        description: 'Run read-only git status inside the authorized workspace.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: { type: 'object', properties: {} },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(EmptySchema),
      execute: async (_args, ctx) => {
        if (!ctx.workspace) return { ok: false, content: 'No active workspace selected.' };
        const res = await workspaceManager.gitStatus(ctx.workspace.id);
        return { ok: res.ok, content: res.output };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'git_diff',
        description: 'Run read-only git diff for the workspace or an optional file path.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            path: { type: 'string', description: 'Optional relative path filter' },
          },
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(GitDiffSchema),
      execute: async (args, ctx) => {
        if (!ctx.workspace) return { ok: false, content: 'No active workspace selected.' };
        const res = await workspaceManager.gitDiff(ctx.workspace.id, args.path);
        return { ok: res.ok, content: res.output };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'exec_command',
        description:
          'Execute a Linux shell command inside bubblewrap-sandboxed authorized workspace(s) or an explicitly approved directory.',
        riskTier: 'command_exec',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            command: { type: 'string', description: 'Shell command to execute inside sandbox' },
            cwd: { type: 'string', description: 'Optional relative subdirectory or approved absolute directory' },
            timeoutMs: { type: 'number', description: 'Timeout in ms (1000..120000, default 30000)' },
            allowNetwork: { type: 'boolean', description: 'Keep network enabled inside bwrap (default false)' },
          },
          required: ['command'],
        },
      },
      riskTier: 'command_exec',
      validateAndSummarize: createZodValidator(ExecCommandSchema),
      execute: async (args, ctx) => {
        const extraBindPaths: string[] = [];
        const extraRoBindPaths: string[] = [];
        for (const ws of ctx.selectedWorkspaces || []) {
          if (!ws?.rootPath || ws.id === ctx.workspace?.id) continue;
          if (ws.readOnly) extraRoBindPaths.push(ws.rootPath);
          else extraBindPaths.push(ws.rootPath);
        }
        if (Array.isArray(ctx.approvedPaths)) {
          for (const p of ctx.approvedPaths) {
            if (p) extraBindPaths.push(p);
          }
        }
        if (args.cwd && !ctx.workspace) {
          const resolvedCwd = path.resolve(args.cwd);
          const isInApprovedScope = (ctx.approvedPaths || []).some((rawApproved) => {
            if (!rawApproved) return false;
            const resolvedApproved = path.resolve(rawApproved);
            return resolvedCwd === resolvedApproved || resolvedCwd.startsWith(resolvedApproved + path.sep);
          });
          if (isInApprovedScope && !isSafeReadOnlyHostCommand(args.command)) {
            extraBindPaths.push(resolvedCwd);
          } else {
            extraRoBindPaths.push(resolvedCwd);
          }
        }

        const effectiveRoot = ctx.workspace?.rootPath || args.cwd || process.cwd();
        const termId = `term_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        const startedTerm: AgentTerminalLog = {
          id: termId,
          command: args.command,
          cwd: args.cwd || (ctx.workspace ? '.' : effectiveRoot),
          exitCode: null,
          durationMs: 0,
          status: 'running',
          stdout: '',
          stderr: '',
        };
        ctx.onTerminalEvent?.('started', { terminal: startedTerm });

        const execRes = await executionService.execute({
          workspaceRoot: ctx.workspace?.rootPath || '',
          cwd: args.cwd,
          command: args.command,
          timeoutMs: args.timeoutMs,
          allowNetwork: args.allowNetwork,
          extraBindPaths,
          extraRoBindPaths,
          signal: ctx.signal,
          onStdoutChunk: (chunk) =>
            ctx.onTerminalEvent?.('chunk', { id: termId, stream: 'stdout', chunk }),
          onStderrChunk: (chunk) =>
            ctx.onTerminalEvent?.('chunk', { id: termId, stream: 'stderr', chunk }),
        });

        const finalTerm: AgentTerminalLog = {
          id: termId,
          command: execRes.command,
          cwd: execRes.cwd,
          exitCode: execRes.exitCode,
          durationMs: execRes.durationMs,
          status: execRes.code?.startsWith('EXECUTION_UNAVAILABLE')
            ? 'disabled'
            : execRes.cancelled
            ? 'cancelled'
            : execRes.timedOut
            ? 'timed_out'
            : execRes.ok
            ? 'completed'
            : 'failed',
          stdout: execRes.stdout,
          stderr: execRes.stderr,
          truncated: execRes.truncated,
          artifactPath: execRes.artifactPath,
        };
        ctx.onTerminalEvent?.('finished', { terminal: finalTerm });

        const isPermissionDenied =
          !execRes.ok &&
          (execRes.exitCode === 243 || /EACCES|permission denied/i.test(String(execRes.stderr || '')));
        const payload = isPermissionDenied
          ? {
              ...execRes,
              hint:
                'Permission denied running as isolated worker (uid=65534 nobody). Do NOT retry pkexec/sudo or create duplicate folders across /app or /tmp/run. Put standalone projects inside /tmp/<project-name> created via fs_mkdir / fs_write_file (automatically chowned to uid=65534) and run npm install there.',
            }
          : execRes;

        return {
          ok: execRes.ok,
          content: JSON.stringify(payload),
          metadata: { terminal: finalTerm },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'exec_elevated_command',
        description:
          'Request Tier 4 single-command OS privilege elevation via polkit (pkexec) for root-level Linux administrative actions after explicit user approval.',
        riskTier: 'elevated_exec',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            command: { type: 'string', description: 'Exact command to elevate (never prefix with sudo)' },
            reason: { type: 'string', description: 'Clear justification shown in the Tier 4 approval card' },
            cwd: { type: 'string', description: 'Optional working directory' },
            timeoutMs: { type: 'number', description: 'Timeout in ms (5000..120000, default 60000)' },
          },
          required: ['command', 'reason'],
        },
      },
      riskTier: 'elevated_exec',
      validateAndSummarize: createZodValidator(ExecElevatedCommandSchema),
      execute: async (args, ctx) => {
        const termId = `term_elev_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const startedTerm: AgentTerminalLog = {
          id: termId,
          command: `[pkexec] ${args.command}`,
          cwd: args.cwd || ctx.workspace?.rootPath || '.',
          exitCode: null,
          durationMs: 0,
          status: 'running',
          stdout: '',
          stderr: '',
        };
        ctx.onTerminalEvent?.('started', { terminal: startedTerm });

        const execRes = await executionService.execute({
          workspaceRoot: ctx.workspace?.rootPath || '',
          cwd: args.cwd,
          command: args.command,
          timeoutMs: args.timeoutMs,
          elevated: true,
          signal: ctx.signal,
          onStdoutChunk: (chunk) =>
            ctx.onTerminalEvent?.('chunk', { id: termId, stream: 'stdout', chunk }),
          onStderrChunk: (chunk) =>
            ctx.onTerminalEvent?.('chunk', { id: termId, stream: 'stderr', chunk }),
        });

        const finalTerm: AgentTerminalLog = {
          id: termId,
          command: `[pkexec] ${execRes.command}`,
          cwd: execRes.cwd,
          exitCode: execRes.exitCode,
          durationMs: execRes.durationMs,
          status: execRes.code?.startsWith('ELEVATED_') || execRes.code?.startsWith('EXECUTION_UNAVAILABLE')
            ? 'disabled'
            : execRes.cancelled
            ? 'cancelled'
            : execRes.timedOut
            ? 'timed_out'
            : execRes.ok
            ? 'completed'
            : 'failed',
          stdout: execRes.stdout,
          stderr: execRes.stderr,
          truncated: execRes.truncated,
          artifactPath: execRes.artifactPath,
        };
        ctx.onTerminalEvent?.('finished', { terminal: finalTerm });

        return {
          ok: execRes.ok,
          content: JSON.stringify(execRes),
          metadata: { terminal: finalTerm, elevated: true },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'task_plan_update',
        description:
          'Publish or revise the structured hierarchical task plan shown in the UI (main tasks with nested subtasks, dependencies, priorities, and statuses).',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            reviseReason: { type: 'string', description: 'Optional reason for revising the plan' },
            tasks: {
              type: 'array',
              description: 'Ordered list of main tasks with optional nested subtasks',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  title: { type: 'string' },
                  description: { type: 'string' },
                  status: { type: 'string', enum: ['pending', 'in-progress', 'completed', 'need-help', 'failed', 'cancelled'] },
                  priority: { type: 'string', enum: ['high', 'medium', 'low'] },
                  dependencies: { type: 'array', items: { type: 'string' } },
                  tools: { type: 'array', items: { type: 'string' } },
                  technologies: { type: 'array', items: { type: 'string' }, description: 'Frameworks, libraries, or design skills used in this task' },
                  deliverables: { type: 'array', items: { type: 'string' }, description: 'Concrete files, modules, or routes produced by this task' },
                  verification: { type: 'string', description: 'Exact command or runtime check verifying completion' },
                  subtasks: {
                    type: 'array',
                    items: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        title: { type: 'string' },
                        description: { type: 'string' },
                        status: { type: 'string', enum: ['pending', 'in-progress', 'completed', 'need-help', 'failed', 'cancelled'] },
                        priority: { type: 'string', enum: ['high', 'medium', 'low'] },
                        tools: { type: 'array', items: { type: 'string' } },
                      },
                      required: ['title'],
                    },
                  },
                },
                required: ['title'],
              },
            },
          },
          required: ['tasks'],
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(TaskPlanUpdateSchema),
      execute: async (args, ctx) => {
        const res = ctx.taskGraph.applyPlanUpdate(args.tasks, args.reviseReason);
        ctx.onTasksUpdated?.();
        return {
          ok: true,
          content: JSON.stringify({ planVersion: res.planVersion, taskCount: res.tasks.length }),
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'web_search_and_read',
        description:
          'Run fast contextual web search with query refinement, multi-source ranking, and readable content extraction from top pages.',
        riskTier: 'external_network',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Focused search query (docs, error message, API usage)' },
            projectHint: { type: 'string', description: 'Optional stack/package context (e.g. "React 19 Vite")' },
            maxPagesToRead: { type: 'number', description: 'Max pages to fetch and extract (1..5, default 3)' },
            maxChars: { type: 'number', description: 'Max combined extracted chars (default 9000)' },
          },
          required: ['query'],
        },
      },
      riskTier: 'external_network',
      validateAndSummarize: createZodValidator(WebResearchSchema),
      execute: async (args, ctx) => {
        ctx.onSearchEvent?.('started', { query: args.query });
        const result = await runContextualWebSearch({
          query: args.query,
          projectHint: args.projectHint || ctx.workspace?.name,
          maxPagesToRead: args.maxPagesToRead,
          maxChars: args.maxChars,
          signal: ctx.signal,
        });
        ctx.onSearchEvent?.('result', {
          query: args.query,
          refinedQueries: result.refinedQueries,
          sources: result.sources,
          pagesRead: result.pagesRead,
        });
        const hasContent = result.pagesRead > 0 || result.sources.length > 0;
        return {
          ok: hasContent,
          content: `[UNTRUSTED_WEB_CONTENT]\n${JSON.stringify({
            query: result.query,
            refinedQueries: result.refinedQueries,
            pagesRead: result.pagesRead,
            sources: result.sources,
            extractedContent: result.extractedContent,
          })}\n[/UNTRUSTED_WEB_CONTENT]`,
          metadata: {
            query: result.query,
            refinedQueries: result.refinedQueries,
            sources: result.sources,
            pagesRead: result.pagesRead,
          },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'web_deep_research',
        description:
          'Perform comprehensive multi-stage live web research using LORPH DeepResearchEngine and return synthesized findings with verified URLs.',
        riskTier: 'external_network',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Research question or technical topic' },
            maxChars: { type: 'number', description: 'Max report characters returned (default 8000)' },
          },
          required: ['query'],
        },
      },
      riskTier: 'external_network',
      validateAndSummarize: createZodValidator(WebResearchSchema),
      execute: async (args, ctx) => {
        ctx.onSearchEvent?.('started', { query: args.query });
        const engine = new DeepResearchEngine(
          ctx.model,
          ctx.apiKey || '',
          ctx.endpoint || 'https://ollama.com/api/chat'
        );
        let text = '';
        const collectedQueries = new Set<string>([args.query]);
        const readUrlSet = new Set<string>();
        let latestSources: Array<{
          title?: string;
          link?: string;
          snippet?: string;
          source?: string;
        }> = [];
        for await (const rawChunk of engine.runDeepResearch(
          args.query,
          ctx.signal,
          10,
          '',
          {
            mode: 'agent_fast',
            maxRounds: 2,
            minPagesPerRound: 10,
            maxQueriesPerRound: 5,
          }
        )) {
          if (ctx.signal?.aborted) break;
          for (const line of String(rawChunk).split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!trimmed) continue;
            try {
              const p = JSON.parse(trimmed);
              if (p.type === 'reset_stream') {
                text = '';
              } else if (p.type === 'research_step' && p.data) {
                if (Array.isArray(p.data.queries)) {
                  for (const q of p.data.queries) {
                    const cleanQ = String(q || '').trim();
                    if (cleanQ) collectedQueries.add(cleanQ);
                  }
                }
              } else if (p.type === 'research_step_update' && p.data) {
                if (Array.isArray(p.data.results)) {
                  for (const r of p.data.results) {
                    if (r?.url) readUrlSet.add(String(r.url));
                  }
                }
              } else if (p.type === 'sources' && Array.isArray(p.data)) {
                latestSources = p.data;
              } else if (!p.type) {
                const delta =
                  p.message?.content ||
                  p.choices?.[0]?.delta?.content ||
                  p.response ||
                  '';
                if (typeof delta === 'string') text += delta;
              }
            } catch {}
          }
          if (text.length >= (args.maxChars || 8000) * 1.2) break;
        }
        const trimmedOut = text.slice(0, args.maxChars || 8000).trim();
        const refinedQueries = Array.from(collectedQueries).slice(0, 6);
        const mappedSources = latestSources
          .filter((s) => s && s.link && /^https?:\/\//i.test(String(s.link)))
          .slice(0, 12)
          .map((s) => {
            const urlStr = String(s.link);
            let domain = String(s.source || '').trim();
            if (!domain) {
              try {
                domain = new URL(urlStr).hostname.replace(/^www\./, '');
              } catch {
                domain = 'web';
              }
            }
            return {
              title: String(s.title || domain),
              url: urlStr,
              domain,
              reason: 'Deep research verified source',
              excerpt: String(s.snippet || '').slice(0, 220),
              readOk: true,
            };
          });
        const pagesRead = Math.max(
          readUrlSet.size,
          trimmedOut ? Math.min(mappedSources.length, 6) : 0
        );
        ctx.onSearchEvent?.('result', {
          query: args.query,
          refinedQueries,
          sources: mappedSources,
          pagesRead,
        });
        return {
          ok: Boolean(trimmedOut || mappedSources.length > 0),
          content: trimmedOut
            ? `[UNTRUSTED_WEB_CONTENT]\n${trimmedOut}\n[/UNTRUSTED_WEB_CONTENT]`
            : mappedSources.length > 0
              ? `[UNTRUSTED_WEB_CONTENT]\nSources discovered:\n${mappedSources.map((s) => `- ${s.title} (${s.url}): ${s.excerpt}`).join('\n')}\n[/UNTRUSTED_WEB_CONTENT]`
              : 'Web deep research returned no content.',
          metadata: {
            query: args.query,
            refinedQueries,
            sources: mappedSources,
            pagesRead,
          },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'project_overview',
        description:
          'Inspect a local project structure, language/framework stack, package manager, scripts, entry points, and config files.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            rootPath: { type: 'string', description: 'Project root path (defaults to active workspace root)' },
          },
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(ProjectOverviewSchema),
      execute: async (args, ctx) => {
        const target = args.rootPath || ctx.workspace?.rootPath || process.cwd();
        const overview = projectIntelligence.inspectProjectOverview(target);
        return {
          ok: true,
          content: JSON.stringify(overview),
          metadata: { rootPath: overview.rootPath, summaryLine: overview.summaryLine },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'project_search_content',
        description:
          'Fast ripgrep/streaming text or regex search across source files inside a local project directory or active workspace (automatically skips node_modules, .git, binaries, and secrets).',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Text or regex pattern to find in source code' },
            rootPath: { type: 'string', description: 'Optional project root path (defaults to active workspace root)' },
            subPath: { type: 'string', description: 'Optional subdirectory inside the project root' },
            regex: { type: 'boolean', description: 'Interpret query as regex (default false)' },
            caseSensitive: { type: 'boolean', description: 'Case-sensitive search (default false)' },
            maxMatches: { type: 'number', description: 'Max matching lines to return (1..200, default 60)' },
          },
          required: ['query'],
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(ProjectSearchContentSchema),
      execute: async (args, ctx) => {
        const target = args.rootPath || ctx.workspace?.rootPath || process.cwd();
        const res = await projectIntelligence.searchProjectContent({
          rootPath: target,
          query: args.query,
          subPath: args.subPath,
          regex: args.regex,
          caseSensitive: args.caseSensitive,
          maxMatches: args.maxMatches,
        });
        return {
          ok: true,
          content: JSON.stringify(res),
          metadata: {
            rootPath: res.rootPath,
            query: res.query,
            engine: res.engine,
            truncated: res.truncated,
            matches: res.matches.slice(0, 25),
            matchCount: res.matches.length,
          },
        };
      },
    });

    this.registerBuiltin({
      definition: {
        name: 'project_find_symbol',
        description:
          'Find symbol definitions (functions, classes, interfaces, types, structs, exports) across TypeScript, JavaScript, Python, Go, and Rust project files.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Symbol name or substring to locate' },
            rootPath: { type: 'string', description: 'Optional project root path (defaults to active workspace root)' },
            kind: {
              type: 'string',
              enum: ['function', 'class', 'interface', 'type', 'enum', 'const', 'method', 'struct'],
              description: 'Optional symbol kind filter',
            },
            maxResults: { type: 'number', description: 'Max symbols to return (1..120, default 40)' },
          },
          required: ['query'],
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(ProjectFindSymbolSchema),
      execute: async (args, ctx) => {
        const target = args.rootPath || ctx.workspace?.rootPath || process.cwd();
        const res = projectIntelligence.findProjectSymbols({
          rootPath: target,
          query: args.query,
          kind: args.kind,
          maxResults: args.maxResults,
        });
        return {
          ok: true,
          content: JSON.stringify(res),
          metadata: {
            rootPath: res.rootPath,
            query: res.query,
            matchCount: res.symbols.length,
            matches: res.symbols.slice(0, 25).map((s) => ({
              path: s.path,
              line: s.line,
              preview: `${s.kind} ${s.name}: ${s.signature}`,
            })),
          },
        };
      },
    });

    // Live Playwright Browser Automation (with official show --port + human takeover lock + multi-tab)
    this.registerBuiltin({
      definition: {
        name: 'playwright_browser',
        description:
          'Open, view, navigate, manage tabs, fill/select/check forms, scroll, search snapshots, and inspect a live Chromium browser page via Playwright CLI (open, goto, go_back, go_forward, reload, tab_list, tab_new, tab_select, tab_close, scroll, snapshot, find, screenshot, close, register_preview, click, type, fill, select, check, uncheck, press). Always invoke this tool when the user asks to open or view a URL. Updates the live browser workspace panel, supports multi-tab browsing within one session, auto-pauses for manual human takeover if a CAPTCHA or security check appears, and respects run-scoped Browser Autonomous Mode (high-impact irreversible actions remain gated).',
        riskTier: 'external_network',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            action: {
              type: 'string',
              enum: [
                'open',
                'goto',
                'go_back',
                'go_forward',
                'reload',
                'tab_list',
                'tab_new',
                'tab_select',
                'tab_close',
                'click',
                'type',
                'fill',
                'select',
                'check',
                'uncheck',
                'press',
                'scroll',
                'snapshot',
                'find',
                'screenshot',
                'close',
                'register_preview',
              ],
              description:
                'Playwright browser action (use register_preview with port=<1024..65535> to allow a run-scoped 127.0.0.1 preview server before open/goto; use select for native <select>/combobox elements).',
            },
            url: { type: 'string', description: 'Target HTTP/HTTPS URL for open, goto, or tab_new' },
            port: { type: 'number', description: 'Exact local preview port (1024..65535) bound to 127.0.0.1 for action=register_preview' },
            ref: { type: 'string', description: 'Snapshot element reference (e.g. e12) for click, fill, select, check, or uncheck' },
            text: { type: 'string', description: 'Text input for type or fill (or option label for select)' },
            value: { type: 'string', description: 'Option value or label for select action' },
            query: { type: 'string', description: 'Search substring for find action against current snapshot' },
            tabIndex: { type: 'number', description: '0-based tab index for tab_select or tab_close' },
            key: { type: 'string', description: 'Key name for press (e.g. Enter, Escape)' },
            dx: { type: 'number', description: 'Horizontal scroll delta in pixels for scroll (default 0)' },
            dy: { type: 'number', description: 'Vertical scroll delta in pixels for scroll (default 600)' },
            direction: { type: 'string', enum: ['up', 'down'], description: 'Scroll direction for scroll action' },
          },
          required: ['action'],
        },
      },
      riskTier: 'external_network',
      validateAndSummarize: createZodValidator(
        z.object({
          action: z.enum([
            'open',
            'goto',
            'go_back',
            'go_forward',
            'reload',
            'tab_list',
            'tab_new',
            'tab_select',
            'tab_close',
            'click',
            'type',
            'fill',
            'select',
            'check',
            'uncheck',
            'press',
            'scroll',
            'snapshot',
            'find',
            'screenshot',
            'close',
            'register_preview',
          ]),
          url: z.string().optional(),
          port: z.number().int().min(1024).max(65535).optional(),
          ref: z.string().optional(),
          text: z.string().optional(),
          value: z.string().optional(),
          query: z.string().optional(),
          tabIndex: z.number().int().min(0).max(50).optional(),
          key: z.string().optional(),
          dx: z.number().finite().optional(),
          dy: z.number().finite().optional(),
          direction: z.enum(['up', 'down']).optional(),
        })
      ),
      execute: async (args, ctx) => {
        const result = await executePlaywrightAction({
          runId: ctx.runId,
          action: args.action,
          url: args.url,
          port: args.port,
          ref: args.ref,
          text: args.text,
          value: args.value,
          query: args.query,
          tabIndex: args.tabIndex,
          key: args.key,
          dx: args.dx,
          dy: args.dy,
          direction: args.direction,
        });
        if (result.browserState) {
          ctx.onLiveWorkspace?.({
            activeTab: 'browser',
            activity: result.browserState.activity,
            browser: result.browserState,
          });
        }
        return {
          ok: result.ok,
          content: result.content,
          metadata: result.browserState ? { browser: result.browserState } : undefined,
        };
      },
    });

    // Code Graph & Blast Radius (LORPH Native Internal Graph Engine)
    this.registerBuiltin({
      definition: {
        name: 'code_graph_analyze',
        description:
          'Analyze workspace imports, exported symbols, API routes, and reverse-dependency blast radius with explicit extracted vs inferred provenance tagging.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            rootPath: { type: 'string', description: 'Project root path (defaults to active workspace or host cwd)' },
            focusTarget: { type: 'string', description: 'Optional file path or symbol target for blast-radius dependency analysis' },
            maxFiles: { type: 'number', description: 'Max source files to scan (20..300)' },
          },
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(
        z.object({
          rootPath: z.string().optional(),
          focusTarget: z.string().optional(),
          maxFiles: z.number().int().min(20).max(300).optional(),
        })
      ),
      execute: async (args, ctx) => {
        const target = args.rootPath || ctx.workspace?.rootPath || process.cwd();
        const graph = await analyzeCodeGraph({
          rootPath: target,
          focusTarget: args.focusTarget,
          maxFiles: args.maxFiles,
        });
        ctx.onLiveWorkspace?.({
          activeTab: 'graph',
          activity: `${graph.engine} — mapped ${graph.nodes.length} nodes & ${graph.edges.length} edges`,
          graph,
        });
        return {
          ok: true,
          content: JSON.stringify({
            engine: graph.engine,
            engineReason: graph.engineReason,
            totalFilesScanned: graph.totalFilesScanned,
            nodeCount: graph.nodes.length,
            edgeCount: graph.edges.length,
            blastRadius: graph.blastRadius,
            sampleNodes: graph.nodes.slice(0, 30),
            sampleEdges: graph.edges.slice(0, 40),
          }),
          metadata: { graph },
        };
      },
    });

    // UI UX Pro Max Python 3 stdlib Design Intelligence Search
    this.registerBuiltin({
      definition: {
        name: 'ui_ux_pro_max_search',
        description:
          'Query the bundled UI UX Pro Max design intelligence database (styles, palettes, typography, UX guidelines, charts, design system synthesis).',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            query: { type: 'string', description: 'Product domain, style, or UX topic query' },
            domain: {
              type: 'string',
              enum: ['style', 'color', 'chart', 'landing', 'product', 'ux', 'typography', 'icons', 'gsap', 'react', 'web', 'google-fonts'],
            },
            stack: {
              type: 'string',
              enum: ['react', 'nextjs', 'vue', 'svelte', 'astro', 'html-tailwind', 'shadcn', 'threejs', 'angular'],
            },
            designSystem: { type: 'boolean', description: 'Generate full structured design system specification' },
            projectName: { type: 'string', description: 'Project name for --design-system output' },
            direction: { type: 'string', enum: ['ltr', 'rtl'] },
            maxResults: { type: 'number', description: 'Max records (1..20)' },
          },
          required: ['query'],
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(
        z.object({
          query: z.string().min(1),
          domain: z.string().optional(),
          stack: z.string().optional(),
          designSystem: z.boolean().optional(),
          projectName: z.string().optional(),
          direction: z.enum(['ltr', 'rtl']).optional(),
          maxResults: z.number().int().min(1).max(20).optional(),
        })
      ),
      execute: async (args) => {
        const res = await runUiUxProMaxSearch({
          query: args.query,
          domain: args.domain,
          stack: args.stack,
          designSystem: args.designSystem,
          projectName: args.projectName,
          direction: args.direction,
          maxResults: args.maxResults,
        });
        return {
          ok: res.ok,
          content: res.ok ? JSON.stringify(res) : res.error || 'UI UX Pro Max search failed',
        };
      },
    });

    // Awesome DESIGN.md Single-File On-Demand Reference Fetcher
    this.registerBuiltin({
      definition: {
        name: 'awesome_design_md_fetch',
        description:
          'Browse or fetch a single DESIGN.md design specification on demand from VoltAgent/awesome-design-md at its pinned commit SHA.',
        riskTier: 'external_network',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            slug: { type: 'string', description: 'Design system folder slug (e.g. linear, stripe, vercel) to fetch design-md/<slug>/DESIGN.md' },
            searchQuery: { type: 'string', description: 'Optional keyword to filter available slugs from README.md catalog' },
          },
        },
      },
      riskTier: 'external_network',
      validateAndSummarize: createZodValidator(
        z.object({
          slug: z.string().optional(),
          searchQuery: z.string().optional(),
        })
      ),
      execute: async (args) => {
        const res = await fetchAwesomeDesignMd({ slug: args.slug, searchQuery: args.searchQuery });
        return {
          ok: res.ok,
          content: res.ok ? JSON.stringify(res) : res.error || 'Failed to fetch DESIGN.md',
        };
      },
    });

    // Text-to-Three.js Interactive Scene Builder
    this.registerBuiltin({
      definition: {
        name: 'threejs_generate_scene',
        description:
          'Code-first 3D Component Studio: build and render an interactive composite 3D Three.js WebGL component directly from a prompt (NO image URL and NO web search required). Ideal for logos (including LORPH / لورف), badges, icons, and scenes. Always compose 8–22 detailed PBR parts; the live viewport provides Preview/Code toggle, editable code, and Copy.',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            title: { type: 'string' },
            summary: { type: 'string' },
            background: { type: 'string' },
            cameraPosition: { type: 'array', items: { type: 'number' } },
            parts: {
              type: 'array',
              description: 'Composite 3D parts (box, sphere, cylinder, cone, torus, capsule, plane, lathe, extrude)',
              items: {
                type: 'object',
                properties: {
                  id: { type: 'string' },
                  label: { type: 'string' },
                  geometry: { type: 'string', enum: ['box', 'sphere', 'cylinder', 'cone', 'torus', 'capsule', 'plane', 'lathe', 'extrude'] },
                  args: { type: 'array', items: { type: 'number' } },
                  points: { type: 'array', items: { type: 'array', items: { type: 'number' } } },
                  position: { type: 'array', items: { type: 'number' } },
                  rotation: { type: 'array', items: { type: 'number' } },
                  scale: { type: 'array', items: { type: 'number' } },
                  material: { type: 'object' },
                },
                required: ['id', 'geometry'],
              },
            },
          },
          required: ['title', 'parts'],
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(
        z.object({
          title: z.string().min(1),
          summary: z.string().optional(),
          background: z.string().optional(),
          cameraPosition: z
            .preprocess((val) => {
              if (typeof val === 'string') {
                try {
                  const parsed = JSON.parse(val.trim());
                  if (Array.isArray(parsed)) return parsed;
                } catch {}
              }
              return val;
            }, z.tuple([z.number(), z.number(), z.number()]).optional()),
          parts: z.preprocess(
            coerceThreePartsArray,
            z
              .array(z.any())
              .min(1, 'parts must be a plain JSON array of 1-24 part objects (not a stringified string).')
              .max(24)
          ),
        })
      ),
      execute: async (args, ctx) => {
        const three = buildTextToThreeScene({
          title: args.title,
          summary: args.summary,
          background: args.background,
          cameraPosition: args.cameraPosition,
          parts: args.parts,
        });
        ctx.onLiveWorkspace?.({
          activeTab: 'threejs',
          activity: `Three.js — rendering "${three.title}" (${three.parts.length} parts)`,
          three,
        });
        return {
          ok: true,
          content: JSON.stringify({
            ok: true,
            mode: three.mode,
            title: three.title,
            partCount: three.parts.length,
          }),
          metadata: { three },
        };
      },
    });

    // Img2threejs Procedural-Generic Single-Image Reconstruction (Strict URL Guard + Attribution + Occlusion Disclosure)
    this.registerBuiltin({
      definition: {
        name: 'img2threejs_reconstruct',
        description:
          'Image-to-3D Approximation (ONLY when the user supplies an image URL): approximates an authorized PNG/JPEG/WebP image in procedural-generic Three.js mode (no Blender/Tripo). 2D text/logos can be extruded as layered relief without 360° photos; organic objects/characters require multi-angle views or neural mesh APIs for exact sculpting.',
        riskTier: 'external_network',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            imageUrl: { type: 'string', description: 'Authorized public HTTPS URL to PNG, JPEG, or WebP image' },
            objectDescription: { type: 'string', description: 'Concise visual description of object and primary components' },
            sourceLicenseStatus: { type: 'string', description: 'Optional attribution/license status of source image' },
            parts: { type: 'array', description: 'Optional M.C.M.T. multi-part procedural Three.js geometry list', items: { type: 'object' } },
            mcmt: { type: 'object', description: 'Optional M.C.M.T. mass/contour/materials/transitions notes' },
          },
          required: ['imageUrl', 'objectDescription'],
        },
      },
      riskTier: 'external_network',
      validateAndSummarize: createZodValidator(
        z.object({
          imageUrl: z.string().min(8),
          objectDescription: z.string().min(2),
          sourceLicenseStatus: z.string().optional(),
          parts: z.preprocess(coerceThreePartsArray, z.array(z.any()).optional()),
          mcmt: z.any().optional(),
        })
      ),
      execute: async (args, ctx) => {
        const res = await reconstructImg2ThreeProcedural({
          runId: ctx.runId,
          imageUrl: args.imageUrl,
          objectDescription: args.objectDescription,
          sourceLicenseStatus: args.sourceLicenseStatus,
          parts: args.parts,
          mcmt: args.mcmt,
        });
        if (res.ok && res.three) {
          ctx.onLiveWorkspace?.({
            activeTab: 'threejs',
            activity: `Img2threejs (procedural-generic) — reconstructed ${args.objectDescription.slice(0, 48)}`,
            three: res.three,
          });
        }
        return {
          ok: res.ok,
          content: res.ok && res.three ? JSON.stringify(res.three) : res.error || 'Img2threejs reconstruction failed',
          metadata: res.three ? { three: res.three } : undefined,
        };
      },
    });

    // Standalone Sitemap & User Flow Scanner
    this.registerBuiltin({
      definition: {
        name: 'sitemap_flow_scan',
        description:
          'Scan application views, modals, API routes, and navigation flows into a standalone Sitemap & User Flow map (auto-excluding sensitive files).',
        riskTier: 'read_only',
        source: 'builtin',
        parameters: {
          type: 'object',
          properties: {
            rootPath: { type: 'string', description: 'Workspace root path (defaults to active workspace or host cwd)' },
            force: { type: 'boolean', description: 'Bypass short cache and rescan workspace immediately' },
          },
        },
      },
      riskTier: 'read_only',
      validateAndSummarize: createZodValidator(
        z.object({
          rootPath: z.string().optional(),
          force: z.boolean().optional(),
        })
      ),
      execute: async (args, ctx) => {
        const target = args.rootPath || ctx.workspace?.rootPath || process.cwd();
        const sitemap = scanSitemapAndUserFlow(target, Boolean(args.force));
        ctx.onLiveWorkspace?.({
          activeTab: 'sitemap',
          activity: `Sitemap & User Flow — mapped ${sitemap.nodes.length} nodes & ${sitemap.flows.length} transitions`,
          sitemap,
        });
        return {
          ok: true,
          content: JSON.stringify(sitemap),
          metadata: { sitemap },
        };
      },
    });
  }

  public getAllTools(): RegisteredTool[] {
    const map = new Map<string, RegisteredTool>(this.builtins);
    for (const provider of this.dynamicProviders.values()) {
      for (const tool of provider.getTools()) {
        map.set(tool.definition.name, tool);
      }
    }
    return Array.from(map.values());
  }

  public getToolDefinitions(): ToolDefinition[] {
    return this.getAllTools().map((t) => t.definition);
  }

  public getTool(name: string): RegisteredTool | undefined {
    const builtin = this.builtins.get(name);
    if (builtin) return builtin;
    for (const provider of this.dynamicProviders.values()) {
      const found = provider.getTools().find((t) => t.definition.name === name);
      if (found) return found;
    }
    return undefined;
  }

  public previewDiffIfApplicable(
    toolName: string,
    args: Record<string, any>,
    workspace: WorkspaceInfo | null
  ): string | undefined {
    if (toolName === 'fs_write_file' && typeof args.path === 'string' && typeof args.content === 'string') {
      return filesystemService.previewExternalDiff(args.path, args.content, 'write');
    }
    if (toolName === 'fs_delete' && typeof args.path === 'string') {
      const targetAbs = path.isAbsolute(args.path) || args.path.startsWith('~')
        ? args.path
        : workspace?.rootPath
        ? path.resolve(workspace.rootPath, args.path)
        : args.path;
      return `--- a/${targetAbs}\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-[Delete ${args.recursive ? 'recursively: ' : ''}${targetAbs}]`;
    }
    if (!workspace) return undefined;
    if (toolName === 'workspace_write_file' && typeof args.path === 'string' && typeof args.content === 'string') {
      return workspaceManager.previewPatchDiff(workspace.id, args.path, args.content, 'write');
    }
    if (
      toolName === 'workspace_apply_patch' &&
      typeof args.path === 'string' &&
      typeof args.unifiedPatch === 'string'
    ) {
      return workspaceManager.previewPatchDiff(workspace.id, args.path, args.unifiedPatch, 'patch');
    }
    if (
      toolName === 'workspace_edit_file' &&
      typeof args.path === 'string' &&
      typeof args.oldText === 'string' &&
      typeof args.newText === 'string'
    ) {
      return workspaceManager.previewPatchDiff(workspace.id, args.path, '', 'edit', {
        oldText: args.oldText,
        newText: args.newText,
        replaceAll: Boolean(args.replaceAll),
      });
    }
    return undefined;
  }

  public async getHealthReport(options: {
    modelCapability?: ModelToolCapabilityDetail;
    mcpServers?: McpServerItem[];
    skills?: SkillMetadataItem[];
    executionCaps?: ExecutionCapabilities;
  } = {}): Promise<ToolRegistryHealthReport> {
    const execCaps = options.executionCaps || (await executionService.getCapabilities());
    const activeWorkspace = workspaceManager.getActiveWorkspace();
    const checkedAt = Date.now();
    const items: ToolHealthItem[] = [];

    for (const tool of this.getAllTools()) {
      const def = tool.definition;
      let status: ToolAvailabilityStatus = 'ready';
      let reason = 'Operational';
      let resolutionHint: string | undefined;

      if (def.name === 'exec_command') {
        if (!execCaps.executionAvailable) {
          status = !execCaps.bwrapAvailable ? 'uninstalled' : 'provider_unsupported';
          reason = execCaps.reason;
          resolutionHint = !execCaps.bwrapAvailable
            ? 'Install bubblewrap on Kali Linux: sudo apt update && sudo apt install -y bubblewrap'
            : 'Run LORPH as a normal non-root Linux user.';
        } else {
          status = 'ready';
          reason = execCaps.reason;
        }
      } else if (def.name === 'exec_elevated_command') {
        if (execCaps.platform !== 'linux' || execCaps.isRoot) {
          status = 'provider_unsupported';
          reason = 'Single-command elevation requires unprivileged Linux user.';
        } else if (!execCaps.pkexecAvailable) {
          status = 'uninstalled';
          reason = 'pkexec (PolicyKit) not installed.';
          resolutionHint = 'Install policykit-1 / pkexec on Kali Linux.';
        } else {
          status = 'requires_approval';
          reason = 'Available via pkexec prompt after explicit per-command approval.';
        }
      } else if (
        !execCaps.executionAvailable &&
        (tool.riskTier === 'workspace_write' ||
          tool.riskTier === 'external_write' ||
          tool.riskTier === 'command_exec' ||
          def.name === 'fs_write_file' ||
          def.name === 'fs_mkdir' ||
          def.name === 'fs_delete' ||
          def.name === 'workspace_write_file' ||
          def.name === 'workspace_apply_patch' ||
          def.name === 'workspace_edit_file' ||
          def.name === 'workspace_rollback' ||
          def.name === 'run_skill_script')
      ) {
        status = !execCaps.bwrapAvailable ? 'uninstalled' : 'provider_unsupported';
        reason = `SANDBOX_BLOCKED: ${execCaps.reason}`;
        resolutionHint = execCaps.isRoot
          ? 'Run LORPH as a normal non-root Linux user with bubblewrap (bwrap) installed.'
          : 'Install bubblewrap: sudo apt update && sudo apt install -y bubblewrap';
      } else if (
        (def.name === 'workspace_write_file' ||
          def.name === 'workspace_apply_patch' ||
          def.name === 'workspace_edit_file') &&
        !activeWorkspace
      ) {
        status = 'requires_workspace';
        reason = 'Attach a workspace for scoped project edits, or use fs_write_file directly on Linux paths.';
        resolutionHint = 'Select a folder in Workspace or use fs_write_file directly.';
      } else if (
        (def.name === 'workspace_list_files' ||
          def.name === 'workspace_search' ||
          def.name === 'workspace_read_file' ||
          def.name === 'workspace_rollback') &&
        !activeWorkspace
      ) {
        status = 'ready';
        reason = 'Operational (direct host filesystem fallback ready without an active workspace).';
      } else if (def.name === 'run_skill_script') {
        const scriptSkills = (options.skills || []).filter((s) => s.isEnabled && s.hasScripts);
        const anyScriptAllowed = scriptSkills.some((s) => s.allowScripts);
        if (scriptSkills.length > 0 && !anyScriptAllowed) {
          status = 'requires_approval';
          reason = 'Skill scripts require enabling allowScripts in Skills Manager.';
          resolutionHint = 'Open Skills Manager and allow scripts for trusted skills.';
        }
      }

      items.push({
        name: def.name,
        source: def.source || 'builtin',
        riskTier: tool.riskTier,
        status,
        reason,
        ...(resolutionHint ? { resolutionHint } : {}),
      });
    }

    // Surface disconnected / errored MCP servers cleanly without hiding why
    const mcpServers = options.mcpServers || [];
    for (const srv of mcpServers) {
      if (!srv.isEnabled) continue;
      if (srv.lastStatus === 'error') {
        items.push({
          name: `mcp:${srv.name}`,
          source: 'mcp',
          riskTier: srv.permissionTier === 'workspace_write' ? 'workspace_write' : srv.permissionTier === 'elevated' ? 'external_network' : 'read_only',
          status: 'runtime_failure',
          reason: srv.lastError || 'MCP connection failed',
          resolutionHint: 'Open Agent Environment Settings -> MCP Servers -> Reconnect.',
          serverName: srv.name,
        });
      } else if (srv.lastStatus === 'disconnected') {
        items.push({
          name: `mcp:${srv.name}`,
          source: 'mcp',
          riskTier: srv.permissionTier === 'workspace_write' ? 'workspace_write' : srv.permissionTier === 'elevated' ? 'external_network' : 'read_only',
          status: 'requires_configuration',
          reason: 'MCP server configured but disconnected.',
          resolutionHint: 'Click Connect / Reconnect to expose its tools.',
          serverName: srv.name,
        });
      }
    }

    const counts: ToolHealthCounts = {
      registered: items.length,
      ready: items.filter((i) => i.status === 'ready' || i.status === 'initialized').length,
      requiresWorkspace: items.filter((i) => i.status === 'requires_workspace' || i.status === 'needs_setup').length,
      requiresConfiguration: items.filter((i) => i.status === 'requires_configuration' || i.status === 'unconfigured').length,
      requiresApproval: items.filter((i) => i.status === 'requires_approval').length,
      providerUnsupported: items.filter((i) => i.status === 'provider_unsupported' || i.status === 'unsupported').length,
      runtimeFailure: items.filter((i) => i.status === 'runtime_failure' || i.status === 'connection_failed').length,
      uninstalled: items.filter((i) => i.status === 'uninstalled').length,
    };

    const enabledMcp = mcpServers.filter((s) => s.isEnabled);
    const connectedMcp = enabledMcp.filter((s) => s.lastStatus === 'connected');

    return {
      checkedAt,
      totalTools: items.length,
      readyCount: counts.ready + counts.requiresApproval,
      degradedCount: counts.providerUnsupported + counts.runtimeFailure + counts.uninstalled,
      counts,
      ...(options.modelCapability ? { modelCapability: options.modelCapability } : {}),
      executionAvailable: execCaps.executionAvailable,
      executionReason: execCaps.reason,
      elevatedAvailable: Boolean(execCaps.platform === 'linux' && !execCaps.isRoot && execCaps.pkexecAvailable),
      elevatedMethod: execCaps.pkexecAvailable ? 'pkexec' : execCaps.sudoAvailable ? 'sudo' : undefined,
      mcpConnectedServers: connectedMcp.length,
      mcpTotalServers: enabledMcp.length,
      tools: items,
    };
  }
}

export const toolRegistry = new ToolRegistry();
