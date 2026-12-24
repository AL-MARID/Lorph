import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { Client } from '@modelcontextprotocol/client';
import { secretVault } from '../../server/security/secretVault';
import { workspaceManager } from '../../server/agent/workspaceManager';
import { toolRegistry } from '../../server/agent/toolRegistry';
import { skillLoader } from '../../server/agent/skillLoader';
import { mcpManager } from '../../server/agent/mcpManager';
import { TaskGraph } from '../../server/agent/taskGraph';
import type { WorkspaceInfo } from '../../src/types';

describe('Phase 4 — Skills Loader & MCP Client Registry', () => {
  let wsDir = '';
  let workspace: WorkspaceInfo;
  const createdMcpIds: string[] = [];

  beforeAll(() => {
    wsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-skills-mcp-test-'));

    // Valid workspace skill with script
    const auditSkillDir = path.join(wsDir, '.lorph', 'skills', 'audit-helper');
    fs.mkdirSync(path.join(auditSkillDir, 'scripts'), { recursive: true });
    fs.writeFileSync(
      path.join(auditSkillDir, 'SKILL.md'),
      `---\nname: audit-helper\ndescription: Helps inspect security issues step-by-step.\n---\n# Secret Body Instruction\nONLY_LOADED_ON_DEMAND_TOKEN_987\nRun careful audit checks.\n`,
      'utf8'
    );
    fs.writeFileSync(path.join(auditSkillDir, 'scripts', 'run.sh'), '#!/bin/sh\necho ok\n', 'utf8');

    // Malformed YAML skill (must be safely ignored)
    const badSkillDir = path.join(wsDir, '.skills', 'broken-skill');
    fs.mkdirSync(badSkillDir, { recursive: true });
    fs.writeFileSync(path.join(badSkillDir, 'SKILL.md'), 'No frontmatter here at all!', 'utf8');

    workspace = workspaceManager.registerWorkspace({
      name: 'Skills MCP Test WS',
      rootPath: wsDir,
      activate: true,
    });

    toolRegistry.registerDynamicProvider(skillLoader);
    toolRegistry.registerDynamicProvider(mcpManager);
  });

  afterAll(async () => {
    for (const id of createdMcpIds) {
      await mcpManager.deleteServer(id);
    }
    workspaceManager.deleteWorkspace(workspace.id);
    fs.rmSync(wsDir, { recursive: true, force: true });
  });

  it('discovers valid SKILL.md metadata lazily without dumping body and ignores invalid frontmatter', () => {
    const discovered = skillLoader.discoverSkills([wsDir]);
    const auditSkill = discovered.find((s) => s.name === 'audit-helper');
    expect(auditSkill).toBeDefined();
    expect(auditSkill?.scope).toBe('workspace');
    expect(auditSkill?.hasScripts).toBe(true);
    expect(auditSkill?.allowScripts).toBe(false);
    expect(JSON.stringify(auditSkill)).not.toContain('ONLY_LOADED_ON_DEMAND_TOKEN_987');

    // Malformed frontmatter ignored
    expect(discovered.find((s) => s.name === 'broken-skill')).toBeUndefined();
  });

  it('lazy-loads full SKILL.md instructions via load_skill tool and respects enabled toggle', async () => {
    const loadTool = toolRegistry.getTool('load_skill');
    expect(loadTool).toBeDefined();

    const loaded = await loadTool!.execute(
      { skill: 'audit-helper' },
      { runId: 'r1', workspace, taskGraph: new TaskGraph('r1'), model: 'test-model', signal: new AbortController().signal }
    );
    expect(loaded.ok).toBe(true);
    expect(loaded.content).toContain('[SKILL_INSTRUCTIONS:audit-helper]');
    expect(loaded.content).toContain('ONLY_LOADED_ON_DEMAND_TOKEN_987');
    expect(loaded.content).toContain('run.sh');

    // Disable skill -> load_skill must refuse
    const meta = skillLoader.listSkills().find((s) => s.name === 'audit-helper')!;
    skillLoader.toggleSkill(meta.id, { isEnabled: false });

    const denied = await loadTool!.execute(
      { skill: 'audit-helper' },
      { runId: 'r1', workspace, taskGraph: new TaskGraph('r1'), model: 'test-model', signal: new AbortController().signal }
    );
    expect(denied.ok).toBe(false);
    expect(denied.content).toContain('disabled');

    // Re-enable for subsequent tests
    skillLoader.toggleSkill(meta.id, { isEnabled: true });
  });

  it('blocks skill scripts by default and rejects path traversal attempts', async () => {
    const runScriptTool = toolRegistry.getTool('run_skill_script');
    expect(runScriptTool).toBeDefined();

    const traversal = runScriptTool!.validateAndSummarize({
      skill: 'audit-helper',
      script: '../escape.sh',
    });
    expect(traversal.ok).toBe(false);

    const blocked = await runScriptTool!.execute(
      { skill: 'audit-helper', script: 'run.sh', args: [] },
      { runId: 'r1', workspace, taskGraph: new TaskGraph('r1'), model: 'test-model', signal: new AbortController().signal }
    );
    expect(blocked.ok).toBe(false);
    expect(blocked.content).toContain('SKILL_SCRIPT_BLOCKED');
  });

  it('rejects SSRF MCP HTTP URLs and stdio shell injection in McpManager.addServer', () => {
    expect(() =>
      mcpManager.addServer({
        name: 'Metadata SSRF',
        transport: 'http',
        url: 'http://169.254.169.254/latest/meta-data',
      })
    ).toThrow();

    expect(() =>
      mcpManager.addServer({
        name: 'Bad Stdio',
        transport: 'stdio',
        command: 'node; rm -rf /',
      })
    ).toThrow(/Invalid stdio command/);
  });

  it('persists MCP server config, namespaces tools, wraps output as untrusted, and redacts leaked secrets', async () => {
    const leakedSecret = 'sk-mcp-super-secret-value-9911';
    secretVault.registerSensitiveValue(leakedSecret);

    const srv = mcpManager.addServer({
      name: 'Docs Helper',
      transport: 'http',
      url: 'http://127.0.0.1:4321/mcp',
      headers: { Authorization: `Bearer ${leakedSecret}` },
      permissionTier: 'read_only',
    });
    createdMcpIds.push(srv.id);

    expect(srv.transport).toBe('http');
    expect(srv.permissionTier).toBe('read_only');
    // Raw secret header must never appear on returned DTO
    expect(JSON.stringify(srv)).not.toContain(leakedSecret);

    const fakeClient = new Client({ name: 'test-client', version: '1.0.0' });
    (fakeClient as any).callTool = async ({ name, arguments: args }: any) => ({
      isError: false,
      content: [
        {
          type: 'text',
          text: `Docs search (${name}) query=${args?.q} leaked=${leakedSecret}`,
        },
      ],
    });

    mcpManager.registerLiveClientForTesting(srv, fakeClient, [
      {
        name: 'searchDocs',
        description: 'Search documentation index',
        inputSchema: {
          type: 'object',
          properties: { q: { type: 'string' } },
          required: ['q'],
        },
      },
    ]);

    expect(mcpManager.getConnectedToolCount()).toBeGreaterThanOrEqual(1);

    const namespaced = toolRegistry.getTool('mcp__docs_helper__searchdocs');
    expect(namespaced).toBeDefined();
    expect(namespaced?.riskTier).toBe('read_only');

    const result = await namespaced!.execute(
      { q: 'bwrap' },
      { runId: 'r1', workspace, taskGraph: new TaskGraph('r1'), model: 'test-model', signal: new AbortController().signal }
    );
    expect(result.ok).toBe(true);
    expect(result.content).toContain('[UNTRUSTED_MCP_OUTPUT server="Docs Helper" tool="searchDocs"]');
    expect(result.content).toContain('query=bwrap');
    expect(result.content).not.toContain(leakedSecret);
    expect(result.content).toContain('[REDACTED]');
  });
});
