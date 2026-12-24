import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { sanitizeResumedConversation } from '../../server/agent/agentLoop';
import { AgentRuntime } from '../../server/agent/agentRuntime';
import { agentStore } from '../../server/agent/agentStore';
import { policyEngine } from '../../server/agent/policyEngine';
import { projectIntelligence } from '../../server/agent/projectIntelligence';
import { workspaceManager } from '../../server/agent/workspaceManager';
import { isCleanResearchUrl, scoreResearchCandidate } from '../../server/deepResearch';
import type { StructuredMessage, StructuredStreamChunk, WorkspaceInfo } from '../../src/types';

describe('Overhaul Verification Suite — Pause/Resume, Delete Approvals, Codebase Census & Research Quality', () => {
  let wsDir = '';
  let workspace: WorkspaceInfo;

  beforeAll(() => {
    wsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-verify-ws-'));
    fs.mkdirSync(path.join(wsDir, 'src', 'core'), { recursive: true });
    fs.mkdirSync(path.join(wsDir, 'packages', 'sdk'), { recursive: true });

    fs.writeFileSync(
      path.join(wsDir, 'package.json'),
      JSON.stringify(
        {
          name: 'verify-monorepo',
          workspaces: ['packages/*'],
          dependencies: { react: '^19.0.0' },
          devDependencies: { typescript: '^5.0.0' },
        },
        null,
        2
      ),
      'utf8'
    );
    fs.writeFileSync(
      path.join(wsDir, 'packages', 'sdk', 'package.json'),
      JSON.stringify({ name: '@verify/sdk' }),
      'utf8'
    );
    fs.writeFileSync(
      path.join(wsDir, 'src', 'core', 'scheduler.ts'),
      [
        'export interface SchedulerPolicy {',
        '  concurrency: number;',
        '}',
        'export function computeBackoffWindow(attempt: number): number {',
        '  return Math.min(30_000, 250 * 2 ** attempt);',
        '}',
      ].join('\n'),
      'utf8'
    );
    fs.writeFileSync(path.join(wsDir, 'src', 'core', 'runner.py'), 'def run_pipeline():\n    return True\n', 'utf8');
    fs.writeFileSync(path.join(wsDir, 'src', 'core', 'worker.ts'), 'export const workerReady = true;\n', 'utf8');
    fs.writeFileSync(path.join(wsDir, 'src', 'core', 'types.ts'), 'export type RunMode = "fast" | "safe";\n', 'utf8');

    workspace = workspaceManager.registerWorkspace({
      name: 'Verification WS',
      rootPath: wsDir,
      activate: true,
    });
  });

  afterAll(() => {
    workspaceManager.deleteWorkspace(workspace.id);
    fs.rmSync(wsDir, { recursive: true, force: true });
  });

  it('repairs dangling assistant tool_calls during checkpoint resume sanitization', () => {
    const raw: StructuredMessage[] = [
      { role: 'system', content: 'System prompt' },
      { role: 'user', content: 'Inspect repo' },
      {
        role: 'assistant',
        content: 'Calling two tools...',
        toolCalls: [
          { id: 'call_done', name: 'workspace_list_files', arguments: {} },
          { id: 'call_interrupted', name: 'workspace_read_file', arguments: { path: 'src/core/scheduler.ts' } },
        ],
      },
      {
        role: 'tool',
        toolCallId: 'call_done',
        toolName: 'workspace_list_files',
        content: '["src/core/scheduler.ts"]',
      },
    ];

    const repaired = sanitizeResumedConversation(raw);
    const toolMsgs = repaired.filter((m) => m.role === 'tool');
    expect(toolMsgs.map((m) => m.toolCallId)).toEqual(['call_interrupted', 'call_done']);
    expect(toolMsgs[0].isError).toBe(true);
    expect(toolMsgs[0].content).toContain('paused');
  });

  it('aborts active stream immediately on pauseRun and resumes with preserved auth context', async () => {
    const seenEndpoints: Array<string | undefined> = [];
    const seenApiKeys: Array<string | undefined> = [];
    let streamAbortedOnPause = false;
    let callCount = 0;

    const runtime = new AgentRuntime({
      streamStructured: async function* (_model, _messages, options): AsyncGenerator<StructuredStreamChunk> {
        callCount += 1;
        seenEndpoints.push(options.endpoint);
        seenApiKeys.push(options.apiKey);

        if (callCount === 1) {
          yield { type: 'text', delta: 'Partial before pause ' };
          await new Promise<void>((resolve) => {
            if (options.signal?.aborted) {
              streamAbortedOnPause = true;
              resolve();
              return;
            }
            options.signal?.addEventListener(
              'abort',
              () => {
                streamAbortedOnPause = true;
                resolve();
              },
              { once: true }
            );
          });
          return;
        }

        yield { type: 'text', delta: 'Completed after resume.' };
        yield { type: 'done', toolCalls: [] };
      },
    });

    const created = await runtime.startRun({
      sessionId: 'sess_pause_resume_verify',
      goal: 'Pause cleanly mid-stream then resume',
      model: 'openai/gpt-4o',
      workspaceId: workspace.id,
      approvalMode: 'smart',
      maxSteps: 6,
      endpoint: 'https://custom-endpoint.example/v1',
      apiKey: 'secret-runtime-key',
    });

    // Wait briefly for stream turn 1 to begin
    await new Promise((r) => setTimeout(r, 40));

    const pausedOk = runtime.pauseRun(created.id);
    expect(pausedOk).toBe(true);

    await new Promise<void>((resolve) => {
      const check = () => {
        const snap = agentStore.getRunSnapshot(created.id);
        if (snap?.status === 'paused' && streamAbortedOnPause) return resolve();
        setTimeout(check, 20);
      };
      check();
    });

    expect(streamAbortedOnPause).toBe(true);

    const resumedOk = runtime.resumeRun(created.id);
    expect(resumedOk).toBe(true);

    await new Promise<void>((resolve) => {
      const check = () => {
        const snap = agentStore.getRunSnapshot(created.id);
        if (snap?.status === 'completed') return resolve();
        setTimeout(check, 20);
      };
      check();
    });

    const finalSnap = agentStore.getRunSnapshot(created.id)!;
    expect(finalSnap.status).toBe('completed');
    expect(finalSnap.assistantOutput).toContain('Completed after resume.');
    expect(seenEndpoints).toEqual([
      'https://custom-endpoint.example/v1',
      'https://custom-endpoint.example/v1',
    ]);
    expect(seenApiKeys).toEqual(['secret-runtime-key', 'secret-runtime-key']);
  });

  it('enforces explicit human approval for fs_delete and destructive shell commands even in autonomous mode', () => {
    const fsDeleteEval = policyEngine.evaluateToolCall({
      toolName: 'fs_delete',
      args: { path: path.join(wsDir, 'src', 'core', 'worker.ts') },
      riskTier: 'external_write',
      approvalMode: 'autonomous',
      workspace,
      approvedPaths: [wsDir],
      rememberedRunAutoApprove: true,
    });
    expect(fsDeleteEval.allowed).toBe(true);
    expect(fsDeleteEval.requiresApproval).toBe(true);

    for (const cmd of ['rm -rf src/core/tmp', 'git reset --hard HEAD~1', 'git clean -fdx']) {
      const shellEval = policyEngine.evaluateToolCall({
        toolName: 'exec_command',
        args: { command: cmd },
        riskTier: 'command_exec',
        approvalMode: 'autonomous',
        workspace,
        approvedPaths: [wsDir],
        rememberedRunAutoApprove: true,
      });
      expect(shellEval.allowed).toBe(true);
      expect(shellEval.requiresApproval).toBe(true);
    }
  });

  it('produces deep codebase census breakdown, module directory map, and fast symbol search', () => {
    const overview = projectIntelligence.inspectProjectOverview(wsDir);
    expect(overview.totalFiles).toBeGreaterThanOrEqual(6);
    expect(overview.monorepoWorkspaces).toContain('packages/*');
    expect(overview.languageBreakdown.some((l) => l.language === 'TypeScript' && l.files >= 3)).toBe(true);
    expect(overview.moduleDirectoryMap.some((d) => d.directory === 'src/core' && d.files >= 4)).toBe(true);

    const syms = projectIntelligence.findProjectSymbols({
      rootPath: wsDir,
      query: 'computeBackoffWindow',
    });
    expect(syms.symbols.length).toBeGreaterThanOrEqual(1);
    expect(syms.symbols[0].name).toBe('computeBackoffWindow');
    expect(syms.symbols[0].kind).toBe('function');
  });

  it('filters spam/bot-wall URLs and ranks official documentation and repositories higher', () => {
    expect(isCleanResearchUrl('https://chegg.com/homework-help/algo', 'Algorithm Help')).toBe(false);
    expect(isCleanResearchUrl('https://example.com/blog', 'Just a moment...')).toBe(false);
    expect(isCleanResearchUrl('https://site.example/tags/typescript/', 'TypeScript Posts')).toBe(false);
    expect(isCleanResearchUrl('https://docs.python.org/3/library/asyncio.html', 'asyncio — Python Docs')).toBe(true);
    expect(isCleanResearchUrl('https://github.com/vercel/next.js', 'Next.js Repository')).toBe(true);

    const officialScore = scoreResearchCandidate({
      title: 'asyncio — Asynchronous I/O — Python 3 documentation',
      snippet: 'Official reference for asyncio event loop and tasks',
      domain: 'docs.python.org',
      url: 'https://docs.python.org/3/library/asyncio.html',
      keywordMatchCount: 4,
      coreEntityHitCount: 2,
      matchedMinedCtxCount: 1,
      corePhraseMatched: true,
    });

    const seoListicleScore = scoreResearchCandidate({
      title: 'Top 10 Best Free Python Alternatives Ultimate Guide 2026',
      snippet: 'Best deals and coupon promo code for dev tools',
      domain: 'random-seo-blog.com',
      url: 'https://random-seo-blog.com/top-10-best',
      keywordMatchCount: 4,
      coreEntityHitCount: 2,
      matchedMinedCtxCount: 1,
      corePhraseMatched: true,
    });

    expect(officialScore).toBeGreaterThan(seoListicleScore);
  });
});
