import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { StructuredStreamChunk } from '../../src/types';
import { isConversationalFillerQuestion } from '../../shared/relatedQuestions';

describe('LORPH Comprehensive 10-Phase Engineering Audit Suite', () => {
  let tempRoot = '';
  let workspaceDir = '';

  let classifyProviderFailure: typeof import('../../server/providerScheduler').classifyProviderFailure;
  let getProviderCapability: typeof import('../../server/providerScheduler').getProviderCapability;
  let isCleanResearchUrl: typeof import('../../server/deepResearch').isCleanResearchUrl;
  let scoreResearchCandidate: typeof import('../../server/deepResearch').scoreResearchCandidate;

  let storageDb: typeof import('../../server/storageDb').storageDb;
  let enqueueMemoryProfileUpdate: typeof import('../../server/memoryAndTitleEngine').enqueueMemoryProfileUpdate;
  let buildCrossModelMemoryPromptBlock: typeof import('../../server/memoryAndTitleEngine').buildCrossModelMemoryPromptBlock;
  let streamSurgicalChatTitle: typeof import('../../server/memoryAndTitleEngine').streamSurgicalChatTitle;
  let buildDeterministicFallbackTitle: typeof import('../../server/memoryAndTitleEngine').buildDeterministicFallbackTitle;

  let workspaceManager: typeof import('../../server/agent/workspaceManager').workspaceManager;
  let filesystemService: typeof import('../../server/agent/filesystemService').filesystemService;
  let isSensitivePath: typeof import('../../server/agent/filesystemService').isSensitivePath;
  let toolRegistry: typeof import('../../server/agent/toolRegistry').toolRegistry;
  let policyEngine: typeof import('../../server/agent/policyEngine').policyEngine;
  let approvalManager: typeof import('../../server/agent/approvalManager').approvalManager;
  let executionService: typeof import('../../server/agent/executionService').executionService;
  let AgentLoop: typeof import('../../server/agent/agentLoop').AgentLoop;
  let agentStore: typeof import('../../server/agent/agentStore').agentStore;
  let secretVault: typeof import('../../server/security/secretVault').secretVault;
  let llmRouter: typeof import('../../server/llmRouter').llmRouter;

  beforeAll(async () => {
    tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-comp-audit-'));
    workspaceDir = path.join(tempRoot, 'sample-workspace');
    fs.mkdirSync(path.join(workspaceDir, 'src'), { recursive: true });
    fs.writeFileSync(
      path.join(workspaceDir, 'package.json'),
      JSON.stringify({ name: 'audit-sample-app', version: '1.2.3', scripts: { test: 'vitest run' } }, null, 2),
      'utf8'
    );
    fs.writeFileSync(
      path.join(workspaceDir, 'src', 'config.ts'),
      'export const APP_MODE = "staging";\nexport const PORT = 3000;\n',
      'utf8'
    );
    fs.writeFileSync(
      path.join(workspaceDir, 'README.md'),
      '# Audit Sample App\nUsed for isolated agent verification.\n',
      'utf8'
    );

    process.env.LORPH_DB_PATH = path.join(tempRoot, 'audit.db');

    ({ classifyProviderFailure, getProviderCapability } = await import('../../server/providerScheduler'));
    ({ isCleanResearchUrl, scoreResearchCandidate } = await import('../../server/deepResearch'));
    ({ storageDb } = await import('../../server/storageDb'));
    ({
      enqueueMemoryProfileUpdate,
      buildCrossModelMemoryPromptBlock,
      streamSurgicalChatTitle,
      buildDeterministicFallbackTitle,
    } = await import('../../server/memoryAndTitleEngine'));

    ({ workspaceManager } = await import('../../server/agent/workspaceManager'));
    ({ filesystemService, isSensitivePath } = await import('../../server/agent/filesystemService'));
    ({ toolRegistry } = await import('../../server/agent/toolRegistry'));
    ({ policyEngine } = await import('../../server/agent/policyEngine'));
    ({ approvalManager } = await import('../../server/agent/approvalManager'));
    ({ executionService } = await import('../../server/agent/executionService'));
    ({ AgentLoop } = await import('../../server/agent/agentLoop'));
    ({ agentStore } = await import('../../server/agent/agentStore'));
    ({ secretVault } = await import('../../server/security/secretVault'));
    ({ llmRouter } = await import('../../server/llmRouter'));
  });

  afterAll(() => {
    if (tempRoot) {
      fs.rmSync(tempRoot, { recursive: true, force: true });
    }
  });

  describe('Phase 1-3: Context Isolation, Cumulative Memory, Follow-ups & Titles', () => {
    it('stores cumulative facts across updates, skips collapse to language_habit, and retrieves selectively by active topic', () => {
      const now = Date.now();
      const currentMem = storageDb.getUserMemory();
      storageDb.saveUserMemory({
        ...currentMem,
        version: 2,
        updatedAt: now,
        lastUpdatedByModel: 'test/audit',
        totalSessionsAnalyzed: 2,
        totalTurnsAnalyzed: 4,
        profileAr: 'مطور TypeScript يعمل على مصادقة JWT.',
        profileEn: 'TypeScript backend engineer maintaining JWT middleware.',
        compactContext: 'Backend engineer; prefers concise Arabic answers.',
        insightsCount: 4,
        structuredFacts: [
          {
            id: 'f1',
            sectionKey: 'identity',
            sectionAr: 'الهوية والخبرة',
            sectionEn: 'Identity & Background',
            category: 'identity',
            factType: 'stated_fact',
            factAr: 'مهندس برمجيات يعمل على TypeScript و Express',
            factEn: 'Software engineer working with TypeScript and Express APIs',
            updatedAt: now,
          },
          {
            id: 'f2',
            sectionKey: 'preference',
            sectionAr: 'تفضيلات التواصل',
            sectionEn: 'Communication Preferences',
            category: 'preference',
            factType: 'explicit_preference',
            factAr: 'يفضل إجابات عربية تقنية مباشرة بدون حشو',
            factEn: 'Prefers direct Arabic technical answers without filler',
            updatedAt: now,
          },
          {
            id: 'f3',
            sectionKey: 'projects',
            sectionAr: 'المشاريع النشطة',
            sectionEn: 'Active Projects',
            category: 'project',
            factType: 'stated_fact',
            factAr: 'يعمل على صيانة وحدة التحقق JWT في server.ts',
            factEn: 'Maintaining JWT authentication middleware in server.ts',
            updatedAt: now,
          },
          {
            id: 'f4',
            sectionKey: 'goals',
            sectionAr: 'الأهداف والاهتمامات',
            sectionEn: 'Personal Interests',
            category: 'goal',
            factType: 'stated_fact',
            factAr: 'يخطط لرحلة تسلق جبال الأطلس في نهاية الأسبوع',
            factEn: 'Planning weekend hiking trip to Atlas mountains',
            updatedAt: now,
          },
        ],
      });

      const reloaded = storageDb.getUserMemory();
      expect((reloaded.structuredFacts || []).length).toBeGreaterThanOrEqual(4);
      expect((reloaded.structuredFacts || []).some((f) => f.factType !== 'language_habit')).toBe(true);

      const jwtBlock = buildCrossModelMemoryPromptBlock('ar', 'كيف أصلح التحقق من JWT في الخادم؟');
      expect(jwtBlock).toContain('STRICT CONTEXT ISOLATION');
      expect(jwtBlock).toContain('JWT');
      expect(jwtBlock).not.toContain('Atlas mountains');

      const explicitMemoryBlockAr = buildCrossModelMemoryPromptBlock('ar', 'ماذا تعرف عني وعن مشاريعي واهتماماتي؟');
      expect(explicitMemoryBlockAr).toContain('جبال الأطلس');

      const explicitMemoryBlockEn = buildCrossModelMemoryPromptBlock('en', 'What do you know about me and my interests?');
      expect(explicitMemoryBlockEn).toContain('Atlas mountains');
    });

    it('enqueueMemoryProfileUpdate preserves prior structured facts cleanly when extraction hits non-existent model', async () => {
      const beforeCount = (storageDb.getUserMemory().structuredFacts || []).length;
      await enqueueMemoryProfileUpdate({
        sessionId: 'audit-mem-s1',
        sessionTitle: 'تطوير واجهات React',
        userMessage: 'أنا مطور واجهات أستخدم React و Vite يومياً',
        assistantMessage: 'ممتاز، سأراعي ذلك.',
        mode: 'chat',
        model: 'ollama/nonexistent-test-model',
      }).catch(() => null);
      const after = storageDb.getUserMemory();
      expect((after.structuredFacts || []).length).toBeGreaterThanOrEqual(beforeCount);
    });

    it('refines placeholder greeting titles on first substantive turn while keeping unique non-verbatim intent titles', async () => {
      const greetingTitle = buildDeterministicFallbackTitle('السلام عليكم') || '';
      expect(greetingTitle.length).toBeGreaterThanOrEqual(4);

      const userPrompt = 'راجع أخطاء التوجيه في server/llmRouter.ts واقترح إصلاحاً';
      const substantive = buildDeterministicFallbackTitle(userPrompt) || '';
      expect(substantive.length).toBeGreaterThanOrEqual(6);
      expect(substantive).not.toBe(userPrompt);
      expect(substantive).not.toMatch(/كيف يمكنني مساعدتك/i);

      const sessNow = Date.now();
      storageDb.upsertSession({
        id: 'audit-title-refine-sess',
        title: 'تحية وبداية حوار',
        messages: [{ id: 'm_greet_1', role: 'user', content: 'مرحبا', timestamp: sessNow }],
        isTitleLocked: false,
        createdAt: sessNow,
        updatedAt: sessNow,
      });

      const chunks: string[] = [];
      for await (const ch of streamSurgicalChatTitle({
        sessionId: 'audit-title-refine-sess',
        userMessage: 'حلل مشاكل البحث المعمق في ملفات الخادم الآن',
        model: 'nonexistent/model',
      })) {
        chunks.push(ch);
      }
      const joined = chunks
        .map((c) => {
          try {
            const p = JSON.parse(c);
            return p.delta || p.title || '';
          } catch {
            return '';
          }
        })
        .join('');
      expect(joined.trim().length).toBeGreaterThan(0);
      expect(joined).not.toContain('تحية وبداية حوار');
    });

    it('rejects empty filler and assistant-voiced offers while accepting user-voiced follow-ups', () => {
      expect(isConversationalFillerQuestion('تفضل، أنا مستعد للمساعدة.')).toBe(true);
      expect(isConversationalFillerQuestion('كيف يمكنني مساعدتك اليوم؟')).toBe(true);
      expect(isConversationalFillerQuestion('How can I help further?')).toBe(true);
      expect(isConversationalFillerQuestion('هل تود أن أشرح آلية عزل السياق داخل server/memoryAndTitleEngine.ts؟')).toBe(true);
      expect(isConversationalFillerQuestion('Would you like me to trace why OVHcloud returns 429 during tool verification?')).toBe(true);
      expect(isConversationalFillerQuestion('اشرح آلية عزل السياق داخل server/memoryAndTitleEngine.ts بالتفصيل')).toBe(false);
      expect(isConversationalFillerQuestion('Trace why OVHcloud returns 429 during tool verification')).toBe(false);
    });
  });

  describe('Phase 4: Deep Research Biographical & Editorial Filtering', () => {
    it('blocks editorialguidelines/legal URLs globally and favors biographical sources over GitHub repos', () => {
      expect(isCleanResearchUrl('https://www.bbc.co.uk/editorialguidelines/guidance/privacy/', 'Editorial Guidelines')).toBe(false);
      expect(isCleanResearchUrl('https://example.com/privacy-policy/', 'Privacy Policy')).toBe(false);
      expect(isCleanResearchUrl('https://en.wikipedia.org/wiki/Hamza_Bendelladj', 'Hamza Bendelladj')).toBe(true);

      const ghRepoScore = scoreResearchCandidate({
        title: 'itshamzabendelladj/llmfit · API.md',
        snippet: 'Open source llmfit tool documentation.',
        domain: 'github.com',
        url: 'https://github.com/itshamzabendelladj/llmfit/blob/main/API.md',
        keywordMatchCount: 2,
        coreEntityHitCount: 1,
        matchedMinedCtxCount: 0,
        hasPersonEntity: true,
        hasToolEntity: false,
      });
      const dojScore = scoreResearchCandidate({
        title: 'Justice Department Press Release: Hamza Bendelladj Sentenced',
        snippet: 'Official federal court sentencing details for Hamza Bendelladj.',
        domain: 'justice.gov',
        url: 'https://www.justice.gov/opa/pr/cyber-criminal-sentenced',
        keywordMatchCount: 3,
        coreEntityHitCount: 2,
        matchedMinedCtxCount: 2,
        corePhraseMatched: true,
        hasPersonEntity: true,
        hasToolEntity: false,
      });
      expect(ghRepoScore).toBeLessThan(0);
      expect(dojScore).toBeGreaterThan(ghRepoScore + 150);
    });
  });

  describe('Phase 5-6: Mandatory 10 Agent Tests & OS Security Controls', () => {
    it('completes Mandatory Agent Tests 1-6 cleanly inside isolated os.tmpdir() workspace', async () => {
      const { TaskGraph } = await import('../../server/agent/taskGraph');
      const ws = workspaceManager.registerWorkspace({ rootPath: workspaceDir, name: 'Audit Tmp Workspace', readOnly: false });
      const ctx = {
        runId: 'audit-run-tools-1',
        workspace: ws,
        selectedWorkspaces: [ws],
        taskGraph: new TaskGraph('audit-run-tools-1', []),
        model: 'test/mock',
        signal: new AbortController().signal,
        onDiffUpdated: () => {},
      };

      // Test 1: Read single file
      const readRes = await toolRegistry.getTool('workspace_read_file')!.execute({ path: 'src/config.ts' }, ctx);
      expect(readRes.ok).toBe(true);
      const readParsed = JSON.parse(readRes.content);
      expect(readParsed.content).toContain('APP_MODE = "staging"');
      expect(typeof readParsed.sha256).toBe('string');

      // Test 2: List files & directories
      const listRes = await toolRegistry.getTool('workspace_list_files')!.execute({ maxDepth: 2 }, ctx);
      expect(listRes.ok).toBe(true);
      expect(listRes.content).toContain('package.json');
      expect(listRes.content).toContain('src/config.ts');

      // Test 3: Search / inspect multiple files
      const searchRes = await toolRegistry.getTool('project_search_content')!.execute({ query: 'APP_MODE', rootPath: workspaceDir }, ctx);
      expect(searchRes.ok).toBe(true);
      expect(searchRes.content).toContain('src/config.ts');

      // Test 4: Write new file
      const writeRes = await toolRegistry.getTool('workspace_write_file')!.execute(
        { path: 'notes/created.txt', content: 'line1\nline2\n' },
        ctx
      );
      expect(writeRes.ok).toBe(true);
      expect(fs.readFileSync(path.join(workspaceDir, 'notes/created.txt'), 'utf8')).toBe('line1\nline2\n');

      // Test 5: Edit existing file & rollback
      const editRes = await toolRegistry.getTool('workspace_edit_file')!.execute(
        { path: 'src/config.ts', oldText: '"staging"', newText: '"production"', expectedSha256: readParsed.sha256 },
        ctx
      );
      expect(editRes.ok).toBe(true);
      const editParsed = JSON.parse(editRes.content);
      expect(fs.readFileSync(path.join(workspaceDir, 'src/config.ts'), 'utf8')).toContain('"production"');

      const rbRes = await toolRegistry.getTool('workspace_rollback')!.execute({ snapshotId: editParsed.snapshotId }, ctx);
      expect(rbRes.ok).toBe(true);
      expect(fs.readFileSync(path.join(workspaceDir, 'src/config.ts'), 'utf8')).toContain('"staging"');

      // Test 6: Nonexistent file error
      expect(() => workspaceManager.readFile(ws.id, 'does/not/exist.txt')).toThrow();

      workspaceManager.deleteWorkspace(ws.id);
    });

    it('Mandatory Agent Tests 7-8: enforces execution sandbox boundary & handles missing CLI honestly without fabrication', async () => {
      const caps = await executionService.getCapabilities(true);
      expect(typeof caps.executionAvailable).toBe('boolean');
      expect(typeof caps.reason).toBe('string');

      let cliTurn = 0;
      const ws = workspaceManager.registerWorkspace({ rootPath: workspaceDir, name: 'Audit Missing CLI', readOnly: false });
      const loop = new AgentLoop({
        streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
          cliTurn += 1;
          if (cliTurn === 1) {
            yield {
              type: 'done',
              toolCalls: [{ id: 'cli_1', name: 'exec_command', arguments: { command: 'nonexistent_cli_tool_xyz --version' } }],
              parseErrors: [],
            };
            return;
          }
          yield {
            type: 'text',
            delta: 'الأداة nonexistent_cli_tool_xyz غير متوفرة أو تعذر تنفيذها في البيئة المعزولة الحالية كما أظهر مخرج الأداة الفعلي.',
          };
          yield { type: 'done', toolCalls: [], parseErrors: [] };
        },
      });

      const run = agentStore.createRun({
        id: 'audit-missing-cli-run',
        sessionId: 'audit-sess-cli',
        workspaceId: ws.id,
        workspaceRoot: ws.rootPath,
        selectedWorkspaceIds: [ws.id],
        model: 'test/mock',
        approvalMode: 'autonomous',
        goal: 'شغّل أداة nonexistent_cli_tool_xyz --version وأخبرني بالنتيجة',
        maxSteps: 6,
        executionAvailable: false,
        executionReason: caps.reason,
      });

      const snap = await loop.executeRun({
        runId: run.id,
        sessionId: run.sessionId,
        goal: run.goal,
        model: run.model,
        approvalMode: run.approvalMode,
        workspace: ws,
        selectedWorkspaces: [ws],
        maxSteps: run.maxSteps,
        signal: new AbortController().signal,
        emit: (ev: any) => {
          if (ev?.type === 'approval_required' && ev.approval?.id) {
            approvalManager.resolveApproval({
              approvalId: ev.approval.id,
              decision: 'approved',
              expectedHash: ev.approval.requestHash,
            });
          }
        },
      });
      expect(snap.status).toBe('completed');
      expect(snap.summary).toContain('nonexistent_cli_tool_xyz');
      expect((snap.activityEvents || []).some((a) => a.type === 'terminal_output' || a.type === 'tool_call_completed' || a.type === 'step_failed')).toBe(true);
      workspaceManager.deleteWorkspace(ws.id);
    });

    it('Mandatory Agent Tests 9-10: recovers from failing tool call and completes full multi-step plan->read->write->verify->report pipeline', async () => {
      const ws = workspaceManager.registerWorkspace({ rootPath: workspaceDir, name: 'Audit Multi-Step', readOnly: false });
      let stepCall = 0;

      const loop = new AgentLoop({
        streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
          stepCall += 1;
          if (stepCall === 1) {
            yield {
              type: 'done',
              toolCalls: [{ id: 't_bad', name: 'workspace_read_file', arguments: { path: 'missing_target.ts' } }],
              parseErrors: [],
            };
            return;
          }
          if (stepCall === 2) {
            yield {
              type: 'done',
              toolCalls: [{ id: 't_read', name: 'workspace_read_file', arguments: { path: 'package.json' } }],
              parseErrors: [],
            };
            return;
          }
          if (stepCall === 3) {
            yield {
              type: 'done',
              toolCalls: [{ id: 't_write', name: 'workspace_write_file', arguments: { path: 'audit-report.md', content: 'Verified: audit-sample-app v1.2.3\n' } }],
              parseErrors: [],
            };
            return;
          }
          if (stepCall === 4) {
            yield {
              type: 'done',
              toolCalls: [{ id: 't_verify', name: 'workspace_read_file', arguments: { path: 'audit-report.md' } }],
              parseErrors: [],
            };
            return;
          }
          yield {
            type: 'text',
            delta: 'تمت قراءة package.json ثم كتابة audit-report.md والتحقق من محتواه بنجاح.\n\n---RELATED_QUESTIONS---\n<<افحص باقي ملفات src بحثاً عن الأخطاء البرمجية>>\n<<تحقق من إعدادات الحزمة وإصدارها في package.json>>\n<<شغّل اختبارات المشروع وراجع النتائج النهائية>>',
          };
          yield { type: 'done', toolCalls: [], parseErrors: [] };
        },
      });

      const run = agentStore.createRun({
        id: 'audit-multistep-run',
        sessionId: 'audit-sess-multi',
        workspaceId: ws.id,
        workspaceRoot: ws.rootPath,
        selectedWorkspaceIds: [ws.id],
        model: 'test/mock',
        approvalMode: 'autonomous',
        goal: 'اقرأ ملفات المشروع ثم أنشئ تقريراً في audit-report.md وتحقق منه',
        maxSteps: 10,
        executionAvailable: false,
        executionReason: 'Sandbox test',
      });

      const snap = await loop.executeRun({
        runId: run.id,
        sessionId: run.sessionId,
        goal: run.goal,
        model: run.model,
        approvalMode: run.approvalMode,
        workspace: ws,
        selectedWorkspaces: [ws],
        maxSteps: run.maxSteps,
        signal: new AbortController().signal,
        emit: () => {},
      });
      expect(snap.status).toBe('completed');
      expect(fs.readFileSync(path.join(workspaceDir, 'audit-report.md'), 'utf8')).toContain('audit-sample-app v1.2.3');
      expect(snap.diffs.length).toBeGreaterThanOrEqual(1);
      expect(snap.relatedQuestions?.length).toBeGreaterThanOrEqual(3);
      workspaceManager.deleteWorkspace(ws.id);
    });

    it('NEVER marks a mandatory-tool run completed when zero tools run after passive deferral enforcement retries', async () => {
      const ws = workspaceManager.registerWorkspace({ rootPath: workspaceDir, name: 'Audit ZeroTool Fail', readOnly: true });
      const loop = new AgentLoop({
        streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk> {
          yield { type: 'text', delta: 'تفضل، أنا مستعد لمساعدتك. أخبرني بما تريد!' };
          yield { type: 'done', toolCalls: [], parseErrors: [] };
        },
      });

      const run = agentStore.createRun({
        id: 'audit-zerotool-fail-run',
        sessionId: 'audit-sess-fail',
        workspaceId: ws.id,
        workspaceRoot: ws.rootPath,
        selectedWorkspaceIds: [ws.id],
        model: 'test/mock',
        approvalMode: 'strict',
        goal: 'اقرأ ملفات البيئة الحالية وحدد ما هو المشروع',
        maxSteps: 6,
        executionAvailable: false,
        executionReason: 'Test',
      });

      const snap = await loop.executeRun({
        runId: run.id,
        sessionId: run.sessionId,
        goal: run.goal,
        model: run.model,
        approvalMode: run.approvalMode,
        workspace: ws,
        selectedWorkspaces: [ws],
        maxSteps: run.maxSteps,
        signal: new AbortController().signal,
        emit: () => {},
      });
      expect(snap.status).toBe('failed');
      expect(snap.errorMessage).toBeTruthy();
      workspaceManager.deleteWorkspace(ws.id);
    });

    it('enforces strict path confinement, sensitive file blocking, dangerous shell command blocks, readOnly guard, Zod validation, secret redaction & approval hash checks', async () => {
      // Sensitive paths
      expect(isSensitivePath('/home/user/.ssh/id_rsa')).toBe(true);
      expect(isSensitivePath('/app/.env.production')).toBe(true);
      expect(isSensitivePath('/app/lorph.db')).toBe(true);
      expect(isSensitivePath('/app/master.key')).toBe(true);
      expect(() => filesystemService.readSystemFile({ filePath: '/home/user/.ssh/id_rsa' })).toThrow();

      // Path traversal escape
      const roWs = workspaceManager.registerWorkspace({ rootPath: workspaceDir, name: 'RO Guard', readOnly: true });
      expect(() => workspaceManager.readFile(roWs.id, '../../../etc/passwd')).toThrow();

      // Read-only workspace write denial
      const writeTool = toolRegistry.getTool('workspace_write_file')!;
      const writePolicy = policyEngine.evaluateToolCall({
        toolName: 'workspace_write_file',
        args: { path: 'blocked.txt', content: 'x' },
        riskTier: writeTool.riskTier,
        workspace: roWs,
        approvalMode: 'autonomous',
      });
      expect(writePolicy.allowed).toBe(false);
      expect(writePolicy.reason).toContain('POLICY_BLOCKED');

      // Dangerous shell command blocks
      const execTool = toolRegistry.getTool('exec_command')!;
      const rmPolicy = policyEngine.evaluateToolCall({
        toolName: 'exec_command',
        args: { command: 'rm -rf /' },
        riskTier: execTool.riskTier,
        workspace: roWs,
        approvalMode: 'autonomous',
      });
      expect(rmPolicy.allowed).toBe(false);
      expect(rmPolicy.reason).toContain('POLICY_BLOCKED');

      const sudoPolicy = policyEngine.evaluateToolCall({
        toolName: 'exec_command',
        args: { command: 'sudo apt update' },
        riskTier: execTool.riskTier,
        workspace: roWs,
        approvalMode: 'autonomous',
      });
      expect(sudoPolicy.allowed).toBe(false);
      expect(sudoPolicy.reason).toContain('POLICY_BLOCKED');

      // Zod invalid args
      const invalidWrite = toolRegistry.getTool('workspace_write_file')!.validateAndSummarize({ path: '' });
      expect(invalidWrite.ok).toBe(false);

      // Secret redaction
      const secretVal = 'sk-test-secret-token-value-123456';
      secretVault.registerSensitiveValue(secretVal);
      expect(secretVault.redactSecrets(`Header Bearer ${secretVal}`)).not.toContain(secretVal);

      // Approval hash mismatch
      const req = agentStore.createApproval({
        runId: 'audit-ap-run',
        toolName: 'fs_write_file',
        riskTier: 'external_write',
        argsSummary: 'Write /tmp/a.txt',
        targetPaths: ['/tmp/a.txt'],
        requestHash: 'valid_request_sha256_hash',
        expiresAt: Date.now() + 60_000,
      });
      const tamperedResult = approvalManager.resolveApproval({
        approvalId: req.id,
        decision: 'approved',
        expectedHash: 'tampered_hash',
      });
      expect(tamperedResult.ok).toBe(false);
      expect(tamperedResult.code).toBe('APPROVAL_HASH_MISMATCH');

      workspaceManager.deleteWorkspace(roWs.id);
    });
  });

  describe('Phase 7: Free AI Providers Failure Classification & Fallback Behavior', () => {
    it('classifies OVH 429, Pollinations 402 FREE_LIMIT, resolves Pollinations openai-fast alias to openai, and buffers/retries Kilo 0-token streams', async () => {
      const ovhFail = classifyProviderFailure({
        httpStatus: 429,
        errorMessage: 'HTTP 429: API rate limit exceeded',
        providerId: 'ovh',
      });
      expect(ovhFail.failureClass).toBe('RATE_LIMITED');
      expect(ovhFail.isCapacityOrCooldown).toBe(true);

      const pol402 = classifyProviderFailure({
        httpStatus: 402,
        errorMessage: '{"code":"FREE_LIMIT","message":"Free limit reached: 1 reply every 45 seconds per network. Retry after 2s"}',
        providerId: 'pollinations',
      });
      expect(pol402.failureClass).toBe('RATE_LIMITED');
      expect(pol402.retryable).toBe(true);

      expect(getProviderCapability('aihorde').supportsStreaming).toBe(false);

      // Verify Kilo attempt 0 streams live reasoning immediately and emits reset_stream before recovering cleanly via fallback attempt 1
      const kiloSpy = vi
        .spyOn(llmRouter as any, 'executeProviderStream')
        .mockImplementation((async function* (_provider: any, modelName: unknown) {
          if (modelName === 'kilo-auto/free') {
            yield JSON.stringify({ message: { content: '', reasoning: 'live-reasoning-token' }, done: false }) + '\n';
            return;
          }
          yield JSON.stringify({ message: { content: 'Recovered final answer from fallback model' }, done: false }) + '\n';
        }) as any);

      try {
        const streamed: string[] = [];
        for await (const chunk of llmRouter.routeAndStream('kilo/kilo-auto/free', [{ role: 'user', content: 'Hi' }], {
          operationType: 'user_chat',
        })) {
          streamed.push(chunk);
        }
        const combined = streamed.join('');
        expect(combined).toContain('live-reasoning-token');
        expect(combined).toContain('"type":"reset_stream"');
        expect(combined).toContain('Recovered final answer from fallback model');
      } finally {
        kiloSpy.mockRestore();
      }
    });
  });
});
