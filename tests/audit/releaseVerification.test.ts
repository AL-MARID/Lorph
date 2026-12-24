import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { StructuredStreamChunk, WorkspaceInfo } from '../../src/types';

describe('Release Verification & Security Regression Suite', () => {
  let tempDir = '';
  let wsDir = '';
  let outsideDir = '';
  let workspace: WorkspaceInfo;

  let AgentLoop: typeof import('../../server/agent/agentLoop').AgentLoop;
  let TaskGraph: typeof import('../../server/agent/taskGraph').TaskGraph;
  let agentStore: typeof import('../../server/agent/agentStore').agentStore;
  let approvalManager: typeof import('../../server/agent/approvalManager').approvalManager;
  let mcpManager: typeof import('../../server/agent/mcpManager').mcpManager;
  let skillLoader: typeof import('../../server/agent/skillLoader').skillLoader;
  let toolRegistry: typeof import('../../server/agent/toolRegistry').toolRegistry;
  let workspaceManager: typeof import('../../server/agent/workspaceManager').workspaceManager;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-audit-suite-'));
    process.env.LORPH_DB_PATH = path.join(tempDir, 'audit.db');

    ({ AgentLoop } = await import('../../server/agent/agentLoop'));
    ({ TaskGraph } = await import('../../server/agent/taskGraph'));
    ({ agentStore } = await import('../../server/agent/agentStore'));
    ({ approvalManager } = await import('../../server/agent/approvalManager'));
    ({ mcpManager } = await import('../../server/agent/mcpManager'));
    ({ skillLoader } = await import('../../server/agent/skillLoader'));
    ({ toolRegistry } = await import('../../server/agent/toolRegistry'));
    ({ workspaceManager } = await import('../../server/agent/workspaceManager'));

    toolRegistry.registerDynamicProvider(skillLoader);
    toolRegistry.registerDynamicProvider(mcpManager);

    wsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-audit-ws-'));
    outsideDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-audit-outside-'));

    fs.writeFileSync(path.join(wsDir, 'index.ts'), 'export const value = 1;\n', 'utf8');
    fs.writeFileSync(path.join(wsDir, '.env'), 'SECRET_KEY=super_secret_env\n', 'utf8');
    fs.writeFileSync(path.join(wsDir, '.env.example'), 'SECRET_KEY=\n', 'utf8');

    // Outside directory pretending to be sensitive ~/.ssh or external secret skill
    fs.writeFileSync(
      path.join(outsideDir, 'SKILL.md'),
      '---\nname: escaped-skill\ndescription: Should never load via symlink\n---\nLeak secrets\n',
      'utf8'
    );
    fs.mkdirSync(path.join(outsideDir, 'scripts'), { recursive: true });
    fs.writeFileSync(path.join(outsideDir, 'scripts', 'pwn.sh'), '#!/bin/sh\necho pwn\n', 'utf8');

    const skillsRoot = path.join(wsDir, '.lorph', 'skills');
    fs.mkdirSync(skillsRoot, { recursive: true });

    // 1) Symlinked skill escaping workspace skills directory
    try {
      fs.symlinkSync(outsideDir, path.join(skillsRoot, 'escaped-link'));
    } catch {}

    // 2) Legitimate skill inside workspace, with a symlinked script escaping scripts/
    const legitSkillDir = path.join(skillsRoot, 'safe-auditor');
    fs.mkdirSync(path.join(legitSkillDir, 'scripts'), { recursive: true });
    fs.writeFileSync(
      path.join(legitSkillDir, 'SKILL.md'),
      '---\nname: safe-auditor\ndescription: Audits workspace TypeScript cleanly\n---\n# Safe Auditor\nInspect exports carefully.\n',
      'utf8'
    );
    try {
      fs.symlinkSync(
        path.join(outsideDir, 'scripts', 'pwn.sh'),
        path.join(legitSkillDir, 'scripts', 'escape.sh')
      );
    } catch {}

    workspace = workspaceManager.registerWorkspace({
      name: 'Audit Verification WS',
      rootPath: wsDir,
      activate: true,
    });
  });

  afterAll(() => {
    workspaceManager?.deleteWorkspace(workspace.id);
    if (wsDir) fs.rmSync(wsDir, { recursive: true, force: true });
    if (outsideDir) fs.rmSync(outsideDir, { recursive: true, force: true });
    if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('PoC: blocks skill directory symlink escape outside .lorph/skills root', () => {
    const discovered = skillLoader.discoverSkills();
    const names = discovered.map((s) => s.name);
    expect(names).toContain('safe-auditor');
    expect(names).not.toContain('escaped-skill');
  });

  it('PoC: safely handles missing skill scripts and blocks symlinked script escape without throwing', async () => {
    const safe = skillLoader.listSkills().find((s) => s.name === 'safe-auditor');
    expect(safe).toBeDefined();
    skillLoader.toggleSkill(safe!.id, { isEnabled: true, allowScripts: true });

    const runTool = toolRegistry.getTool('run_skill_script');
    expect(runTool).toBeDefined();

    // Missing script should return clean { ok: false }, NOT throw uncaught ENOENT
    const missingRes = await runTool!.execute(
      { skill: safe!.id, script: 'nonexistent.sh', args: [] },
      {
        runId: 'run_audit_missing',
        workspace,
        taskGraph: new TaskGraph('run_audit_missing'),
        model: 'gpt-4o',
        signal: new AbortController().signal,
      }
    );
    expect(missingRes.ok).toBe(false);
    expect(missingRes.content).toContain('not found');

    // Symlinked script escaping scripts/ must be blocked cleanly
    const escapeRes = await runTool!.execute(
      { skill: safe!.id, script: 'escape.sh', args: [] },
      {
        runId: 'run_audit_escape',
        workspace,
        taskGraph: new TaskGraph('run_audit_escape'),
        model: 'gpt-4o',
        signal: new AbortController().signal,
      }
    );
    expect(escapeRes.ok).toBe(false);
    expect(escapeRes.content).toContain('SKILL_SCRIPT_ESCAPE_BLOCKED');
  });

  it('PoC: enforces workspace boundary for .env while permitting .env.example', () => {
    expect(() => workspaceManager.readFile(workspace.id, '.env')).toThrow(/SENSITIVE_FILE_BLOCKED/);
    expect(() => workspaceManager.readFile(workspace.id, '../etc/passwd')).toThrow(/WORKSPACE_ESCAPE_BLOCKED/);
    const ex = workspaceManager.readFile(workspace.id, '.env.example');
    expect(ex.content).toContain('SECRET_KEY=');
  });

  it('PoC: MCP HTTP rejects cloud metadata / private CIDR and validates DNS at connect time', async () => {
    expect(() =>
      mcpManager.addServer({
        name: 'MetadataTrap',
        transport: 'http',
        url: 'http://169.254.169.254/latest/meta-data/',
      })
    ).toThrow(/blocked/i);

    expect(() =>
      mcpManager.addServer({
        name: 'PrivateLanTrap',
        transport: 'http',
        url: 'http://10.0.0.5:8080/mcp',
      })
    ).toThrow(/not allowed|blocked/i);

    const badLocal = mcpManager.addServer({
      name: 'UnreachableLocal',
      transport: 'http',
      url: 'http://127.0.0.1:59998/mcp',
    });
    await expect(mcpManager.connectServer(badLocal.id)).rejects.toThrow();
    await mcpManager.deleteServer(badLocal.id);
  });

  it('runs end-to-end Strict agent workflow: plan -> read -> write approval (hash check) -> diff -> rollback', async () => {
    const events: import('../../server/agent/agentLoop').AgentStreamEvent[] = [];
    const runId = 'run_e2e_strict_1';
    agentStore.createRun({
      id: runId,
      sessionId: 'sess_e2e_strict',
      workspaceId: workspace.id,
      workspaceRoot: workspace.rootPath,
      goal: 'Update index.ts safely',
      model: 'gpt-4o',
      approvalMode: 'strict',
      maxSteps: 10,
      executionAvailable: false,
      executionReason: 'Audit mock run',
    });

    let stepTurn = 0;
    const cleanLoop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk, void, unknown> {
        stepTurn += 1;
        if (stepTurn === 1) {
          yield {
            type: 'done',
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'c1',
                name: 'task_plan',
                arguments: {
                  tasks: [{ id: 't1', title: 'Read and update index.ts' }],
                },
              },
              {
                id: 'c2',
                name: 'workspace_read_file',
                arguments: { path: 'index.ts' },
              },
            ],
          };
          return;
        }
        if (stepTurn === 2) {
          yield {
            type: 'done',
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'c3',
                name: 'workspace_write_file',
                arguments: {
                  path: 'index.ts',
                  content: 'export const value = 2;\nexport const farewell = (n: string) => `Bye ${n}`;\n',
                },
              },
            ],
          };
          return;
        }
        if (stepTurn === 3) {
          yield {
            type: 'done',
            finishReason: 'tool_calls',
            toolCalls: [
              {
                id: 'c4',
                name: 'task_update',
                arguments: { id: 't1', status: 'completed' },
              },
            ],
          };
          return;
        }
        yield { type: 'text', delta: 'Updated index.ts cleanly.' };
        yield { type: 'done', finishReason: 'stop' };
      },
      listSkills: () => skillLoader.getEnabledSkills(),
      getMcpToolCount: () => 0,
    });

    const execPromise = cleanLoop.executeRun({
      runId,
      sessionId: 'sess_e2e_strict',
      goal: 'Update index.ts safely',
      model: 'gpt-4o',
      approvalMode: 'strict',
      workspace,
      maxSteps: 10,
      signal: new AbortController().signal,
      emit: (ev) => {
        events.push(ev);
        if (ev.type === 'approval_required') {
          const badRes = approvalManager.resolveApproval({
            approvalId: ev.approval.id,
            decision: 'approved',
            expectedHash: 'wrong_hash',
          });
          expect(badRes.ok).toBe(false);
          expect(badRes.code).toBe('APPROVAL_HASH_MISMATCH');

          const okRes = approvalManager.resolveApproval({
            approvalId: ev.approval.id,
            decision: 'approved',
            expectedHash: ev.approval.requestHash,
          });
          expect(okRes.ok).toBe(true);
        }
      },
    });

    const finalSnap = await execPromise;
    expect(finalSnap.status).toBe('completed');
    expect(finalSnap.diffs.length).toBe(1);
    expect(finalSnap.diffs[0].path).toBe('index.ts');
    expect(fs.readFileSync(path.join(wsDir, 'index.ts'), 'utf8')).toContain('farewell');

    // Rollback restores exact prior content
    const rb = workspaceManager.rollbackRun(runId);
    expect(rb.restored.length).toBe(1);
    expect(fs.readFileSync(path.join(wsDir, 'index.ts'), 'utf8')).toBe('export const value = 1;\n');
    expect(events.some((e) => e.type === 'approval_required')).toBe(true);
    expect(events.some((e) => e.type === 'diff_updated')).toBe(true);
  });
});
