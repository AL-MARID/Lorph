import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { createTwoFilesPatch } from 'diff';
import { workspaceManager } from '../../server/agent/workspaceManager';
import { LocalExecutionBackend } from '../../server/agent/localExecutionBackend';
import { ExecutionService } from '../../server/agent/executionService';

describe('Phase 2 — WorkspaceManager & LocalExecutionBackend', () => {
  let tempRoot = '';
  let outsideFile = '';
  let workspaceId = '';

  beforeAll(() => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-ws-test-'));
    outsideFile = path.join(os.tmpdir(), `lorph-outside-${Date.now()}.txt`);
    fs.writeFileSync(outsideFile, 'OUTSIDE_SECRET', 'utf8');

    fs.writeFileSync(path.join(tempRoot, 'README.md'), 'Hello\nWorld\nLine 3\n', 'utf8');
    fs.writeFileSync(path.join(tempRoot, '.env'), 'API_KEY=supersecret\n', 'utf8');
    fs.writeFileSync(path.join(tempRoot, '.env.example'), 'LORPH_BIND_HOST=127.0.0.1\n', 'utf8');
    fs.mkdirSync(path.join(tempRoot, 'src'), { recursive: true });
    fs.writeFileSync(path.join(tempRoot, 'src', 'index.ts'), 'export const value = 1;\n', 'utf8');

    try {
      fs.symlinkSync(outsideFile, path.join(tempRoot, 'escape-symlink.txt'));
    } catch {}

    const ws = workspaceManager.registerWorkspace({
      name: 'Phase 2 Test WS',
      rootPath: tempRoot,
      activate: true,
    });
    workspaceId = ws.id;
  });

  afterAll(() => {
    if (workspaceId) workspaceManager.deleteWorkspace(workspaceId);
    fs.rmSync(tempRoot, { recursive: true, force: true });
    fs.rmSync(outsideFile, { force: true });
  });

  it('rejects system root paths from being registered as workspaces', () => {
    expect(() => workspaceManager.registerWorkspace({ rootPath: '/' })).toThrow(/System root directory/);
    expect(() => workspaceManager.registerWorkspace({ rootPath: '/etc' })).toThrow(/System root directory/);
  });

  it('blocks path traversal and symlink escapes outside workspace root', () => {
    expect(() => workspaceManager.readFile(workspaceId, '../etc/passwd')).toThrow(/WORKSPACE_ESCAPE_BLOCKED/);
    expect(() => workspaceManager.writeFile(workspaceId, '../../evil.txt', 'x')).toThrow(/WORKSPACE_ESCAPE_BLOCKED/);
    if (fs.existsSync(path.join(tempRoot, 'escape-symlink.txt'))) {
      expect(() => workspaceManager.readFile(workspaceId, 'escape-symlink.txt')).toThrow(/WORKSPACE_ESCAPE_BLOCKED/);
    }
  });

  it('blocks sensitive secret files (.env, .key, id_rsa) while allowing .env.example', () => {
    expect(() => workspaceManager.readFile(workspaceId, '.env')).toThrow(/SENSITIVE_FILE_BLOCKED/);
    expect(() => workspaceManager.writeFile(workspaceId, 'server.key', 'SECRET')).toThrow(/SENSITIVE_FILE_BLOCKED/);
    expect(() => workspaceManager.writeFile(workspaceId, '.ssh/id_rsa', 'KEY')).toThrow(/SENSITIVE_FILE_BLOCKED/);

    const example = workspaceManager.readFile(workspaceId, '.env.example');
    expect(example.content).toContain('LORPH_BIND_HOST=127.0.0.1');
  });

  it('enforces SHA-256 optimistic concurrency, applies unified patches, and supports run rollback', () => {
    const initial = workspaceManager.readFile(workspaceId, 'src/index.ts');
    expect(initial.content).toContain('export const value = 1;');

    expect(() =>
      workspaceManager.writeFile(workspaceId, 'src/index.ts', 'changed', { expectedSha256: 'wrong_hash' })
    ).toThrow(/CONFLICT_SHA256/);

    const patch = createTwoFilesPatch(
      'a/src/index.ts',
      'b/src/index.ts',
      initial.content + '\n',
      'export const value = 42;\n',
      '',
      ''
    );

    const runId = 'run_phase2_test';
    const patched = workspaceManager.applyUnifiedPatch(workspaceId, 'src/index.ts', patch, {
      expectedSha256: initial.sha256,
      runId,
    });
    expect(patched.additions).toBeGreaterThanOrEqual(1);
    expect(workspaceManager.readFile(workspaceId, 'src/index.ts').content).toContain('value = 42');

    // Create another file in the same run
    workspaceManager.writeFile(workspaceId, 'src/newFile.ts', 'export const extra = true;\n', { runId });
    expect(fs.existsSync(path.join(tempRoot, 'src', 'newFile.ts'))).toBe(true);
    expect(workspaceManager.getRunDiffs(runId)).toHaveLength(2);

    // Rollback full run
    const rolled = workspaceManager.rollbackRun(runId);
    expect(rolled.errors).toHaveLength(0);
    expect(workspaceManager.readFile(workspaceId, 'src/index.ts').content).toContain('value = 1');
    expect(fs.existsSync(path.join(tempRoot, 'src', 'newFile.ts'))).toBe(false);
  });

  it('searches and lists non-sensitive files within the workspace', () => {
    const listed = workspaceManager.listFiles(workspaceId);
    const paths = listed.map((e) => e.path);
    expect(paths).toContain('README.md');
    expect(paths).toContain('src/index.ts');
    expect(paths).not.toContain('.env');

    const hits = workspaceManager.searchFiles(workspaceId, 'value');
    expect(hits.some((h) => h.path === 'src/index.ts')).toBe(true);
  });

  it('LocalExecutionBackend probes host cleanly and refuses fail-closed when running as root or without bwrap', async () => {
    const backend = new LocalExecutionBackend();
    const svc = new ExecutionService(backend);
    const caps = await svc.getCapabilities(true);

    expect(['local_bwrap', 'local_isolated_worker', 'local_supervised']).toContain(caps.backendName);
    if (caps.backendName === 'local_bwrap' && (caps.isRoot || !caps.bwrapAvailable)) {
      expect(caps.executionAvailable).toBe(false);
      expect(caps.reason).toBeTruthy();

      const res = await svc.execute({
        workspaceRoot: tempRoot,
        command: 'echo SHOULD_NEVER_RUN',
      });
      expect(res.ok).toBe(false);
      expect(['EXECUTION_UNAVAILABLE_ROOT', 'EXECUTION_UNAVAILABLE_NO_BWRAP', 'EXECUTION_UNAVAILABLE']).toContain(
        res.code
      );
      expect(res.stdout).toBe('');
    }
  });
});
