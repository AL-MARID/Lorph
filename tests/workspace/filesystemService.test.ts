import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { filesystemService } from '../../server/agent/filesystemService';
import { workspaceManager } from '../../server/agent/workspaceManager';

describe('Independent OS Filesystem Service & Multi-Workspace Support', () => {
  let tmpRoot = '';
  let externalDir = '';
  let restrictedDir = '';
  let createdWsIds: string[] = [];

  beforeAll(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-fs-service-test-'));
    externalDir = path.join(tmpRoot, 'external-playground');
    fs.mkdirSync(path.join(externalDir, 'nested'), { recursive: true });
    fs.writeFileSync(path.join(externalDir, 'notes.txt'), 'hello world\nline 2\n', 'utf8');
    fs.writeFileSync(path.join(externalDir, 'script.py'), 'print("kali")\n', 'utf8');
    fs.writeFileSync(path.join(externalDir, 'deploy.sh'), '#!/bin/sh\necho hi\n', 'utf8');
    fs.writeFileSync(path.join(externalDir, 'config.yaml'), 'port: 3000\n', 'utf8');
    fs.writeFileSync(path.join(externalDir, '.hiddenrc'), 'export TEST=1\n', 'utf8');
    fs.writeFileSync(path.join(externalDir, '.env'), 'SECRET_KEY=topsecret\n', 'utf8');
    fs.writeFileSync(path.join(externalDir, 'nested', 'deep.conf'), 'mode=safe\n', 'utf8');

    // Create symlink loop to verify traversal guard never hangs
    try {
      fs.symlinkSync(externalDir, path.join(externalDir, 'nested', 'loop_back'));
    } catch {}

    // Restricted directory for EACCES test (only active when not root)
    restrictedDir = path.join(tmpRoot, 'no-read-dir');
    fs.mkdirSync(restrictedDir, { recursive: true });
    fs.writeFileSync(path.join(restrictedDir, 'secret.txt'), 'blocked\n', 'utf8');
    try {
      fs.chmodSync(restrictedDir, 0o000);
    } catch {}
  });

  afterAll(() => {
    for (const id of createdWsIds) {
      workspaceManager.deleteWorkspace(id);
    }
    try {
      fs.chmodSync(restrictedDir, 0o755);
    } catch {}
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('lists directories with all extensions, respects dotfiles toggle, pagination, and AbortSignal without any workspace', () => {
    // Hidden excluded by default
    const hiddenOff = filesystemService.listDirectory({
      dirPath: externalDir,
      includeHidden: false,
      limit: 10,
    });
    const namesOff = hiddenOff.entries.map((e) => e.name);
    expect(namesOff).toContain('nested');
    expect(namesOff).toContain('notes.txt');
    expect(namesOff).toContain('script.py');
    expect(namesOff).toContain('deploy.sh');
    expect(namesOff).toContain('config.yaml');
    expect(namesOff).not.toContain('.hiddenrc');

    // Hidden included when requested (.env flagged restricted)
    const hiddenOn = filesystemService.listDirectory({
      dirPath: externalDir,
      includeHidden: true,
    });
    expect(hiddenOn.entries.map((e) => e.name)).toContain('.hiddenrc');
    const envEntry = hiddenOn.entries.find((e) => e.name === '.env');
    expect(envEntry?.restricted).toBe(true);
    expect(envEntry?.readable).toBe(false);

    // Pagination check
    const page1 = filesystemService.listDirectory({ dirPath: externalDir, limit: 2, cursor: 0 });
    expect(page1.entries.length).toBeLessThanOrEqual(hiddenOff.totalCount);

    // AbortSignal check
    const ac = new AbortController();
    ac.abort();
    expect(() =>
      filesystemService.listDirectory({ dirPath: externalDir, signal: ac.signal })
    ).toThrow('FS_ABORTED');
  });

  it('handles permission-denied directories gracefully and prevents symlink loops in search', () => {
    const isRoot = typeof process.getuid === 'function' && process.getuid() === 0;
    if (!isRoot) {
      const denied = filesystemService.listDirectory({ dirPath: restrictedDir });
      expect(denied.permissionError).toBeTruthy();
      expect(denied.entries).toHaveLength(0);
    }

    const searchRes = filesystemService.searchEntries({
      rootPath: externalDir,
      query: 'deep.conf',
      maxDepth: 4,
    });
    expect(searchRes.entries.some((e) => e.name === 'deep.conf')).toBe(true);
  });

  it('reads OS files independently of workspace, blocks sensitive secrets, and performs external writes with diffs', () => {
    const readRes = filesystemService.readSystemFile({
      filePath: path.join(externalDir, 'notes.txt'),
    });
    expect(readRes.content).toContain('hello world');
    expect(readRes.totalLines).toBeGreaterThanOrEqual(2);
    expect(readRes.sha256).toHaveLength(64);

    // Sensitive file block
    expect(() =>
      filesystemService.readSystemFile({ filePath: path.join(externalDir, '.env') })
    ).toThrow(/SENSITIVE_FILE_BLOCKED/);

    // External mkdir & file write
    const outDir = path.join(tmpRoot, 'created-outside-ws');
    const mk = filesystemService.createExternalDirectory(outDir);
    expect(mk.created).toBe(true);

    const outFile = path.join(outDir, 'hello.md');
    const wr1 = filesystemService.writeExternalFile({
      filePath: outFile,
      content: '# Initial\n',
      runId: 'run_ext_diff_1',
    });
    expect(wr1.action).toBe('created');

    // SHA-256 mismatch protection
    expect(() =>
      filesystemService.writeExternalFile({
        filePath: outFile,
        content: '# Stale overwrite\n',
        expectedSha256: 'deadbeef',
        runId: 'run_ext_diff_1',
      })
    ).toThrow(/CONFLICT_SHA256/);

    const wr2 = filesystemService.writeExternalFile({
      filePath: outFile,
      content: '# Updated\nLine 2\n',
      expectedSha256: wr1.sha256,
      runId: 'run_ext_diff_1',
    });
    expect(wr2.action).toBe('modified');

    const diffs = filesystemService.getExternalDiffs('run_ext_diff_1');
    expect(diffs).toHaveLength(1);
    expect(diffs[0].path).toBe(fs.realpathSync(outFile));

    // Protected system directory write block
    expect(() =>
      filesystemService.writeExternalFile({
        filePath: '/etc/shadow',
        content: 'nope',
      })
    ).toThrow(/SENSITIVE_FILE_BLOCKED|PROTECTED_SYSTEM_PATH/);
  });

  it('supports multi-workspace registration for both folders and individual files without touching disk on delete', () => {
    const singleFile = path.join(externalDir, 'script.py');
    const wsDirItem = workspaceManager.registerWorkspace({
      rootPath: externalDir,
      name: 'Multi Folder WS',
      activate: true,
      selectedForTask: true,
    });
    const wsFileItem = workspaceManager.registerWorkspace({
      rootPath: singleFile,
      name: 'Single Python Context',
      activate: false,
      selectedForTask: true,
    });
    createdWsIds.push(wsDirItem.id, wsFileItem.id);

    expect(wsDirItem.entryType).toBe('directory');
    expect(wsFileItem.entryType).toBe('file');

    const updatedSelection = workspaceManager.setWorkspaceSelection(
      [wsDirItem.id, wsFileItem.id],
      wsDirItem.id
    );
    const selectedIds = updatedSelection.filter((w) => w.selectedForTask).map((w) => w.id);
    expect(selectedIds).toContain(wsDirItem.id);
    expect(selectedIds).toContain(wsFileItem.id);

    // Unregistering workspace never deletes actual disk files
    workspaceManager.deleteWorkspace(wsFileItem.id);
    createdWsIds = createdWsIds.filter((id) => id !== wsFileItem.id);
    expect(fs.existsSync(singleFile)).toBe(true);
  });
});
