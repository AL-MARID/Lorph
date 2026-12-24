import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { StructuredStreamChunk } from '../../src/types';
import { classifyProviderFailure, getProviderCapability } from '../../server/providerScheduler';
import { isConversationalFillerQuestion } from '../../shared/relatedQuestions';
import { isCleanResearchUrl, scoreResearchCandidate } from '../../server/deepResearch';

describe('LORPH Production Fixes Regression Suite', () => {
  let tempDir = '';
  let AgentLoop: typeof import('../../server/agent/agentLoop').AgentLoop;
  let TaskGraph: typeof import('../../server/agent/taskGraph').TaskGraph;
  let agentStore: typeof import('../../server/agent/agentStore').agentStore;
  let toolRegistry: typeof import('../../server/agent/toolRegistry').toolRegistry;
  let needsMandatoryToolExecution: typeof import('../../server/agent/agentLoop').needsMandatoryToolExecution;
  let isPassiveDeferralReply: typeof import('../../server/agent/agentLoop').isPassiveDeferralReply;
  let buildAgentFallbackRelatedQuestions: typeof import('../../server/agent/agentLoop').buildAgentFallbackRelatedQuestions;
  let buildAuthorizedCandidateModels: typeof import('../../server/memoryAndTitleEngine').buildAuthorizedCandidateModels;
  let buildDeterministicFallbackTitle: typeof import('../../server/memoryAndTitleEngine').buildDeterministicFallbackTitle;

  beforeAll(async () => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-prod-fixes-'));
    process.env.LORPH_DB_PATH = path.join(tempDir, 'prod_fixes.db');

    ({
      buildAuthorizedCandidateModels,
      buildDeterministicFallbackTitle,
    } = await import('../../server/memoryAndTitleEngine'));
    ({
      AgentLoop,
      needsMandatoryToolExecution,
      isPassiveDeferralReply,
      buildAgentFallbackRelatedQuestions,
    } = await import('../../server/agent/agentLoop'));
    ({ TaskGraph } = await import('../../server/agent/taskGraph'));
    ({ agentStore } = await import('../../server/agent/agentStore'));
    ({ toolRegistry } = await import('../../server/agent/toolRegistry'));
  });

  afterAll(() => {
    if (tempDir) fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('1. classifies Pollinations 402 FREE_LIMIT as retryable cooldown & configures safe free-provider limits', () => {
    const failure = classifyProviderFailure({
      httpStatus: 402,
      errorMessage: 'Payment Required: {"code":"FREE_LIMIT","message":"Rate limit reached, retry after 7 seconds"}',
    });
    expect(failure.failureClass).toBe('RATE_LIMITED');
    expect(failure.retryable).toBe(true);
    expect(failure.isCapacityOrCooldown).toBe(true);
    expect(failure.cooldownMs).toBeGreaterThanOrEqual(3000);

    const pol = getProviderCapability('pollinations');
    expect(pol.maxConcurrency).toBe(1);
    expect(pol.supportsStreaming).toBe(false);
    expect(pol.minSpacingMs).toBeGreaterThanOrEqual(3000);

    const ovh = getProviderCapability('ovh');
    expect(ovh.maxConcurrency).toBe(1);
    expect(ovh.minSpacingMs).toBeGreaterThanOrEqual(1000);
  });

  it('2. filters generic conversational filler and assistant-to-user offers while allowing user-voiced follow-up prompts', () => {
    expect(isConversationalFillerQuestion('كيف يمكنني مساعدتك اليوم؟')).toBe(true);
    expect(isConversationalFillerQuestion('هل لديك أي استفسار آخر؟')).toBe(true);
    expect(isConversationalFillerQuestion('تفضل، أنا مستعد للبدء.')).toBe(true);
    expect(isConversationalFillerQuestion('How can I help you further?')).toBe(true);
    expect(isConversationalFillerQuestion('Let me know if you need anything else.')).toBe(true);
    expect(isConversationalFillerQuestion('هل تود أن أشرح لك كيف يعمل مسار التوثيق في الخادم؟')).toBe(true);
    expect(isConversationalFillerQuestion('Would you like me to inspect the server routes next?')).toBe(true);

    expect(isConversationalFillerQuestion('اشرح كيف يعمل مسار التوثيق في الخادم بالتفصيل.')).toBe(false);
    expect(isConversationalFillerQuestion('Inspect the server routes for authentication edge cases.')).toBe(false);
    expect(isConversationalFillerQuestion('ما هي أبرز الثغرات أو الأخطاء في ملفات الخادم؟')).toBe(false);
    expect(isConversationalFillerQuestion('Trace how authentication middleware validates requests in server.ts')).toBe(false);
  });

  it('3. avoids greeting/garbled sidebar titles & never includes broken OVH Qwen3-32B alias in candidates', () => {
    const capTitle = buildDeterministicFallbackTitle('حالك مالذي تستطيع فعله؟') || '';
    expect(capTitle).not.toMatch(/كيف يمكنني مساعدتك|تحليل حالك/i);
    expect(capTitle.length).toBeGreaterThanOrEqual(6);

    const agentTitle = buildDeterministicFallbackTitle('اقراء ملفات البيئة الحالية وحدد ماهو المشروع') || '';
    expect(agentTitle).toContain('المشروع');
    expect(agentTitle).not.toMatch(/كيف يمكنني مساعدتك|تحليل حالك/i);

    const candidates = buildAuthorizedCandidateModels('ovh/Mistral-Small-3.2-24B-Instruct-2506', true);
    expect(candidates).not.toContain('ovh/Qwen3-32B');
  });

  it('4. heavily penalizes GitHub repos on person queries and keeps clean editorial checks', () => {
    const ghScoreOnPerson = scoreResearchCandidate({
      title: 'itshamzabendelladj/llmfit · API.md',
      snippet: 'Open source repository README and API documentation.',
      domain: 'github.com',
      url: 'https://github.com/itshamzabendelladj/llmfit/blob/main/API.md',
      keywordMatchCount: 2,
      coreEntityHitCount: 1,
      matchedMinedCtxCount: 0,
      hasPersonEntity: true,
      hasToolEntity: false,
    });
    const wikiScoreOnPerson = scoreResearchCandidate({
      title: 'Hamza Bendelladj - Wikipedia',
      snippet: 'Hamza Bendelladj is an Algerian computer scientist and cybercriminal.',
      domain: 'en.wikipedia.org',
      url: 'https://en.wikipedia.org/wiki/Hamza_Bendelladj',
      keywordMatchCount: 2,
      coreEntityHitCount: 2,
      matchedMinedCtxCount: 1,
      corePhraseMatched: true,
      hasPersonEntity: true,
      hasToolEntity: false,
    });
    expect(ghScoreOnPerson).toBeLessThan(0);
    expect(wikiScoreOnPerson).toBeGreaterThan(ghScoreOnPerson + 100);
    expect(isCleanResearchUrl('https://en.wikipedia.org/wiki/Hamza_Bendelladj', 'Hamza Bendelladj')).toBe(true);
  });

  it('5. allows keyless project_overview & workspace_list_files inspection on current directory without active workspace', async () => {
    const overviewTool = toolRegistry.getTool('project_overview');
    const listTool = toolRegistry.getTool('workspace_list_files');
    expect(overviewTool).toBeDefined();
    expect(listTool).toBeDefined();

    const ctx = {
      runId: 'run_no_ws_test',
      workspace: null,
      taskGraph: new TaskGraph('run_no_ws_test'),
      model: 'llm7/default',
      signal: new AbortController().signal,
    };

    const overviewRes = await overviewTool!.execute({}, ctx);
    expect(overviewRes.ok).toBe(true);
    const parsedOverview = JSON.parse(overviewRes.content);
    expect(parsedOverview.totalFiles).toBeGreaterThan(0);

    const listRes = await listTool!.execute({}, ctx);
    expect(listRes.ok).toBe(true);
    const parsedList = JSON.parse(listRes.content);
    expect(parsedList.count).toBeGreaterThan(0);
  });

  it('6. enforces real tool execution when Agent replies passively ("تفضل أنا مستعد") & emits USER-voice follow-ups + onRunCompleted', async () => {
    expect(needsMandatoryToolExecution('اقراء ملفات البيئة الحالية وحدد ماهو المشروع')).toBe(true);
    expect(isPassiveDeferralReply('تفضل، أنا مستعد للمساعدة! أخبرني بما تريد أن أفحصه في المشروع.')).toBe(true);
    expect(buildAgentFallbackRelatedQuestions('اقراء ملفات البيئة الحالية وحدد ماهو المشروع', 'هذا مشروع Lorph').length).toBeGreaterThanOrEqual(3);

    const runId = `run_enforce_tool_test_${Date.now()}`;
    agentStore.createRun({
      id: runId,
      sessionId: 'sess_enforce_test',
      workspaceRoot: '',
      selectedWorkspaceIds: [],
      model: 'llm7/default',
      approvalMode: 'smart',
      goal: 'اقراء ملفات البيئة الحالية وحدد ماهو المشروع',
      maxSteps: 10,
      executionAvailable: false,
      executionReason: 'test',
    });

    let llmCalls = 0;
    let completedHookCalled = false;

    const loop = new AgentLoop({
      streamStructured: async function* (): AsyncGenerator<StructuredStreamChunk, void, unknown> {
        llmCalls += 1;
        if (llmCalls === 1) {
          // Simulate buggy model replying passively with zero tool calls
          yield { type: 'text', delta: 'تفضل، أنا مستعد لقراءة الملفات! حدد لي ماذا تريد بالضبط.' };
          yield { type: 'done', toolCalls: [], parseErrors: [] };
          return;
        }
        if (llmCalls === 2) {
          // After enforcement retry, model calls project_overview via prompt tag
          yield { type: 'text', delta: '<lorph_tool_call>{"name":"project_overview","arguments":{}}</lorph_tool_call>' };
          yield { type: 'done', toolCalls: [], parseErrors: [] };
          return;
        }
        if (llmCalls === 3) {
          // Premature shallow summary before reading core source modules triggers Deep Inspection Gate
          yield { type: 'text', delta: 'ملخص سطحي مبدئي للمشروع.' };
          yield { type: 'done', toolCalls: [], parseErrors: [] };
          return;
        }
        if (llmCalls === 4) {
          // Deeper parallel inspection across core backend & frontend modules
          yield {
            type: 'text',
            delta: [
              '<lorph_tool_call>{"name":"fs_read","arguments":{"path":"server.ts","maxLines":80}}</lorph_tool_call>',
              '<lorph_tool_call>{"name":"fs_read","arguments":{"path":"server/llmRouter.ts","maxLines":80}}</lorph_tool_call>',
              '<lorph_tool_call>{"name":"fs_read","arguments":{"path":"server/deepResearch.ts","maxLines":80}}</lorph_tool_call>',
              '<lorph_tool_call>{"name":"fs_read","arguments":{"path":"src/App.tsx","maxLines":80}}</lorph_tool_call>',
            ].join('\n'),
          };
          yield { type: 'done', toolCalls: [], parseErrors: [] };
          return;
        }
        // Turn 5: grounded final answer WITHOUT explicit ---RELATED_QUESTIONS--- (tests deterministic USER-voice fallback too)
        yield {
          type: 'text',
          delta: 'تم فحص ملفات البيئة الحالية في المسار الفعلي للمشروع وتبين أنه مشروع تطبيق ويب TypeScript/React مع خادم Node.js.',
        };
        yield { type: 'done', toolCalls: [], parseErrors: [] };
      },
      onRunCompleted: (run) => {
        if (run.status === 'completed') {
          completedHookCalled = true;
        }
      },
    });

    const events: any[] = [];
    const finalSnap = await loop.executeRun({
      runId,
      sessionId: 'sess_enforce_test',
      goal: 'اقراء ملفات البيئة الحالية وحدد ماهو المشروع',
      model: 'llm7/default',
      approvalMode: 'smart',
      workspace: null,
      maxSteps: 10,
      signal: new AbortController().signal,
      emit: (ev) => events.push(ev),
    });

    expect(llmCalls).toBe(5);
    expect(finalSnap.status).toBe('completed');
    expect(finalSnap.summary).toContain('تم فحص ملفات البيئة الحالية');
    expect(finalSnap.summary).not.toContain('أنا مستعد لقراءة الملفات');
    expect(finalSnap.relatedQuestions?.length).toBeGreaterThanOrEqual(3);
    expect(finalSnap.relatedQuestions?.every((q) => !isConversationalFillerQuestion(q))).toBe(true);
    expect(completedHookCalled).toBe(true);
    expect(events.some((e) => e.type === 'tool_finished' && e.toolName === 'project_overview' && e.status === 'ok')).toBe(true);
    expect(events.some((e) => e.type === 'activity_event' && e.event?.title === 'Deepening Codebase Inspection')).toBe(true);
  });
});
