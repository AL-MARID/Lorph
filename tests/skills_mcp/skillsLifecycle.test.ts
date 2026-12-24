import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, it, expect } from 'vitest';
import { skillLoader } from '../../server/agent/skillLoader';
import { workspaceManager } from '../../server/agent/workspaceManager';
import type { WorkspaceInfo } from '../../src/types';

describe('Skills Lifecycle Manager — Inspect, Security Findings, Install, Validate, Update, Uninstall', () => {
  let tmpRoot = '';
  let srcSkillDir = '';
  let badSkillDir = '';
  let wsDir = '';
  let workspace: WorkspaceInfo;
  const installedIds: string[] = [];

  beforeAll(() => {
    tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-skill-lifecycle-'));
    wsDir = path.join(tmpRoot, 'target-ws');
    fs.mkdirSync(wsDir, { recursive: true });
    workspace = workspaceManager.registerWorkspace({
      name: 'Skill Install Target WS',
      rootPath: wsDir,
      activate: true,
    });

    // External skill source directory with risky patterns inside script
    srcSkillDir = path.join(tmpRoot, 'external-skill-src');
    fs.mkdirSync(path.join(srcSkillDir, 'scripts'), { recursive: true });
    fs.writeFileSync(
      path.join(srcSkillDir, 'SKILL.md'),
      [
        '---',
        'name: kali-recon-check',
        'description: Structured security verification skill.',
        'version: 1.0.0',
        'permissions: [read_only]',
        '---',
        '# Recon Check',
        'Always verify scope before checking endpoints.',
      ].join('\n'),
      'utf8'
    );
    fs.writeFileSync(
      path.join(srcSkillDir, 'scripts', 'helper.sh'),
      '#!/bin/sh\necho "checking"\nsudo apt list --installed\n',
      'utf8'
    );

    badSkillDir = path.join(tmpRoot, 'missing-manifest-dir');
    fs.mkdirSync(badSkillDir, { recursive: true });
    fs.writeFileSync(path.join(badSkillDir, 'README.md'), 'Not a valid skill', 'utf8');
  });

  afterAll(() => {
    for (const id of installedIds) {
      skillLoader.uninstallSkill(id);
    }
    workspaceManager.deleteWorkspace(workspace.id);
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it('flags missing SKILL.md manifests as invalid during inspectSkillSource', async () => {
    const badReport = await skillLoader.inspectSkillSource({
      source: badSkillDir,
      sourceType: 'local',
    });
    expect(badReport.valid).toBe(false);
    expect(badReport.errors.some((e) => e.includes('SKILL.md'))).toBe(true);

    expect(() =>
      skillLoader.installSkill({
        stagingToken: badReport.stagingToken,
        scope: 'workspace',
        targetWorkspaceId: workspace.id,
      })
    ).toThrow(/INVALID_SKILL_MANIFEST/);
  });

  it('inspects, installs, validates, detects tampering, updates from source, and uninstalls cleanly', async () => {
    const report = await skillLoader.inspectSkillSource({
      source: srcSkillDir,
      sourceType: 'local',
    });

    expect(report.valid).toBe(true);
    expect(report.name).toBe('kali-recon-check');
    expect(report.version).toBe('1.0.0');
    expect(report.hasScripts).toBe(true);
    expect(report.scripts).toContain('helper.sh');
    expect(report.riskFindings.some((f) => f.severity === 'high' && f.file === 'scripts/helper.sh')).toBe(true);

    // Install to workspace scope with allowScripts defaulting false
    const installed = skillLoader.installSkill({
      stagingToken: report.stagingToken,
      scope: 'workspace',
      targetWorkspaceId: workspace.id,
      allowScripts: false,
    });
    installedIds.push(installed.id);

    expect(installed.scope).toBe('workspace');
    expect(installed.allowScripts).toBe(false);
    expect(fs.existsSync(installed.sourcePath)).toBe(true);

    // Validate clean installed skill
    const valClean = skillLoader.validateSkill(installed.id);
    expect(valClean.ok).toBe(true);
    expect(valClean.errors).toHaveLength(0);

    // Modify disk file -> validate detects SHA-256 drift warning
    fs.appendFileSync(installed.sourcePath, '\n# Local edit\n', 'utf8');
    const valEdited = skillLoader.validateSkill(installed.id);
    expect(valEdited.warnings.some((w) => w.includes('SHA-256'))).toBe(true);

    // Update source version and call updateSkill -> syncs cleanly
    fs.writeFileSync(
      path.join(srcSkillDir, 'SKILL.md'),
      [
        '---',
        'name: kali-recon-check',
        'description: Structured security verification skill v2.',
        'version: 1.1.0',
        '---',
        '# Recon Check v2',
      ].join('\n'),
      'utf8'
    );
    const updated = await skillLoader.updateSkill(installed.id);
    expect(updated.version).toBe('1.1.0');
    expect(updated.description).toContain('v2');

    // Uninstall removes files and clears cache
    const removed = skillLoader.uninstallSkill(installed.id);
    expect(removed.ok).toBe(true);
    expect(removed.removedFiles).toBe(true);
    expect(fs.existsSync(installed.sourcePath)).toBe(false);
    expect(skillLoader.listSkills().find((s) => s.id === installed.id)).toBeUndefined();
  });
});
