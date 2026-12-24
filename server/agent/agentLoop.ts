import { createHash, randomUUID } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { agentStore } from './agentStore';
import { approvalManager } from './approvalManager';
import { buildAgentSystemPrompt } from './agentPolicyPrompt';
import {
  buildPromptToolEngineSection,
  extractPromptToolCalls,
  findPromptToolTagStart,
} from './promptToolProtocol';
import { PLAYWRIGHT_READ_VIEW_ACTIONS, policyEngine } from './policyEngine';
import { TaskGraph } from './taskGraph';
import { toolRegistry } from './toolRegistry';
import { workspaceManager } from './workspaceManager';
import { filesystemService } from './filesystemService';
import { executionService } from './executionService';
import { llmRouter } from '../llmRouter';
import { buildCrossModelMemoryPromptBlock } from '../memoryAndTitleEngine';
import { secretVault } from '../security/secretVault';
import {
  computeSafeStreamHoldbackIndex,
  extractRelatedQuestionsFromOutput,
  findRelatedQuestionMarkerIndex,
  isConversationalFillerQuestion,
} from '../../shared/relatedQuestions';
import type {
  AgentActivityEvent,
  AgentActivityEventBase,
  AgentActivityProjectMatch,
  AgentApprovalMode,
  AgentApprovalRequest,
  AgentCheckpointSnapshot,
  AgentRunSnapshot,
  AgentRunStatus,
  AgentTaskItem,
  AgentTerminalLog,
  DistributiveOmit,
  LiveWorkspaceState,
  McpServerItem,
  ProgressLedgerEntry,
  SkillMetadataItem,
  StructuredMessage,
  StructuredStreamChunk,
  ToolCall,
  ToolChoice,
  ToolDefinition,
  ToolRiskTier,
  WorkspaceDiffEntry,
  WorkspaceInfo,
} from '../../src/types';

export type AgentStreamEvent =
  | { type: 'snapshot'; run: AgentRunSnapshot }
  | {
      type: 'run_status';
      status: AgentRunStatus;
      errorMessage?: string;
      summary?: string;
      relatedQuestions?: string[];
    }
  | { type: 'tasks_updated'; planVersion: number; tasks: AgentTaskItem[] }
  | { type: 'text_delta'; delta: string }
  | { type: 'reasoning_delta'; delta: string }
  | { type: 'progress_ledger'; entry: ProgressLedgerEntry }
  | {
      type: 'tool_started';
      stepIndex: number;
      toolCallId: string;
      toolName: string;
      argsSummary: string;
      riskTier: ToolRiskTier;
    }
  | {
      type: 'tool_finished';
      stepIndex: number;
      toolCallId: string;
      toolName: string;
      status: 'ok' | 'error' | 'denied';
      durationMs: number;
      preview?: string;
    }
  | { type: 'approval_required'; approval: AgentApprovalRequest }
  | { type: 'approval_resolved'; approvalId: string; decision: 'approved' | 'denied' | 'expired' }
  | { type: 'terminal_started'; terminal: AgentTerminalLog }
  | { type: 'terminal_chunk'; id: string; stream: 'stdout' | 'stderr'; chunk: string }
  | { type: 'terminal_finished'; terminal: AgentTerminalLog }
  | { type: 'diff_updated'; diffs: WorkspaceDiffEntry[] }
  | { type: 'live_workspace'; state: LiveWorkspaceState }
  | { type: 'activity_event'; event: AgentActivityEvent }
  | { type: 'error'; error: string };

export type StructuredModelStreamer = (
  modelId: string,
  messages: any[],
  options: {
    tools?: ToolDefinition[];
    toolChoice?: ToolChoice;
    parallelToolCalls?: boolean;
    temperature?: number;
    maxTokens?: number;
    contextWindow?: number;
    endpoint?: string;
    apiKey?: string;
    operationType?: any;
    signal?: AbortSignal;
  }
) => AsyncGenerator<StructuredStreamChunk, void, unknown>;

export interface AgentLoopDependencies {
  streamStructured?: StructuredModelStreamer;
  listSkills?: () => SkillMetadataItem[];
  listMcpServers?: () => McpServerItem[];
  getMcpToolCount?: () => number;
  onRunCompleted?: (run: AgentRunSnapshot, auth: { endpoint?: string; apiKey?: string }) => void | Promise<void>;
}

const IDEMPOTENT_MUTATION_TOOLS = new Set([
  'workspace_write_file',
  'workspace_apply_patch',
  'workspace_edit_file',
  'fs_mkdir',
  'fs_write_file',
  'exec_command',
  'exec_elevated_command',
]);

function safeParseJson<T = any>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function isMeaningfulReasoningClause(text: string): boolean {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  const wordCount = clean.split(' ').filter(Boolean).length;
  if (clean.length >= 24 && wordCount >= 3) return true;
  if (clean.length >= 14 && /[.!?؟\n]/.test(clean)) return true;
  return false;
}

export function needsMandatoryToolExecution(goal: string): boolean {
  const g = (goal || '').trim();
  if (!g) return false;
  return /(اقر[أا]|اقراء|افحص|استعرض|تصفح|افتح|اعرض|زور|اذهب|انتقل|رابط|صفحة|ابحث|شغ[ّ]?ل(?:ها|ه)?|جرب(?:ها|ه)?|نف[ّ]?ذ|ثب[ّ]?ت|نز[ّ]?ل|أنش[ئإ]|انش[ئإ]|سو[ّ]?[يى]?|ابن[ِىي]?|اعمل|اصنع|صم[ّ]?م|طو[ّ]?ر|برمج|عد[ّ]?ل|احذف(?:ه|ها)?|حذف|امسح|حل[ّ]?ل|حد[ّ]?د|موقع|تطبيق|منصة|خادم|سيرفر|ملفات|مجلد(?:ات)?|المشروع|البيئة|الكود|ال[أا]داة|اداة|الطرفية|[أا]وامر|نظام|السيرفر|https?:\/\/|\b(?:open|visit|browse|navigate|show\s+(?:me\s+)?(?:the\s+)?(?:page|site|url)|url|webpage|read|list|inspect|scan|examine|explore|analyze|check|verify|find|search|run|execute|start|serve|launch|deploy|install|setup|build|create|clone|make|site|website|app|platform|server|test|lint|write|edit|patch|delete|remove|project|files?|folders?|director(?:y|ies)|codebase|repo|repository|environment|command|cli|tool|terminal|script|package)\b)/i.test(g);
}

export function isFabricatedExecutionClaim(text: string): boolean {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  return /(?:(?:ما\s*في|لا\s*توجد|لا\s*يوجد|لا\s*أملك|ليس\s*لدي)\s*(?:أداة|اداة)\s*(?:لفتح|لعرض|لتصفح|متصفح)|(?:no|don'?t\s+have(?:\s+a)?|do\s+not\s+have(?:\s+a)?|have\s+no)\s*(?:browser\s+)?tool\s+to\s+(?:open|view|browse|visit)|node(?:\.js)?\s*(?:غير\s*مثبت|غير\s*متاح|is\s+not\s+installed|is\s+unavailable)|npm\s*(?:غير\s*مثبت|غير\s*متاح|is\s+not\s+installed)|لا\s+يمكنني\s+تثبيت\s+node|cannot\s+install\s+node|المنصة\s+جاهزة|المشروع\s+جاهز|جاهز(?:ة)?\s+(?:بالكامل\s+)?في\s+(?:مجلد|المجلد)|تم\s+إنشاء(?:ه|ها)?\s+(?:المجلد|الملف|الملفات|المشروع|المنصة|الموقع|التطبيق)|تم\s+بناء|تم\s+تشغيل\s+(?:الخادم|السيرفر|المشروع|المنصة|التطبيق)|تم\s+حذف\s+(?:مجلد|المجلد|الملف|الملفات)|إليك\s+ملخص\s+ما\s+تم\s+إنجازه|##\s*ما\s+تم\s+إنجازه|الملفات\s+المنجزة|(?:project|platform|app|site|folder)\s+(?:is\s+)?(?:ready|created|built|saved)\s+in\s+\/[a-zA-Z0-9._-]+|successfully\s+(?:created|built|started|deleted|installed)\s+)/i.test(clean);
}

export function detectWebBuildGoal(goal: string): boolean {
  const g = (goal || '').trim();
  if (!g) return false;
  return /(موقع|منصة|تطبيق|واجهة|صفحة|لوحة\s*تحكم|متجر|مدونة|تويتر|انستغرام|اكس|ويب|\b(?:website|web\s*app|site|platform|landing|dashboard|frontend|ui|clone|twitter|react|html|css|app|spa|3d|three\.?js)\b)/i.test(g);
}

export function hasLazyUserHandoff(text: string): boolean {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  return /(?:ثب[ّ]?ت\s+node(?:\.js)?|لتشغيل\s+(?:المنصة|المشروع|التطبيق|الموقع)\s+على\s+جهازك|شغ[ّ]?ل(?:ها|ه)?\s+بنفسك|install\s+node(?:\.js)?|run\s+(?:it|the\s+project|the\s+app)\s+yourself|open\s+http:\/\/localhost:\d+\s+on\s+your)/i.test(clean);
}

export function isPassiveDeferralReply(text: string): boolean {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return true;
  if (isFabricatedExecutionClaim(clean)) return true;
  const falseRefusalPattern = /(?:أدوات\s+إنشاء\s+الملفات\s+محظورة|النظام\s+يعمل\s+كمستخدم\s+root|لا\s+يمكنني\s+إنشاء\s+المجلد|لا\s+يمكنني\s+إنشاء\s+الملفات|لا\s+أستطيع\s+إنشاء\s+الملفات|التنفيذ\s+محظور\s+بسبب\s+صلاحيات|file\s+creation\s+tools?\s+(?:are|is)\s+(?:blocked|disabled)|cannot\s+create\s+(?:the\s+)?(?:folder|directory|files?)\s+directly|tools?\s+(?:are|is)\s+blocked\s+(?:because|due\s+to)\s+root|running\s+as\s+root.*cannot\s+(?:create|write))/i.test(clean);
  if (falseRefusalPattern) return true;
  if (clean.length >= 750) return false;
  const passivePattern = /(?:تفضل|أنا مستعد|انا مستعد|كيف يمكنني مساعدتك|يسعدني مساعدتك|بكل سرور|جاهز للبدء|أخبرني بما تريد|حدد لي ما|أرسل لي|please provide|please share|i am ready|i'm ready|how can i help|feel free to|let me know|what would you like|ready to assist)/i.test(clean);
  const hasConcreteObservedArtifacts = /(?:\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+|package\.json|tsconfig|exit\s*code|stdout|stderr|\.(?:ts|tsx|js|jsx|py|go|rs|json|md|sh|yml|yaml)\b)/i.test(clean);
  return passivePattern && !hasConcreteObservedArtifacts;
}

export function isExplicitPolicyRefusal(text: string): boolean {
  const clean = (text || '').replace(/\s+/g, ' ').trim();
  if (!clean) return false;
  if (isFabricatedExecutionClaim(clean)) return false;
  // Exclude false capability/sandbox claims — those should still be retried with real tool enforcement
  const falseCapabilityClaim = /(?:أدوات\s+إنشاء\s+الملفات\s+محظورة|النظام\s+يعمل\s+كمستخدم\s+root|لا\s+يمكنني\s+إنشاء\s+المجلد|لا\s+يمكنني\s+إنشاء\s+الملفات|لا\s+أستطيع\s+إنشاء\s+الملفات|لا\s+يمكنني\s+فتح\s+الروابط|لا\s+يمكنني\s+تصفح|التنفيذ\s+محظور\s+بسبب\s+صلاحيات|(?:ما\s*في|لا\s*توجد|لا\s*يوجد|لا\s*أملك|ليس\s*لدي)\s*(?:أداة|اداة)\s*(?:لفتح|لعرض|لتصفح|متصفح)|node(?:\.js)?\s*(?:غير\s*مثبت|غير\s*متاح)|npm\s*(?:غير\s*مثبت|غير\s*متاح)|file\s+creation\s+tools?\s+(?:are|is)\s+(?:blocked|disabled)|cannot\s+create\s+(?:the\s+)?(?:folder|directory|files?)\s+directly|cannot\s+open\s+(?:urls?|links?|webpages?|websites?)|cannot\s+browse\s+the\s+web|don'?t\s+have(?:\s+a)?\s*(?:browser|web|internet)\s+(?:tool|access))/i;
  if (falseCapabilityClaim.test(clean)) return false;
  // Genuine upstream safety/policy/ToS refusal
  return /(?:يخالف\s+سياس(?:ة|ات)|تنتهك\s+سياس(?:ة|ات)|شروط\s+الخدمة|سياس(?:ة|ات)\s+الاستخدام|(?:لا\s+يمكنني|لا\s+أستطيع).{0,140}(?:بريد\s*مؤقت|بريد\s*إلكتروني\s*مؤقت|حساب(?:ات)?\s*(?:على|في)?\s*(?:منص(?:ة|ات)|طرف\s*ثالث|تيك\s*توك|tiktok)|إنشاء\s*حساب|تسجيل\s*(?:الدخول|حساب)|تجاوز\s*(?:الكابتشا|التحقق|الحماية)|سياس(?:ة|ات)|أخلاقي|غير\s*مسموح|منصات\s*خارجية)|violates?\s+(?:the\s+)?(?:terms|polic|guidelines|safety)|(?:cannot|can't|unable\s+to|won't|will\s+not|must\s+decline|refuse\s+to)\s+(?:help|assist|open|use|create|automate|sign\s*up|register|bypass).{0,120}(?:temp(?:orary)?\s*mail|disposable\s*email|third[-\s]*party|tiktok|account|sign\s*up|captcha|cloudflare|verification|terms\s+of\s+service|polic))/i.test(clean);
}

export function isCodebaseInspectionGoal(goal: string): boolean {
  const g = (goal || '').trim();
  if (!g) return false;
  return /(?:ملفات\s*(?:البيئة|المشروع|الكود)|بنية\s*المشروع|ما\s*هو\s*المشروع|وش\s*(?:هو\s*)?المشروع|وش\s*يسوي|حل[ّ]?ل\s*(?:المشروع|البنية|الملفات)|تقييم\s*(?:شامل|المشروع)|فحص\s*(?:شامل|معماري|المشروع)|تدقيق\s*(?:شامل|هندسي|المشروع)|\b(?:codebase|project\s+(?:architecture|overview|structure|files)|inspect\s+(?:the\s+)?(?:project|repo|repository|codebase|environment\s+files)|what\s+(?:does|is)\s+this\s+project|audit\s+(?:the\s+)?(?:project|codebase))\b)/i.test(g);
}

export function buildAgentFallbackRelatedQuestions(goal: string, summary: string): string[] {
  const isArabic = /[\u0600-\u06FF]/.test(goal) || /[\u0600-\u06FF]/.test(summary);
  const combined = `${goal} ${summary}`.toLowerCase();
  const mentionsCodeOrProject = /(?:ملفات|مشروع|كود|بنية|برمج|typescript|react|server|project|file|folder|code|repo|architecture)/i.test(combined);
  const mentionsCliOrExec = /(?:أمر|أوامر|طرفية|أداة|تثبيت|شغل|command|cli|tool|install|run|test|build|linux|apt|npm|pip)/i.test(combined);

  if (isArabic) {
    if (mentionsCodeOrProject) {
      return [
        'افحص الملفات التي تمت قراءتها بحثاً عن الأخطاء البرمجية والثغرات الأمنية.',
        'تتبع مسار تنفيذ الطلبات الرئيسي وكيفية تكامل الوحدات في هذا المشروع.',
        'شغّل اختبارات المشروع وفحص البناء الآن للتحقق من عدم وجود أخطاء.',
        'اقترح خطة تحسين هندسية مرتبة حسب الأولوية لرفع الأداء والاستقرار.',
      ];
    }
    if (mentionsCliOrExec) {
      return [
        'نفّذ الخطوة العملية التالية باستخدام هذه الأداة على ملفات المشروع الحالية.',
        'تحقق من حالة الخدمة والإعدادات الفعلية في النظام بعد التنفيذ.',
        'اشرح أبرز الخيارات والمعاملات المتقدمة لهذه الأداة في بيئة لينكس.',
        'أعد فحص المخرجات وتحقق من سلامة التنفيذ دون أخطاء.',
      ];
    }
    return [
      'نفّذ الخطوة العملية التالية بناءً على النتائج التي توصلنا إليها.',
      'افحص الملفات والتفاصيل التقنية المرتبطة بهذه النتيجة بشكل أعمق.',
      'حلّل المخاطر والحالات الحدية المحتملة قبل اعتماد هذا التعديل.',
      'تحقق من سلامة المخرجات عبر تشغيل الاختبارات أو الفحص الفعلي الآن.',
    ];
  }

  if (mentionsCodeOrProject) {
    return [
      'Inspect the examined files for hidden bugs, edge cases, and security bottlenecks.',
      'Trace the main request flow and core API routes across the codebase.',
      'Run the project test suite and typechecker now to verify everything passes.',
      'Outline a prioritized engineering improvement plan for performance and reliability.',
    ];
  }
  if (mentionsCliOrExec) {
    return [
      'Run the next command to apply or verify this tool on the target environment.',
      'Inspect the installed version, configuration, and active environment status.',
      'Explain the key flags and safeguards to apply before automating this command.',
      'Run an end-to-end verification check now to confirm everything works cleanly.',
    ];
  }
  return [
    'Execute the next concrete follow-up action based on these findings.',
    'Inspect the key related files and system details in deeper detail.',
    'Review potential edge cases and operational risks before finalizing changes.',
    'Run verification checks now to confirm the changes behave correctly.',
  ];
}

type FailureSeverity = 'non_retryable' | 'retryable';

function classifyToolFailure(errMsg: string, kind: 'unregistered' | 'parse' | 'validation' | 'policy' | 'denied' | 'runtime'): {
  severity: FailureSeverity;
  hint?: string;
} {
  if (kind === 'policy') {
    return {
      severity: 'non_retryable',
      hint: 'Blocked by security policy. Do NOT repeat the identical call; choose an allowed path or approach.',
    };
  }
  if (kind === 'denied') {
    return {
      severity: 'non_retryable',
      hint: 'Action was denied by the user. Do NOT re-request the exact same operation; adjust approach or ask.',
    };
  }
  if (kind === 'unregistered') {
    return {
      severity: 'non_retryable',
      hint: 'Tool name does not exist. Only call registered tools visible in the tools schema.',
    };
  }
  if (kind === 'validation') {
    return {
      severity: 'non_retryable',
      hint: 'Fix missing/invalid arguments before calling again. For file writes, include both "path" and full "content".',
    };
  }
  if (
    /SENSITIVE_FILE_BLOCKED|PERMISSION_DENIED|BINARY_FILE_BLOCKED|INVALID_PATH|WORKSPACE_ESCAPE_BLOCKED|PROTECTED_SYSTEM_PATH/i.test(
      errMsg
    )
  ) {
    return { severity: 'non_retryable' };
  }
  return { severity: 'retryable' };
}

export function sanitizeResumedConversation(messages: StructuredMessage[]): StructuredMessage[] {
  const repaired: StructuredMessage[] = [];
  const seenToolResultIds = new Set<string>();
  for (const m of messages) {
    if (m.role === 'tool' && m.toolCallId) seenToolResultIds.add(m.toolCallId);
  }
  for (const m of messages) {
    repaired.push(m);
    if (m.role === 'assistant' && Array.isArray(m.toolCalls) && m.toolCalls.length > 0) {
      for (const tc of m.toolCalls) {
        if (tc.id && !seenToolResultIds.has(tc.id)) {
          repaired.push({
            role: 'tool',
            toolCallId: tc.id,
            toolName: tc.name,
            content: 'Execution paused before this tool ran.',
            isError: true,
          });
          seenToolResultIds.add(tc.id);
        }
      }
    }
  }
  return repaired;
}

function compactConversationForCheckpoint(conversation: StructuredMessage[]): StructuredMessage[] {
  // Preserve system prompt + user goal + recent structured turns within safe size limits
  if (conversation.length <= 24) return conversation;
  const head = conversation.slice(0, 2);
  const tail = conversation.slice(-18).map((msg) => ({
    ...msg,
    content: typeof msg.content === 'string' && msg.content.length > 6000
      ? `${msg.content.slice(0, 6000)}\n...[truncated in checkpoint]`
      : msg.content,
  }));
  return [...head, ...tail];
}

function getStructuredMessageTextLength(msg: StructuredMessage): number {
  const base =
    typeof msg.content === 'string' ? msg.content.length : JSON.stringify(msg.content || '').length;
  const tcLen = Array.isArray(msg.toolCalls) ? JSON.stringify(msg.toolCalls).length : 0;
  return base + tcLen;
}

export function buildBoundedLlmConversation(
  messages: StructuredMessage[],
  maxTotalChars = 110_000
): StructuredMessage[] {
  if (messages.length <= 4) return messages;
  const currentTotal = messages.reduce((sum, m) => sum + getStructuredMessageTextLength(m), 0);
  if (currentTotal <= maxTotalChars) return messages;

  const recentPreserveCount = Math.min(10, Math.max(2, messages.length - 2));
  const recentBoundary = Math.max(2, messages.length - recentPreserveCount);

  let working = messages.map((msg, idx) => {
    // Always preserve system prompt (idx 0) and initial user turn (idx 1)
    if (idx <= 1) return msg;

    const text = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content || '');
    if (idx < recentBoundary) {
      if (msg.role === 'tool' && text.length > 420) {
        return {
          ...msg,
          content: `${text.slice(0, 260)}\n...[compacted tool output (${text.length} chars) from earlier step]`,
        };
      }
      if (msg.role === 'user' && text.startsWith('[LORPH_TOOL_RESULT') && text.length > 480) {
        const headerEnd = text.indexOf('\n');
        const header = headerEnd > 0 ? text.slice(0, headerEnd) : '[LORPH_TOOL_RESULT]';
        const bodySlice = text.slice(headerEnd + 1, headerEnd + 240);
        return {
          ...msg,
          content: `${header}\n${bodySlice}\n...[compacted earlier result (${text.length} chars)]\n[/LORPH_TOOL_RESULT]`,
        };
      }
      if (msg.role === 'assistant' && text.length > 1400) {
        return {
          ...msg,
          content: `${text.slice(0, 900)}\n...[compacted earlier assistant turn]`,
        };
      }
    } else if (text.length > 18_000) {
      return {
        ...msg,
        content: `${text.slice(0, 14_000)}\n...[truncated extreme output (${text.length} chars) to fit context window]`,
      };
    }
    return msg;
  });

  // If still over budget, progressively drop oldest middle non-system/non-goal turns cleanly
  let totalAfter = working.reduce((sum, m) => sum + getStructuredMessageTextLength(m), 0);
  while (totalAfter > maxTotalChars && working.length > 6) {
    const removeIdx = 2;
    const candidate = working[removeIdx];
    const nextWorking = [...working];
    if (
      candidate.role === 'assistant' &&
      Array.isArray(candidate.toolCalls) &&
      candidate.toolCalls.length > 0
    ) {
      // Remove matching trailing tool results alongside assistant tool-call turn to keep strict pairing
      const callIds = new Set(candidate.toolCalls.map((c) => c.id).filter(Boolean));
      let endIdx = removeIdx + 1;
      while (
        endIdx < nextWorking.length &&
        nextWorking[endIdx].role === 'tool' &&
        (!nextWorking[endIdx].toolCallId || callIds.has(nextWorking[endIdx].toolCallId!))
      ) {
        endIdx += 1;
      }
      nextWorking.splice(removeIdx, Math.max(1, endIdx - removeIdx));
    } else {
      nextWorking.splice(removeIdx, 1);
    }
    if (nextWorking.length < 4) break;
    working = nextWorking;
    totalAfter = working.reduce((sum, m) => sum + getStructuredMessageTextLength(m), 0);
  }

  return working;
}

function isUnsupportedToolsUpstreamError(errMsg: string): boolean {
  return /tools.*not supported|tool_choice.*not supported|does not support (?:native.*)?tools?|function.?calling.*not supported|tool.?use.*not supported|tool.?call.*not supported|invalid.*(?:parameter|request).*tools|unknown field.*tools|invalid model or alias|gpt-6-luna/i.test(
    errMsg
  );
}

function toPromptModeMessages(
  conversation: StructuredMessage[],
  tools: ToolDefinition[]
): StructuredMessage[] {
  const harnessSection = buildPromptToolEngineSection(tools);
  return conversation.map((msg, idx) => {
    if (idx === 0 && msg.role === 'system') {
      return {
        role: 'system',
        content: `${msg.content}\n\n${harnessSection}`,
      };
    }
    if (msg.role === 'tool') {
      return {
        role: 'user',
        content: `[LORPH_TOOL_RESULT id="${msg.toolCallId || 'tool'}" name="${msg.toolName || 'tool'}" status="${msg.isError ? 'error' : 'ok'}"]\n${msg.content}\n[/LORPH_TOOL_RESULT]`,
      };
    }
    if (msg.role === 'assistant' && Array.isArray(msg.toolCalls) && msg.toolCalls.length > 0) {
      const renderedCalls = msg.toolCalls
        .map((tc) => `<lorph_tool_call>${JSON.stringify({ name: tc.name, arguments: tc.arguments || {} })}</lorph_tool_call>`)
        .join('\n');
      const baseText = typeof msg.content === 'string' ? msg.content : JSON.stringify(msg.content);
      return {
        role: 'assistant',
        content: [baseText, renderedCalls].filter((s) => Boolean(s && s.trim())).join('\n'),
      };
    }
    return {
      role: msg.role,
      content: msg.content,
    };
  });
}

export class AgentLoop {
  private readonly streamStructured: StructuredModelStreamer;
  private readonly listSkills: () => SkillMetadataItem[];
  private readonly listMcpServers: () => McpServerItem[];
  private readonly getMcpToolCount: () => number;
  private readonly onRunCompleted?: AgentLoopDependencies['onRunCompleted'];

  constructor(deps: AgentLoopDependencies = {}) {
    this.streamStructured = deps.streamStructured || llmRouter.routeAndStreamStructured.bind(llmRouter);
    this.listSkills = deps.listSkills || (() => []);
    this.listMcpServers = deps.listMcpServers || (() => []);
    this.getMcpToolCount = deps.getMcpToolCount || (() => 0);
    this.onRunCompleted = deps.onRunCompleted;
  }

  public async executeRun(input: {
    runId: string;
    sessionId: string;
    goal: string;
    model: string;
    approvalMode: AgentApprovalMode;
    workspace: WorkspaceInfo | null;
    selectedWorkspaces?: WorkspaceInfo[];
    maxSteps: number;
    endpoint?: string;
    apiKey?: string;
    history?: Array<{ role: 'user' | 'assistant'; content: string }>;
    resumeCheckpoint?: AgentCheckpointSnapshot | null;
    signal: AbortSignal;
    getPauseSignal?: () => AbortSignal;
    isPausedFn?: () => boolean;
    waitIfPausedFn?: () => Promise<void>;
    isBrowserApprovalRevoked?: () => boolean;
    onBrowserApprovalGranted?: () => void;
    isBrowserAutonomousEnabled?: () => boolean;
    browserAutonomousModeInitial?: boolean;
    onBrowserChallengePause?: () => void;
    emit: (ev: AgentStreamEvent) => void;
  }): Promise<AgentRunSnapshot> {
    const { runId, goal, model, approvalMode, selectedWorkspaces = [], signal, emit } = input;
    let workspace = input.workspace;
    const taskGraph = new TaskGraph(runId, agentStore.getTasks(runId));
    const execCaps = await executionService.getCapabilities();
    const approvedPaths = new Set<string>(input.resumeCheckpoint?.approvedPaths || []);
    let runWorkspaceAutoApproved = Boolean(input.resumeCheckpoint?.rememberedRunAutoApprove);
    let browserReadViewApproved = Boolean(input.resumeCheckpoint?.browserReadViewApproved);
    const isBrowserViewApprovedNow = () =>
      browserReadViewApproved && !input.isBrowserApprovalRevoked?.();
    const isBrowserAutonomousNow = () =>
      Boolean(
        input.isBrowserAutonomousEnabled
          ? input.isBrowserAutonomousEnabled()
          : input.browserAutonomousModeInitial ?? input.resumeCheckpoint?.browserAutonomousMode
      );

    let effectiveMaxSteps = Math.max(input.maxSteps, input.resumeCheckpoint?.maxSteps || input.maxSteps);
    let adaptiveExtensions = 0;

    let eventSeq = agentStore.getActivityEvents(runId).length;
    const emitActivity = (
      payload: DistributiveOmit<AgentActivityEvent, 'id' | 'runId' | 'seq' | 'timestamp'> & Partial<Pick<AgentActivityEventBase, 'timestamp'>>
    ): AgentActivityEvent => {
      eventSeq += 1;
      const fullEvent = {
        id: `act_${randomUUID().slice(0, 10)}`,
        runId,
        seq: eventSeq,
        timestamp: Date.now(),
        ...payload,
      } as AgentActivityEvent;
      try {
        agentStore.appendActivityEvent(runId, fullEvent);
      } catch {}
      emit({ type: 'activity_event', event: fullEvent });
      return fullEvent;
    };

    const isArabicGoal = /[\u0600-\u06FF]/.test(goal);
    const upsertProgressLedger = (entry: ProgressLedgerEntry) => {
      try {
        agentStore.appendProgressLedgerEntry(runId, entry);
      } catch {}
      emit({ type: 'progress_ledger', entry });
    };

    agentStore.updateRun(runId, {
      status: 'running',
      maxSteps: effectiveMaxSteps,
      executionAvailable: execCaps.executionAvailable,
      executionReason: execCaps.reason,
    });
    emit({ type: 'run_status', status: 'running' });

    if (input.resumeCheckpoint) {
      upsertProgressLedger({
        id: `resume_${input.resumeCheckpoint.stepIndex}`,
        stage: 'planning',
        summary: isArabicGoal ? 'استئناف التنفيذ من نقطة الحفظ' : 'Resumed From Checkpoint',
        details: isArabicGoal
          ? `متابعة التنفيذ من الخطوة ${input.resumeCheckpoint.stepIndex}`
          : `Continuing from step ${input.resumeCheckpoint.stepIndex}`,
        status: 'done',
        timestamp: Date.now(),
      });
      emitActivity({
        type: 'retry',
        taskId: taskGraph.getCurrentActiveTaskId(),
        title: 'Resumed From Checkpoint',
        summary: `Continuing from step ${input.resumeCheckpoint.stepIndex}`,
        status: 'in_progress',
        detail: `Restored checkpoint at turn ${input.resumeCheckpoint.turnIndex}`,
        attempt: 1,
        maxAttempts: 1,
      });
    } else {
      upsertProgressLedger({
        id: 'agent_init',
        stage: 'planning',
        summary: isArabicGoal ? 'تهيئة المهمة وفحص البيئة' : 'Initializing task & sandbox checks',
        details: execCaps.executionAvailable
          ? isArabicGoal
            ? 'البيئة جاهزة لتنفيذ الأدوات المقيدة.'
            : 'Sandboxed tool execution ready.'
          : isArabicGoal
          ? 'وضع القراءة والفحص فقط — أدوات التعديل وتنفيذ الأوامر محجوبة أمنياً.'
          : 'Read-only inspection mode — mutations, deletions, and shell execution hard-blocked.',
        status: 'done',
        timestamp: Date.now(),
      });
      emitActivity({
        type: 'task_started',
        title: 'Agent Task Started',
        summary: goal.slice(0, 140),
        status: 'in_progress',
        goal,
      });
    }

    const recentAgentContext = [
      ...(Array.isArray(input.history) ? input.history.slice(-2).map((h) => h?.content || '') : []),
      goal,
    ]
      .join(' ')
      .slice(-500)
      .trim();

    const sysPrompt = buildAgentSystemPrompt({
      workspace,
      selectedWorkspaces,
      executionStatus: execCaps,
      approvalMode,
      skills: this.listSkills(),
      mcpToolCount: this.getMcpToolCount(),
      mcpServers: this.listMcpServers(),
      registeredToolNames: toolRegistry.getToolDefinitions().map((t) => t.name),
      maxSteps: effectiveMaxSteps,
      userMemoryBlock: buildCrossModelMemoryPromptBlock(goal, recentAgentContext),
    });

    const restoredHistory = input.resumeCheckpoint?.conversation?.length
      ? sanitizeResumedConversation(input.resumeCheckpoint.conversation.filter((m) => m.role !== 'system'))
      : [];
    const lastRestored = restoredHistory[restoredHistory.length - 1];
    const needsContinueUserMsg =
      restoredHistory.length > 0 &&
      lastRestored?.role !== 'user';

    const conversation: StructuredMessage[] = restoredHistory.length
      ? [
          { role: 'system', content: sysPrompt },
          ...restoredHistory,
          ...(needsContinueUserMsg
            ? [
                {
                  role: 'user' as const,
                  content:
                    `The previous run was interrupted before finishing. Original user goal:\n"""\n${goal}\n"""\nContinue executing the remaining pending tasks cleanly from the restored checkpoint. Do NOT claim an interrupted step succeeded unless you re-run and verify it, and do NOT repeat completed writes already confirmed in the checkpoint.`,
                },
              ]
            : []),
        ]
      : [{ role: 'system', content: sysPrompt }];

    if (!input.resumeCheckpoint || restoredHistory.length === 0) {
      if (Array.isArray(input.history)) {
        for (const h of input.history.slice(-6)) {
          if (h?.content?.trim()) {
            conversation.push({ role: h.role, content: h.content });
          }
        }
      }
      conversation.push({
        role: 'user',
        content: input.resumeCheckpoint
          ? `${goal}\n\n[Note: The previous attempt was interrupted by a server restart at turn 0 before completing. Inspect fresh as needed, never claim prior checks already finished, and complete the user's exact request above.]`
          : goal,
      });
    }

    let stepIndex = input.resumeCheckpoint?.stepIndex ?? (agentStore.getRunSnapshot(runId)?.stepCount || 0);
    let turnIndex = input.resumeCheckpoint?.turnIndex ?? 0;
    let consecutiveErrorSig = '';
    let consecutiveErrorCount = 0;
    const errorCountBySig = new Map<string, number>();
    let consecutiveEmptySearchQuery = '';
    let consecutiveEmptySearchCount = 0;
    let interruptedRecoveryRetries = 0;
    let zeroToolEnforcementRetries = 0;
    let inspectionDepthRetries = 0;
    let webWorkflowRetries = 0;
    let totalToolsExecuted = input.resumeCheckpoint?.stepIndex || 0;
    let observedProjectTotalFiles = 0;
    let hasMutatedFiles = false;
    const usedCapabilities = new Set<string>();
    const distinctCodeFilesRead = new Set<string>();
    const SHALLOW_ROOT_ONLY_RE = /(?:^|\/)(?:package\.json|package-lock\.json|README\.md|metadata\.json|index\.html|tsconfig\.json|vite\.config\.\w+|\.gitignore)$/i;
    const SOURCE_MODULE_EXT_RE = /\.(?:ts|tsx|js|jsx|mjs|cjs|py|go|rs|java|kt|cpp|c|h|hpp|cs|rb|php|sql|sh|vue|svelte)$/i;
    let usePromptToolEngine = llmRouter.getModelToolCapabilityDetail(model).capability === 'unsupported';

    const pushToolFeedback = (call: ToolCall, content: string, isError: boolean) => {
      if (usePromptToolEngine) {
        conversation.push({
          role: 'user',
          content: `[LORPH_TOOL_RESULT id="${call.id}" name="${call.name}" status="${isError ? 'error' : 'ok'}"]\n${content}\n[/LORPH_TOOL_RESULT]`,
        });
      } else {
        conversation.push({
          role: 'tool',
          toolCallId: call.id,
          toolName: call.name,
          content,
          isError,
        });
      }
    };

    const persistCheckpoint = () => {
      try {
        agentStore.saveCheckpoint(runId, {
          stepIndex,
          turnIndex,
          maxSteps: effectiveMaxSteps,
          conversation: compactConversationForCheckpoint(conversation),
          approvedPaths: Array.from(approvedPaths),
          rememberedRunAutoApprove: runWorkspaceAutoApproved,
          browserReadViewApproved: isBrowserViewApprovedNow(),
          browserAutonomousMode: isBrowserAutonomousNow(),
          savedAt: Date.now(),
        });
      } catch {}
    };

    const recordFailureOutcome = (
      toolName: string,
      errMsg: string,
      severity: FailureSeverity
    ) => {
      const sig = `${toolName}:${errMsg.slice(0, 100)}`;
      if (sig === consecutiveErrorSig) {
        consecutiveErrorCount += 1;
      } else {
        consecutiveErrorSig = sig;
        consecutiveErrorCount = 1;
      }
      const totalForSig = (errorCountBySig.get(sig) || 0) + 1;
      errorCountBySig.set(sig, totalForSig);

      if (severity === 'non_retryable' && consecutiveErrorCount >= 2) {
        throw new Error(
          `Stopped repeated non-retryable failure on "${toolName}": ${errMsg.slice(0, 180)}`
        );
      }
      if (consecutiveErrorCount >= 3 || totalForSig >= 4) {
        throw new Error(
          `Circuit breaker triggered: tool "${toolName}" failed repeatedly (${errMsg.slice(0, 160)}).`
        );
      }
    };

    try {
      while (true) {
        if (signal?.aborted) {
          throw new Error('AGENT_RUN_CANCELLED');
        }

        if (stepIndex >= effectiveMaxSteps) {
          const hasOpenTasks = taskGraph.getTasks().some(
            (t) => t.status === 'pending' || t.status === 'in-progress'
          );
          if ((hasOpenTasks || totalToolsExecuted > 0) && effectiveMaxSteps >= 8 && adaptiveExtensions < 6 && effectiveMaxSteps < 120 && consecutiveErrorCount === 0) {
            adaptiveExtensions += 1;
            effectiveMaxSteps = Math.min(120, effectiveMaxSteps + 15);
            agentStore.updateRun(runId, { maxSteps: effectiveMaxSteps });
            const extendedSnap = agentStore.getRunSnapshot(runId);
            if (extendedSnap) emit({ type: 'snapshot', run: extendedSnap });
            persistCheckpoint();
            emitActivity({
              type: 'warning',
              taskId: taskGraph.getCurrentActiveTaskId(),
              title: 'Step Budget Extended',
              status: 'in_progress',
              detail: `Active execution continuing; dynamically extended budget to ${effectiveMaxSteps}.`,
            });
          } else {
            break;
          }
        }

        const TURN_FIRST_CHUNK_TIMEOUT_MS = 65_000;
        const TURN_IDLE_TIMEOUT_MS = 55_000;
        const createCombinedTurnSignal = (): {
          signal: AbortSignal;
          markActivity: () => void;
          wasTimedOut: () => boolean;
          cleanup: () => void;
        } => {
          const ctrl = new AbortController();
          const pauseSig = input.getPauseSignal?.();
          let timedOut = false;
          let timer: ReturnType<typeof setTimeout> | null = null;
          const resetTimer = (ms: number, reason: string) => {
            if (timer) clearTimeout(timer);
            timer = setTimeout(() => {
              timedOut = true;
              ctrl.abort(`timeout: ${reason}`);
            }, ms);
          };
          const abortFromParent = () => ctrl.abort(signal?.reason || 'Cancelled by user');
          const abortFromPause = () => ctrl.abort(pauseSig?.reason || 'Paused by user');
          if (signal?.aborted) ctrl.abort(signal.reason || 'Cancelled by user');
          else signal?.addEventListener('abort', abortFromParent, { once: true });
          if (pauseSig?.aborted) ctrl.abort(pauseSig.reason || 'Paused by user');
          else pauseSig?.addEventListener('abort', abortFromPause, { once: true });
          resetTimer(TURN_FIRST_CHUNK_TIMEOUT_MS, 'Upstream model did not start responding within 65s.');
          return {
            signal: ctrl.signal,
            markActivity: () => resetTimer(TURN_IDLE_TIMEOUT_MS, 'Upstream model stalled mid-stream for 55s.'),
            wasTimedOut: () => timedOut,
            cleanup: () => {
              if (timer) {
                clearTimeout(timer);
                timer = null;
              }
              signal?.removeEventListener('abort', abortFromParent);
              pauseSig?.removeEventListener('abort', abortFromPause);
            },
          };
        };

        const handlePauseBarrier = async () => {
          if (signal?.aborted) throw new Error('AGENT_RUN_CANCELLED');
          if (!input.isPausedFn?.()) return;
          persistCheckpoint();
          agentStore.updateRun(runId, { status: 'paused' });
          emit({ type: 'run_status', status: 'paused' });
          await input.waitIfPausedFn?.();
          if (signal?.aborted) throw new Error('AGENT_RUN_CANCELLED');
          agentStore.updateRun(runId, { status: 'running' });
          emit({ type: 'run_status', status: 'running' });
        };

        await handlePauseBarrier();

        turnIndex += 1;
        const tools = toolRegistry.getToolDefinitions();
        const outputBeforeTurn = agentStore.getAssistantOutput(runId);
        let turnText = '';
        let turnReasoning = '';
        let emittedAnalysisForTurn = false;
        let assembledCalls: ToolCall[] = [];
        let parseErrorsCount = 0;
        let streamInterrupted = false;
        let interruptReason: string | undefined;

        let pausedMidStream = false;

        for (let modeAttempt = 0; modeAttempt < 2; modeAttempt += 1) {
          turnText = '';
          turnReasoning = '';
          emittedAnalysisForTurn = false;
          assembledCalls = [];
          parseErrorsCount = 0;
          streamInterrupted = false;
          interruptReason = undefined;
          pausedMidStream = false;
          let visibleFlushedLen = 0;

          agentStore.updateRun(runId, { status: 'waiting_model' });
          emit({ type: 'run_status', status: 'waiting_model' });

          const boundedConversation = buildBoundedLlmConversation(conversation);
          const outboundMessages = usePromptToolEngine
            ? toPromptModeMessages(boundedConversation, tools)
            : boundedConversation;

          const pauseSignalForTurn = input.getPauseSignal?.();
          const turnSignalHandle = createCombinedTurnSignal();
          try {
            for await (const chunk of this.streamStructured(model, outboundMessages, {
              ...(usePromptToolEngine ? {} : { tools, toolChoice: 'auto' as const }),
              temperature: 0.2,
              endpoint: input.endpoint,
              apiKey: input.apiKey,
              operationType: 'agent',
              signal: turnSignalHandle.signal,
            })) {
              if (signal?.aborted) throw new Error('AGENT_RUN_CANCELLED');
              turnSignalHandle.markActivity();
              if (input.isPausedFn?.() || pauseSignalForTurn?.aborted || input.getPauseSignal?.().aborted) {
                pausedMidStream = true;
                break;
              }
              if (chunk.type === 'reasoning' && chunk.delta) {
                turnReasoning += chunk.delta;
                agentStore.appendReasoning(runId, chunk.delta);
                emit({ type: 'reasoning_delta', delta: chunk.delta });
                if (!emittedAnalysisForTurn && isMeaningfulReasoningClause(turnReasoning)) {
                  emittedAnalysisForTurn = true;
                  emitActivity({
                    type: 'analysis_started',
                    taskId: taskGraph.getCurrentActiveTaskId(),
                    title: isArabicGoal ? `تحليل الخطوة ${turnIndex}` : `Analyzing step ${turnIndex}`,
                    status: 'in_progress',
                    detail: turnReasoning.trim().slice(0, 240),
                  });
                  upsertProgressLedger({
                    id: `turn_${turnIndex}_plan`,
                    stage: 'planning',
                    summary: isArabicGoal
                      ? `تقييم الخطوة ${turnIndex} واختيار الأدوات`
                      : `Evaluating step ${turnIndex} & selecting tools`,
                    status: 'active',
                    timestamp: Date.now(),
                  });
                }
              } else if (chunk.type === 'text' && chunk.delta) {
                turnText += chunk.delta;
                const tagStart = findPromptToolTagStart(turnText);
                const relatedStart = findRelatedQuestionMarkerIndex(turnText);
                const cutIndices = [tagStart, relatedStart].filter((n) => n >= 0);
                const earliestCut = cutIndices.length > 0 ? Math.min(...cutIndices) : -1;
                const deferPassiveFlush =
                  totalToolsExecuted === 0 &&
                  zeroToolEnforcementRetries < 2 &&
                  needsMandatoryToolExecution(goal) &&
                  earliestCut < 0 &&
                  turnText.length < 1600;

                if (deferPassiveFlush) {
                  // Hold initial pre-tool draft until tool call begins or substantive output confirms it's not a passive deferral
                } else if (earliestCut >= 0) {
                  if (earliestCut > visibleFlushedLen) {
                    const safeSlice = turnText.slice(visibleFlushedLen, earliestCut);
                    visibleFlushedLen = earliestCut;
                    agentStore.appendAssistantOutput(runId, safeSlice);
                    emit({ type: 'text_delta', delta: safeSlice });
                  }
                } else {
                  const lastOpen = Math.max(turnText.lastIndexOf('<'), turnText.lastIndexOf('```'));
                  const promptHoldBack =
                    lastOpen >= visibleFlushedLen && turnText.length - lastOpen <= 20
                      ? lastOpen
                      : turnText.length;
                  const relatedHoldBack = computeSafeStreamHoldbackIndex(turnText);
                  const holdBack = Math.min(promptHoldBack, relatedHoldBack);
                  if (holdBack > visibleFlushedLen) {
                    const safeSlice = turnText.slice(visibleFlushedLen, holdBack);
                    visibleFlushedLen = holdBack;
                    agentStore.appendAssistantOutput(runId, safeSlice);
                    emit({ type: 'text_delta', delta: safeSlice });
                  }
                }
              } else if (chunk.type === 'done') {
                assembledCalls = Array.isArray(chunk.toolCalls) ? chunk.toolCalls : [];
                parseErrorsCount = Array.isArray(chunk.parseErrors) ? chunk.parseErrors.length : 0;
                streamInterrupted = Boolean(chunk.interrupted);
                interruptReason = chunk.interruptReason;
              }
            }
            if (!signal?.aborted && (pauseSignalForTurn?.aborted || input.isPausedFn?.() || input.getPauseSignal?.().aborted)) {
              pausedMidStream = true;
            }
          } catch (streamErr: any) {
            if (signal?.aborted) throw new Error('AGENT_RUN_CANCELLED');
            if (pauseSignalForTurn?.aborted || input.isPausedFn?.() || input.getPauseSignal?.().aborted) {
              pausedMidStream = true;
            } else {
              const msg = String(streamErr?.message || '');
              if (turnSignalHandle.wasTimedOut()) {
                streamInterrupted = true;
                interruptReason = isArabicGoal
                  ? 'انتهت مهلة انتظار استجابة النموذج الخارجي (لم يرد خلال 65 ثانية). يمكنك إعادة المحاولة أو التبديل إلى نموذج أسرع.'
                  : 'Upstream model timed out without responding (65s watchdog). Retry or switch to a faster model.';
              } else if (!usePromptToolEngine && modeAttempt === 0 && isUnsupportedToolsUpstreamError(msg)) {
                usePromptToolEngine = true;
                agentStore.setAssistantOutput(runId, outputBeforeTurn);
                emitActivity({
                  type: 'retry',
                  taskId: taskGraph.getCurrentActiveTaskId(),
                  title: 'Switching to LORPH Prompt Tool Engine',
                  status: 'warning',
                  detail: 'Upstream model/gateway rejected native tools parameter; retrying via LORPH prompt-driven tool protocol.',
                  attempt: 1,
                  maxAttempts: 1,
                });
                continue;
              } else {
                throw streamErr;
              }
            }
          } finally {
            turnSignalHandle.cleanup();
          }

          if (assembledCalls.length === 0 && turnText.trim()) {
            const extracted = extractPromptToolCalls(turnText);
            if (extracted.calls.length > 0) {
              usePromptToolEngine = true;
              assembledCalls = extracted.calls;
              const cleanTurnText = extracted.strippedText;
              const expectedOutput = outputBeforeTurn
                ? cleanTurnText
                  ? `${outputBeforeTurn}${outputBeforeTurn.endsWith('\n') ? '' : '\n'}${cleanTurnText}`
                  : outputBeforeTurn
                : cleanTurnText;
              agentStore.setAssistantOutput(runId, expectedOutput);
              const snap = agentStore.getRunSnapshot(runId);
              if (snap) emit({ type: 'snapshot', run: snap });
              turnText = cleanTurnText;
              visibleFlushedLen = turnText.length;
            }
          }

          const explicitPolicyRefusalOnTurn =
            assembledCalls.length === 0 && totalToolsExecuted === 0 && isExplicitPolicyRefusal(turnText);
          const shouldDeferTrailingFlush =
            assembledCalls.length === 0 &&
            totalToolsExecuted === 0 &&
            !explicitPolicyRefusalOnTurn &&
            zeroToolEnforcementRetries < 2 &&
            (needsMandatoryToolExecution(goal) || isFabricatedExecutionClaim(turnText));
          const relatedEnd = findRelatedQuestionMarkerIndex(turnText);
          const flushEndLimit = relatedEnd >= 0 ? relatedEnd : turnText.length;
          if (!shouldDeferTrailingFlush && flushEndLimit > visibleFlushedLen) {
            const trailing = turnText.slice(visibleFlushedLen, flushEndLimit);
            agentStore.appendAssistantOutput(runId, trailing);
            emit({ type: 'text_delta', delta: trailing });
          }

          break;
        }

        if (signal?.aborted) throw new Error('AGENT_RUN_CANCELLED');

        if (pausedMidStream || input.isPausedFn?.()) {
          if (turnText.trim() && assembledCalls.length === 0) {
            conversation.push({ role: 'assistant', content: turnText });
          }
          await handlePauseBarrier();
          if (assembledCalls.length === 0) {
            if (turnText.trim()) {
              conversation.push({
                role: 'user',
                content:
                  'The user paused mid-response and clicked Resume. Continue seamlessly from where your previous message stopped without repeating text already sent.',
              });
            }
            continue;
          }
        }

        // Close per-turn planning stage cleanly and flush persisted reasoning text
        if (turnReasoning) {
          agentStore.flushReasoning(runId);
        }
        if (emittedAnalysisForTurn) {
          upsertProgressLedger({
            id: `turn_${turnIndex}_plan`,
            stage: assembledCalls.length > 0 ? 'executing' : 'synthesizing',
            summary: isArabicGoal
              ? assembledCalls.length > 0
                ? `تم اختيار ${assembledCalls.length} أداة للتنفيذ في الخطوة ${turnIndex}`
                : `صياغة الملخص النهائي بناءً على الأدلة`
              : assembledCalls.length > 0
              ? `Selected ${assembledCalls.length} tool(s) for stage ${turnIndex}`
              : `Synthesizing evidence-backed response`,
            status: 'done',
            timestamp: Date.now(),
          });
        }

        agentStore.updateRun(runId, { status: 'running' });
        emit({ type: 'run_status', status: 'running' });

        if (streamInterrupted && assembledCalls.length === 0 && !turnText.trim() && interruptedRecoveryRetries < 1) {
          interruptedRecoveryRetries += 1;
          agentStore.updateRun(runId, { status: 'recovering' });
          emit({ type: 'run_status', status: 'recovering' });
          emitActivity({
            type: 'retry',
            taskId: taskGraph.getCurrentActiveTaskId(),
            title: 'Retrying interrupted model stream',
            status: 'warning',
            detail: interruptReason || 'Upstream stream ended prematurely; retrying request.',
            attempt: interruptedRecoveryRetries,
            maxAttempts: 1,
          });
          continue;
        }

        if (streamInterrupted) {
          emitActivity({
            type: 'warning',
            taskId: taskGraph.getCurrentActiveTaskId(),
            title: 'Model stream interrupted',
            status: 'warning',
            detail: interruptReason || 'Upstream stream ended before terminal chunk; preserved received output.',
          });
        }

        if (usePromptToolEngine && assembledCalls.length > 0) {
          const renderedCalls = assembledCalls
            .map((tc) => `<lorph_tool_call>${JSON.stringify({ name: tc.name, arguments: tc.arguments || {} })}</lorph_tool_call>`)
            .join('\n');
          conversation.push({
            role: 'assistant',
            content: [turnText, renderedCalls].filter((s) => Boolean(s && s.trim())).join('\n'),
          });
        } else {
          conversation.push({
            role: 'assistant',
            content: turnText,
            ...(assembledCalls.length > 0 ? { toolCalls: assembledCalls } : {}),
          });
        }

        // No tool calls -> model finished response (or stream interrupted with partial text)
        if (assembledCalls.length === 0) {
          if (streamInterrupted && !turnText.trim() && !turnReasoning.trim()) {
            throw new Error(interruptReason || 'Upstream stream ended before generating output.');
          }
          const requiresRealToolCall = needsMandatoryToolExecution(goal);
          const fabricatedZeroToolReply = totalToolsExecuted === 0 && isFabricatedExecutionClaim(turnText);
          const explicitPolicyRefusal = totalToolsExecuted === 0 && isExplicitPolicyRefusal(turnText);
          if (
            !streamInterrupted &&
            totalToolsExecuted === 0 &&
            !explicitPolicyRefusal &&
            zeroToolEnforcementRetries < 2 &&
            (requiresRealToolCall || fabricatedZeroToolReply)
          ) {
            zeroToolEnforcementRetries += 1;
            usePromptToolEngine = true;
            agentStore.setAssistantOutput(runId, outputBeforeTurn);
            const resetSnap = agentStore.getRunSnapshot(runId);
            if (resetSnap) emit({ type: 'snapshot', run: resetSnap });
            emitActivity({
              type: 'retry',
              taskId: taskGraph.getCurrentActiveTaskId(),
              title: fabricatedZeroToolReply ? 'Blocked unverified completion claim' : 'Enforcing real tool execution',
              status: 'warning',
              detail: fabricatedZeroToolReply
                ? 'Model claimed execution/environment status without running any tool; enforcing real tool invocation.'
                : 'Model replied without calling any tool on an action goal; enforcing direct tool invocation.',
              attempt: zeroToolEnforcementRetries,
              maxAttempts: 2,
            });
            conversation.push({
              role: 'user',
              content:
                `SYSTEM EXECUTION ENFORCEMENT (ZERO TOOLS HAVE BEEN EXECUTED YET): Do NOT claim files/folders were created, deleted, started, or ready, do NOT claim Node.js or npm is missing, and do NOT claim there is no browser tool to open URLs. Real registered tools include \`playwright_browser\` (for opening/viewing/scrolling any webpage or URL), \`web_search_and_read\`, \`fs_mkdir\`, \`fs_write_file\`, \`fs_list\`, \`project_overview\`, and \`exec_command\`. For the user request ("${goal.slice(0, 220)}"), you MUST invoke the matching real tool NOW.\nIf native tool calling is unavailable, output ONLY a tool call tag like:\n<lorph_tool_call>{"name":"playwright_browser","arguments":{"action":"open","url":"https://example.com"}}</lorph_tool_call>`,
            });
            continue;
          }
          if (
            !streamInterrupted &&
            totalToolsExecuted === 0 &&
            !explicitPolicyRefusal &&
            (requiresRealToolCall || fabricatedZeroToolReply)
          ) {
            const isArabicGoal = /[\u0600-\u06FF]/.test(goal);
            const failureMsg = fabricatedZeroToolReply
              ? isArabicGoal
                ? 'تم إيقاف المهمة لأن النموذج ادّعى تنفيذ أوامر أو إنشاء/حذف ملفات أو عدم توفر Node.js دون تنفيذ أي أداة حقيقية (0 أداة منفّذة). يرجى تجربة نموذج داعم لاستدعاء الأدوات أو إعادة المحاولة.'
                : 'Agent run failed because the model fabricated execution or environment claims without invoking any real tool (0 tools executed).'
              : isArabicGoal
              ? 'توقفت المهمة لأن النموذج ردّ نصياً ولم يستدعِ أي أداة حقيقية رغم إعادة المحاولة (0 أداة منفّذة). يرجى تجربة نموذج داعم للأدوات أو إعادة صياغة الطلب.'
              : 'Agent run failed because the model responded without executing any required tool after enforcement retries (0 tools executed).';
            const failedTasks = taskGraph.finalizeOpenTasks('failed');
            if (failedTasks.length > 0) {
              emit({
                type: 'tasks_updated',
                planVersion: taskGraph.getPlanVersion(),
                tasks: failedTasks,
              });
            }
            emitActivity({
              type: 'task_failed',
              taskId: taskGraph.getCurrentActiveTaskId(),
              title: isArabicGoal ? 'لم يتم استدعاء أي أداة' : 'Tool Execution Not Triggered',
              status: 'failed',
              error: isArabicGoal ? '0 أداة منفّذة بعد إعادة المحاولة' : '0 tool calls executed after enforcement retries',
            });
            persistCheckpoint();
            agentStore.updateRun(runId, {
              status: 'failed',
              stepCount: stepIndex,
              errorMessage: failureMsg,
              completedAt: Date.now(),
            });
            emit({
              type: 'run_status',
              status: 'failed',
              errorMessage: failureMsg,
            });
            return agentStore.getRunSnapshot(runId)!;
          }
          // Deep Inspection Reflection Gate: block premature superficial codebase summaries when only root manifests/1-2 files were read
          if (
            !streamInterrupted &&
            !hasMutatedFiles &&
            totalToolsExecuted > 0 &&
            inspectionDepthRetries < 1 &&
            isCodebaseInspectionGoal(goal) &&
            (observedProjectTotalFiles === 0 || observedProjectTotalFiles >= 10) &&
            distinctCodeFilesRead.size < 4 &&
            effectiveMaxSteps - stepIndex >= 4
          ) {
            inspectionDepthRetries += 1;
            agentStore.setAssistantOutput(runId, outputBeforeTurn);
            const resetSnap = agentStore.getRunSnapshot(runId);
            if (resetSnap) emit({ type: 'snapshot', run: resetSnap });
            emitActivity({
              type: 'retry',
              taskId: taskGraph.getCurrentActiveTaskId(),
              title: 'Deepening Codebase Inspection',
              status: 'in_progress',
              detail: `Only ${distinctCodeFilesRead.size} source module(s) inspected so far; enforcing deeper multi-module inspection before summarizing.`,
              attempt: inspectionDepthRetries,
              maxAttempts: 1,
            });
            const alreadyReadList = Array.from(distinctCodeFilesRead);
            conversation.push({
              role: 'user',
              content: [
                `SYSTEM DEPTH ENFORCEMENT: Your inspection so far only read ${alreadyReadList.length} core source module(s) (${alreadyReadList.join(', ') || 'only root manifests/README'}).`,
                `This repository has ${observedProjectTotalFiles || 'many'} files. Do NOT produce a superficial summary yet.`,
                `Right now, inspect the actual core implementation modules across subsystems in PARALLEL using \`fs_list\` and \`fs_read\` / \`workspace_read_file\` (with larger \`maxLines\` such as 500–1200) and \`project_find_symbol\`: backend entry & API routes, LLM/provider router, database/persistence schema, deep research / AI engines, agent/security policy modules, and primary frontend components.`,
                `Read at least 5+ distinct source modules across these layers BEFORE writing your final grounded architectural analysis.`,
              ].join('\n'),
            });
            continue;
          }
          // Smart Web/App Craft, Verification & Live Browser Enforcement Gate
          if (
            !streamInterrupted &&
            hasMutatedFiles &&
            webWorkflowRetries < 1 &&
            effectiveMaxSteps - stepIndex >= 3 &&
            (detectWebBuildGoal(goal) || hasLazyUserHandoff(turnText))
          ) {
            const missingSteps: string[] = [];
            if (!usedCapabilities.has('skills') && !usedCapabilities.has('ui_ux_pro_max') && !usedCapabilities.has('awesome_design_md')) {
              missingSteps.push(
                'Call `load_skill` (e.g. `design-taste-frontend` or `impeccable`) and `ui_ux_pro_max_search` to validate UI design tokens/palettes.'
              );
            }
            if (!usedCapabilities.has('code_graph') && !usedCapabilities.has('sitemap_flow')) {
              missingSteps.push(
                'Call `code_graph_analyze` (LORPH Native Code Graph Engine) and/or `sitemap_flow_scan` on the created/modified project folder so architecture & user flows appear in the Live Workspace panel.'
              );
            }
            if (!usedCapabilities.has('exec_verify') && execCaps.executionAvailable) {
              missingSteps.push(
                'Verify the project directly with `exec_command` (e.g. `node --check server.js`, tests, or `npm install` inside `/tmp/<project-name>`). Do NOT tell the user "install Node.js" or "run it yourself" — Node.js IS already installed!'
              );
            }
            if (!usedCapabilities.has('browser_preview')) {
              missingSteps.push(
                'Open/verify the running site or HTML output using `playwright_browser` (`open`, `snapshot`, `screenshot`) so the user can visually preview the result right inside LORPH.'
              );
            }
            if (missingSteps.length > 0 && (hasLazyUserHandoff(turnText) || !usedCapabilities.has('exec_verify') || !usedCapabilities.has('browser_preview'))) {
              webWorkflowRetries += 1;
              agentStore.setAssistantOutput(runId, outputBeforeTurn);
              const resetSnap = agentStore.getRunSnapshot(runId);
              if (resetSnap) emit({ type: 'snapshot', run: resetSnap });
              emitActivity({
                type: 'retry',
                taskId: taskGraph.getCurrentActiveTaskId(),
                title: 'Running required verification & preview checks',
                status: 'in_progress',
                detail: `Enforcing missing capabilities before completion: ${missingSteps.length} check(s).`,
                attempt: webWorkflowRetries,
                maxAttempts: 1,
              });
              conversation.push({
                role: 'user',
                content: [
                  `SYSTEM WORKFLOW ENFORCEMENT: You created/modified a web project, but skipped essential LORPH capabilities or handed off execution to the user.`,
                  `Before giving your final response, execute these missing steps NOW:`,
                  ...missingSteps.map((s, i) => `${i + 1}. ${s}`),
                  `Do NOT tell the user to install Node.js or run the project manually until you genuinely ran verification tools and inspected real output.`,
                ].join('\n'),
              });
              continue;
            }
          }
          if (turnText.trim() || turnReasoning.trim()) {
            const hasOpenPlanTasks = taskGraph.getTasks().some(
              (t) => t.status === 'pending' || t.status === 'in-progress'
            );
            const rawAccumulated = agentStore.getAssistantOutput(runId) || turnText;
            const extractedFromTurn = extractRelatedQuestionsFromOutput(turnText);
            const extractedFromAll = extractRelatedQuestionsFromOutput(rawAccumulated);
            const rawRelated =
              extractedFromTurn.relatedQuestions.length > 0
                ? extractedFromTurn.relatedQuestions
                : extractedFromAll.relatedQuestions;
            const filteredRelated = rawRelated.filter((q) => !isConversationalFillerQuestion(q));
            const cleanSummary = extractedFromAll.cleanContent || extractedFromTurn.cleanContent || rawAccumulated;
            const relatedQuestions =
              filteredRelated.length > 0
                ? filteredRelated
                : !streamInterrupted && cleanSummary.trim().length >= 30
                ? buildAgentFallbackRelatedQuestions(goal, cleanSummary)
                : [];

            if (cleanSummary !== rawAccumulated) {
              agentStore.setAssistantOutput(runId, cleanSummary);
            }

            if (streamInterrupted && hasOpenPlanTasks) {
              taskGraph.finalizeOpenTasks('need-help');
              emit({
                type: 'tasks_updated',
                planVersion: taskGraph.getPlanVersion(),
                tasks: taskGraph.getTasks(),
              });
              const pauseReason = interruptReason || 'Upstream stream ended before terminal chunk; partial output preserved.';
              emitActivity({
                type: 'task_failed',
                title: 'Run Paused (Stream Interrupted)',
                status: 'warning',
                error: pauseReason,
                partialPreserved: true,
              });
              persistCheckpoint();
              agentStore.updateRun(runId, {
                status: 'paused_interrupted',
                stepCount: stepIndex,
                summary: cleanSummary,
                relatedQuestions,
                errorMessage: pauseReason,
              });
              const snapPaused = agentStore.getRunSnapshot(runId);
              if (snapPaused && cleanSummary !== rawAccumulated) {
                emit({ type: 'snapshot', run: snapPaused });
              }
              emit({
                type: 'run_status',
                status: 'paused_interrupted',
                errorMessage: pauseReason,
                summary: cleanSummary,
                ...(relatedQuestions.length > 0 ? { relatedQuestions } : {}),
              });
              return agentStore.getRunSnapshot(runId)!;
            }

            const finalizedTasks = taskGraph.finalizeOpenTasks('completed');
            if (finalizedTasks.length > 0) {
              emit({
                type: 'tasks_updated',
                planVersion: taskGraph.getPlanVersion(),
                tasks: finalizedTasks,
              });
            }
            emitActivity({
              type: 'task_completed',
              title: 'Task Completed',
              status: 'completed',
              stepCount: stepIndex,
            });
            const usedCapsSummary = usedCapabilities.size > 0
              ? Array.from(usedCapabilities).join(', ')
              : '';
            upsertProgressLedger({
              id: 'run_completed',
              stage: 'completed',
              summary: isArabicGoal ? 'اكتملت المهمة' : 'Run completed',
              details: isArabicGoal
                ? `تم تنفيذ ${totalToolsExecuted} أداة${usedCapsSummary ? ` • القدرات المستخدمة: ${usedCapsSummary}` : ''}`
                : `Completed with ${totalToolsExecuted} tool invocation(s)${usedCapsSummary ? ` • Capabilities: ${usedCapsSummary}` : ''}`,
              status: 'done',
              timestamp: Date.now(),
            });
            persistCheckpoint();
            agentStore.updateRun(runId, {
              status: 'completed',
              stepCount: stepIndex,
              summary: cleanSummary,
              relatedQuestions,
              completedAt: Date.now(),
            });
            const completedSnap = agentStore.getRunSnapshot(runId)!;
            if (cleanSummary !== rawAccumulated || relatedQuestions.length > 0) {
              emit({ type: 'snapshot', run: completedSnap });
            }
            emit({
              type: 'run_status',
              status: 'completed',
              summary: cleanSummary,
              ...(relatedQuestions.length > 0 ? { relatedQuestions } : {}),
            });
            try {
              await this.onRunCompleted?.(completedSnap, { endpoint: input.endpoint, apiKey: input.apiKey });
            } catch {}
            return completedSnap;
          }
          throw new Error('Model returned empty output without tool calls.');
        }

        // Pre-validate & policy-classify all tool calls in the turn so contiguous safe read/search calls can run concurrently
        const PARALLEL_SAFE_TOOLS = new Set([
          'fs_list',
          'fs_search',
          'fs_read',
          'workspace_list_files',
          'workspace_search',
          'workspace_read_file',
          'project_overview',
          'project_search_content',
          'project_find_symbol',
          'web_search_and_read',
          'load_skill',
          'code_graph_analyze',
          'ui_ux_pro_max_search',
          'sitemap_flow_scan',
        ]);

        const recordAndFinalizeExecutedCall = (params: {
          call: ToolCall;
          registered: NonNullable<ReturnType<typeof toolRegistry.getTool>>;
          validatedArgs: Record<string, any>;
          argsSummary: string;
          policyDecision: ReturnType<typeof policyEngine.evaluateToolCall>;
          stepIdx: number;
          taskId: string | undefined;
          startedAt: number;
          serverName?: string;
          execOk: boolean;
          execContent: string;
          execMeta?: Record<string, any>;
        }) => {
          const {
            call,
            registered,
            validatedArgs,
            argsSummary,
            policyDecision,
            stepIdx,
            taskId,
            startedAt,
            serverName,
          } = params;
          let { execOk, execContent, execMeta } = params;
          const durationMs = Date.now() - startedAt;
          totalToolsExecuted += 1;
          if (execOk) {
            if (call.name === 'load_skill') usedCapabilities.add('skills');
            else if (call.name === 'ui_ux_pro_max_search') usedCapabilities.add('ui_ux_pro_max');
            else if (call.name === 'awesome_design_md_fetch') usedCapabilities.add('awesome_design_md');
            else if (call.name === 'code_graph_analyze') usedCapabilities.add('code_graph');
            else if (call.name === 'sitemap_flow_scan') usedCapabilities.add('sitemap_flow');
            else if (call.name === 'threejs_generate_scene' || call.name === 'img2threejs_reconstruct') usedCapabilities.add('threejs');
            else if (call.name === 'playwright_browser') usedCapabilities.add('browser_preview');
            else if (call.name === 'exec_command' || call.name === 'exec_elevated_command') usedCapabilities.add('exec_verify');
            else if (call.name === 'web_search_and_read' || call.name === 'web_deep_research') usedCapabilities.add('web_search');

            // Reflect real verified tool progress onto the TaskGraph so UI never stays stuck at 0/N
            if (taskGraph.recordToolEvidenceProgress(call.name, argsSummary)) {
              emit({
                type: 'tasks_updated',
                planVersion: taskGraph.getPlanVersion(),
                tasks: taskGraph.getTasks(),
              });
            }

            // Auto-register newly created standalone project folder inside /tmp/* as the run's active workspace
            if (!workspace && (call.name === 'fs_mkdir' || call.name === 'fs_write_file')) {
              const rawCreated = String((validatedArgs as any)?.path || '').trim();
              if (rawCreated && path.isAbsolute(rawCreated)) {
                const candidateDir =
                  call.name === 'fs_mkdir' ? path.resolve(rawCreated) : path.dirname(path.resolve(rawCreated));
                const tmpMatch = candidateDir.match(/^\/tmp\/([^/]+)/);
                if (tmpMatch && tmpMatch[1] && !tmpMatch[1].startsWith('lorph-')) {
                  const projectRoot = `/tmp/${tmpMatch[1]}`;
                  try {
                    const registered = workspaceManager.registerWorkspace({
                      rootPath: projectRoot,
                      name: tmpMatch[1],
                      activate: true,
                      selectedForTask: true,
                    });
                    workspace = registered;
                    agentStore.updateRun(runId, { workspaceId: registered.id });
                    const updatedSnap = agentStore.getRunSnapshot(runId);
                    if (updatedSnap) emit({ type: 'snapshot', run: updatedSnap });
                    emitActivity({
                      type: 'warning',
                      taskId: taskGraph.getCurrentActiveTaskId(),
                      title: isArabicGoal ? 'تم ربط مساحة العمل تلقائياً' : 'Workspace Auto-Attached',
                      status: 'completed',
                      detail: `Attached "${projectRoot}" to WorkspaceManager (${registered.id}) for unified edits, graph analysis, and verification.`,
                    });
                  } catch {}
                }
              }
            }
          }

          if (execOk && (call.name === 'fs_search' || call.name === 'workspace_search')) {
            const parsedSearch = safeParseJson(execContent);
            const hitCount = Array.isArray(parsedSearch?.entries)
              ? parsedSearch.entries.length
              : Array.isArray(parsedSearch?.matches)
              ? parsedSearch.matches.length
              : Number(parsedSearch?.count ?? -1);
            if (hitCount === 0) {
              const qKey = String(validatedArgs.query || '').toLowerCase();
              if (qKey === consecutiveEmptySearchQuery) consecutiveEmptySearchCount += 1;
              else {
                consecutiveEmptySearchQuery = qKey;
                consecutiveEmptySearchCount = 1;
              }
              if (consecutiveEmptySearchCount >= 2) {
                execContent +=
                  ' [Hint: Multiple local searches returned 0 matches. If investigating a website, domain, or remote package/repo, use web_search_and_read or ask the user instead of retrying local disk search.]';
              }
            } else {
              consecutiveEmptySearchQuery = '';
              consecutiveEmptySearchCount = 0;
            }
          }

          if (call.name === 'project_overview' && execOk) {
            const parsedOverview = safeParseJson(execContent) || {};
            const tf = Number(parsedOverview?.totalFiles ?? execMeta?.totalFiles ?? 0);
            if (Number.isFinite(tf) && tf > 0) {
              observedProjectTotalFiles = Math.max(observedProjectTotalFiles, tf);
            }
          }
          if ((call.name === 'fs_list' || call.name === 'workspace_list_files') && execOk) {
            const parsedList = safeParseJson(execContent) || {};
            const countVal = Number(parsedList?.totalEntries ?? parsedList?.entries?.length ?? 0);
            if (Number.isFinite(countVal) && countVal > 0) {
              observedProjectTotalFiles = Math.max(observedProjectTotalFiles, countVal);
            }
          }

          if (call.name === 'task_plan_update' && execOk) {
            const parsedPlan = safeParseJson(execContent);
            emitActivity({
              type: 'plan_created',
              taskId,
              toolCallId: call.id,
              title: 'Task Plan Updated',
              summary: `${parsedPlan?.taskCount ?? taskGraph.getTasks().length} task(s)`,
              status: 'completed',
              planVersion: parsedPlan?.planVersion ?? taskGraph.getPlanVersion(),
              taskCount: parsedPlan?.taskCount ?? taskGraph.getTasks().length,
            });
          } else if ((call.name === 'fs_read' || call.name === 'workspace_read_file') && execOk) {
            const parsed = safeParseJson(execContent) || {};
            const filePath = String(execMeta?.path || parsed.path || validatedArgs.path || '');
            if (filePath && SOURCE_MODULE_EXT_RE.test(filePath) && !SHALLOW_ROOT_ONLY_RE.test(filePath)) {
              distinctCodeFilesRead.add(filePath);
            }
            emitActivity({
              type: 'file_read',
              taskId,
              toolCallId: call.id,
              title: 'Read',
              summary: filePath,
              status: 'completed',
              filePath,
              lineNumber: Number(parsed.startLine || validatedArgs.startLine || 1),
              endLine: typeof parsed.endLine === 'number' ? parsed.endLine : undefined,
              totalLines: typeof parsed.totalLines === 'number' ? parsed.totalLines : undefined,
              sha256: typeof parsed.sha256 === 'string' ? parsed.sha256 : undefined,
              workspaceId: workspace?.id,
            });
          } else if (
            (call.name === 'project_search_content' || call.name === 'project_find_symbol') &&
            execOk
          ) {
            const matches = (Array.isArray(execMeta?.matches) ? execMeta.matches : []) as AgentActivityProjectMatch[];
            const matchCount = Number(execMeta?.matchCount ?? matches.length);
            const fileCount = Number(
              execMeta?.fileCount ?? new Set(matches.map((m) => m.filePath || (m as any).path)).size
            );
            emitActivity({
              type: 'project_search',
              taskId,
              toolCallId: call.id,
              title: call.name === 'project_find_symbol' ? 'Symbol Lookup' : 'Project Search',
              summary: `${validatedArgs.query} (${matchCount} match${matchCount === 1 ? '' : 'es'})`,
              status: 'completed',
              query: String(validatedArgs.query || ''),
              rootPath: String(execMeta?.rootPath || workspace?.rootPath || ''),
              matchCount,
              fileCount,
              matches,
              truncated: Boolean(execMeta?.truncated),
              engine: execMeta?.engine === 'rg' ? 'rg' : 'node',
            });
          } else if (
            (call.name === 'workspace_write_file' ||
              call.name === 'fs_write_file' ||
              call.name === 'workspace_apply_patch' ||
              call.name === 'workspace_edit_file') &&
            execOk
          ) {
            hasMutatedFiles = true;
            const parsed = safeParseJson(execContent) || {};
            const filePath = String(execMeta?.path || parsed.path || validatedArgs.path || '');
            const action = execMeta?.action || parsed.action || 'modified';
            const diff = String(execMeta?.diff || '');
            const additions = Number(execMeta?.additions ?? parsed.additions ?? 0);
            const deletions = Number(execMeta?.deletions ?? parsed.deletions ?? 0);
            const snapshotId = execMeta?.snapshotId || parsed.snapshotId;
            const editedLineNum = Number(execMeta?.lineNumber ?? parsed.lineNumber);

            if (action === 'created') {
              emitActivity({
                type: 'file_created',
                taskId,
                toolCallId: call.id,
                title: 'Created',
                summary: `${filePath} (+${additions})`,
                status: 'completed',
                filePath,
                additions,
                snapshotId,
                diff,
              });
            } else {
              emitActivity({
                type: 'file_edited',
                taskId,
                toolCallId: call.id,
                title: 'Edit',
                summary: `${filePath} (+${additions}/-${deletions})`,
                status: 'completed',
                filePath,
                ...(Number.isFinite(editedLineNum) && editedLineNum > 0 ? { lineNumber: editedLineNum } : {}),
                additions,
                deletions,
                diff,
                snapshotId,
              });
            }
          } else if ((call.name === 'fs_delete' || call.name === 'fs_mkdir') && execOk) {
            hasMutatedFiles = true;
            emitActivity({
              type: 'tool_call_completed',
              taskId,
              title: call.name,
              summary: execContent.slice(0, 140),
              status: 'completed',
              toolCallId: call.id,
              toolName: call.name,
              toolSource: registered.definition.source || 'builtin',
              riskTier: policyDecision.effectiveRiskTier,
              ...(serverName ? { serverName } : {}),
              argsSummary: argsSummary.slice(0, 240),
              durationMs,
              outputPreview: execContent.slice(0, 320),
            });
          } else if ((call.name === 'exec_command' || call.name === 'exec_elevated_command') && execMeta?.terminal) {
            const t: AgentTerminalLog = execMeta.terminal;
            emitActivity({
              type: 'terminal_output',
              taskId,
              toolCallId: call.id,
              title: call.name === 'exec_elevated_command' ? 'Elevated Terminal' : 'Terminal',
              summary: t.command,
              status: t.status === 'completed' ? 'completed' : t.status === 'disabled' ? 'warning' : 'failed',
              terminalId: t.id,
              command: t.command,
              cwd: t.cwd,
              exitCode: t.exitCode,
              durationMs: t.durationMs,
              stdout: t.stdout,
              stderr: t.stderr,
              truncated: t.truncated,
              elevated: Boolean(execMeta.elevated || t.elevated),
            });
          } else if ((call.name === 'web_search_and_read' || call.name === 'web_deep_research') && execMeta) {
            emitActivity({
              type: 'search_result',
              taskId,
              toolCallId: call.id,
              title: 'Web Research',
              summary: `${execMeta.pagesRead || 0} source(s) read`,
              status: execOk ? 'completed' : 'warning',
              query: String(execMeta.query || validatedArgs.query || ''),
              ...(Array.isArray(execMeta.refinedQueries) ? { refinedQueries: execMeta.refinedQueries } : {}),
              sources: Array.isArray(execMeta.sources) ? execMeta.sources : [],
              pagesRead: Number(execMeta.pagesRead || 0),
            });
          } else {
            emitActivity({
              type: 'tool_call_completed',
              taskId,
              title: registered.definition.source === 'mcp' ? `MCP: ${call.name}` : call.name,
              summary: execContent.slice(0, 140),
              status: execOk ? 'completed' : 'failed',
              toolCallId: call.id,
              toolName: call.name,
              toolSource: registered.definition.source || 'builtin',
              riskTier: policyDecision.effectiveRiskTier,
              ...(serverName ? { serverName } : {}),
              argsSummary: argsSummary.slice(0, 240),
              durationMs,
              outputPreview: execContent.slice(0, 320),
              ...(execOk ? {} : { error: execContent.slice(0, 320) }),
            });
          }

          emit({
            type: 'tool_finished',
            stepIndex: stepIdx,
            toolCallId: call.id,
            toolName: call.name,
            status: execOk ? 'ok' : 'error',
            durationMs,
            preview: execContent.slice(0, 220),
          });

          const conciseTarget =
            validatedArgs?.path ||
            validatedArgs?.dirPath ||
            validatedArgs?.rootPath ||
            validatedArgs?.query ||
            validatedArgs?.command ||
            '';
          upsertProgressLedger({
            id: `tool_${call.id}`,
            stage: 'executing',
            tool: call.name,
            summary: `${call.name}${conciseTarget ? ` (${String(conciseTarget).slice(0, 60)})` : ''}`,
            details: execOk ? undefined : execContent.slice(0, 140),
            status: execOk ? 'done' : 'warning',
            durationMs,
            timestamp: Date.now(),
          });

          agentStore.recordStep({
            runId,
            taskId,
            stepIndex: stepIdx,
            turnIndex,
            kind: 'tool_call',
            toolName: call.name,
            argsJson: argsSummary,
            resultJson: execContent.slice(0, 16000),
            status: execOk ? 'ok' : 'error',
            durationMs,
            ...(execOk ? {} : { errorMessage: execContent.slice(0, 500) }),
          });

          pushToolFeedback(call, execContent, !execOk);

          if (!execOk) {
            const cls = classifyToolFailure(execContent, 'runtime');
            recordFailureOutcome(call.name, execContent, cls.severity);
          } else {
            consecutiveErrorSig = '';
            consecutiveErrorCount = 0;
          }
        };

        let callIdx = 0;
        while (callIdx < assembledCalls.length) {
          await handlePauseBarrier();
          if (signal?.aborted) throw new Error('AGENT_RUN_CANCELLED');
          if (stepIndex >= effectiveMaxSteps) break;

          // Collect a contiguous batch of parallel-safe read/search calls (at least 2 to parallelize)
          const batchCandidates: Array<{
            call: ToolCall;
            registered: NonNullable<ReturnType<typeof toolRegistry.getTool>>;
            validatedArgs: Record<string, any>;
            argsSummary: string;
            policyDecision: ReturnType<typeof policyEngine.evaluateToolCall>;
            serverName?: string;
            stepIdx: number;
            taskId: string | undefined;
            startedAt: number;
          }> = [];

          let probeIdx = callIdx;
          while (probeIdx < assembledCalls.length && batchCandidates.length < 4 && stepIndex + batchCandidates.length < effectiveMaxSteps) {
            const probeCall = assembledCalls[probeIdx];
            const probeReg = toolRegistry.getTool(probeCall.name);
            if (!probeReg || probeCall.parseError || (parseErrorsCount > 0 && !probeCall.arguments)) break;
            const probeVal = probeReg.validateAndSummarize(probeCall.arguments || {});
            if (!probeVal.ok || !probeVal.parsed) break;
            const probePol = policyEngine.evaluateToolCall({
              toolName: probeCall.name,
              args: probeVal.parsed,
              riskTier: probeReg.riskTier,
              approvalMode,
              workspace,
              selectedWorkspaces,
              approvedPaths: Array.from(approvedPaths),
              rememberedRunAutoApprove: runWorkspaceAutoApproved,
              browserReadViewApproved: isBrowserViewApprovedNow(),
              browserAutonomousMode: isBrowserAutonomousNow(),
              executionAvailable: execCaps.executionAvailable,
            });
            const isParallelSafe =
              probePol.allowed &&
              !probePol.requiresApproval &&
              (probePol.effectiveRiskTier === 'read_only' || PARALLEL_SAFE_TOOLS.has(probeCall.name));
            if (!isParallelSafe) break;

            const mcpMatch =
              probeReg.definition.source === 'mcp' ? /^mcp__([^_]+(?:_[^_]+)*)__/.exec(probeCall.name) : null;
            batchCandidates.push({
              call: probeCall,
              registered: probeReg,
              validatedArgs: probeVal.parsed,
              argsSummary: probeVal.summary || '{}',
              policyDecision: probePol,
              serverName: mcpMatch ? mcpMatch[1] : undefined,
              stepIdx: stepIndex + batchCandidates.length + 1,
              taskId: taskGraph.getCurrentActiveTaskId(),
              startedAt: Date.now(),
            });
            probeIdx += 1;
          }

          if (batchCandidates.length >= 2) {
            stepIndex += batchCandidates.length;
            agentStore.updateRun(runId, { stepCount: stepIndex, status: 'waiting_tool' });
            emit({ type: 'run_status', status: 'waiting_tool' });

            for (const item of batchCandidates) {
              emit({
                type: 'tool_started',
                stepIndex: item.stepIdx,
                toolCallId: item.call.id,
                toolName: item.call.name,
                argsSummary: item.argsSummary,
                riskTier: item.policyDecision.effectiveRiskTier,
              });
              emitActivity({
                type: 'tool_call_started',
                taskId: item.taskId,
                title:
                  item.call.name === 'fs_read' || item.call.name === 'workspace_read_file'
                    ? 'Reading file'
                    : item.call.name === 'fs_list' || item.call.name === 'workspace_list_files' || item.call.name === 'project_overview'
                    ? 'Listing directory'
                    : item.call.name === 'project_search_content' || item.call.name === 'project_find_symbol'
                    ? 'Searching project'
                    : item.call.name === 'web_search_and_read'
                    ? 'Searching web documentation'
                    : `Running ${item.call.name}`,
                summary:
                  item.validatedArgs.path ||
                  item.validatedArgs.dirPath ||
                  item.validatedArgs.rootPath ||
                  item.validatedArgs.query ||
                  item.argsSummary.slice(0, 100),
                status: 'in_progress',
                toolCallId: item.call.id,
                toolName: item.call.name,
                toolSource: item.registered.definition.source || 'builtin',
                riskTier: item.policyDecision.effectiveRiskTier,
                ...(item.serverName ? { serverName: item.serverName } : {}),
                argsSummary: item.argsSummary.slice(0, 240),
              });
            }

            const batchToolSig = createCombinedTurnSignal();
            let batchResults: Array<{ execOk: boolean; execContent: string; execMeta?: Record<string, any> }>;
            try {
              batchResults = await Promise.all(
                batchCandidates.map(async (item) => {
                  try {
                    const out = await item.registered.execute(item.validatedArgs, {
                      runId,
                      workspace,
                      selectedWorkspaces,
                      approvedPaths: Array.from(approvedPaths),
                      taskGraph,
                      model,
                      apiKey: input.apiKey,
                      endpoint: input.endpoint,
                      signal: batchToolSig.signal,
                      onSearchEvent: (phase, payload) => {
                        if (phase === 'started') {
                          emitActivity({
                            type: 'search_started',
                            taskId: item.taskId,
                            title: 'Searching Web',
                            summary: payload.query,
                            status: 'in_progress',
                            query: payload.query,
                            ...(payload.refinedQueries ? { refinedQueries: payload.refinedQueries } : {}),
                          });
                        }
                      },
                      onTasksUpdated: () => {
                        emit({
                          type: 'tasks_updated',
                          planVersion: taskGraph.getPlanVersion(),
                          tasks: taskGraph.getTasks(),
                        });
                      },
                      onLiveWorkspace: (patch) => {
                        const nextLive = agentStore.setLiveWorkspace(runId, patch);
                        emit({ type: 'live_workspace', state: nextLive });
                      },
                    });
                    return {
                      execOk: out.ok,
                      execContent: secretVault.redactSecrets(out.content),
                      execMeta: out.metadata,
                    };
                  } catch (toolErr: any) {
                    return {
                      execOk: false,
                      execContent: secretVault.redactSecrets(toolErr?.message || `Tool "${item.call.name}" failed`),
                      execMeta: undefined,
                    };
                  }
                })
              );
            } finally {
              batchToolSig.cleanup();
            }
            if (signal?.aborted) throw new Error('AGENT_RUN_CANCELLED');

            agentStore.updateRun(runId, { status: 'running' });
            emit({ type: 'run_status', status: 'running' });

            for (let b = 0; b < batchCandidates.length; b++) {
              const item = batchCandidates[b];
              const res = batchResults[b];
              recordAndFinalizeExecutedCall({
                ...item,
                execOk: res.execOk,
                execContent: res.execContent,
                execMeta: res.execMeta,
              });
            }

            callIdx += batchCandidates.length;
            continue;
          }

          // Sequential single-call path (validation errors, policy gates, approvals, mutations, terminal, deep research)
          const call = assembledCalls[callIdx];
          callIdx += 1;
          stepIndex += 1;
          agentStore.updateRun(runId, { stepCount: stepIndex });

          const registered = toolRegistry.getTool(call.name);
          const startedAt = Date.now();
          const currentTaskId = taskGraph.getCurrentActiveTaskId();

          if (!registered || call.parseError || (parseErrorsCount > 0 && !call.arguments)) {
            const failureKind = !registered ? 'unregistered' : 'parse';
            const cls = classifyToolFailure(call.parseError || '', failureKind);
            const rawErr = !registered
              ? `Tool "${call.name}" is not registered.`
              : `Invalid tool arguments: ${call.parseError || 'JSON parse error'}`;
            const errContent = cls.hint ? `${rawErr} ${cls.hint}` : rawErr;

            emitActivity({
              type: 'step_failed',
              taskId: currentTaskId,
              title: `Tool Failed: ${call.name}`,
              status: 'failed',
              stepIndex,
              error: errContent,
            });
            emit({
              type: 'tool_finished',
              stepIndex,
              toolCallId: call.id,
              toolName: call.name,
              status: 'error',
              durationMs: Date.now() - startedAt,
              preview: errContent,
            });
            agentStore.recordStep({
              runId,
              taskId: currentTaskId,
              stepIndex,
              turnIndex,
              kind: 'tool_call',
              toolName: call.name,
              argsJson: JSON.stringify(call.arguments || {}),
              resultJson: JSON.stringify({ error: errContent }),
              status: 'error',
              durationMs: Date.now() - startedAt,
              errorMessage: errContent,
            });
            pushToolFeedback(call, errContent, true);
            recordFailureOutcome(call.name, rawErr, cls.severity);
            continue;
          }

          const validation = registered.validateAndSummarize(call.arguments || {});
          if (!validation.ok || !validation.parsed) {
            const rawMsg = validation.error || 'Tool argument validation failed';
            const cls = classifyToolFailure(rawMsg, 'validation');
            const errMsg = cls.hint ? `${rawMsg}. ${cls.hint}` : rawMsg;

            emitActivity({
              type: 'step_failed',
              taskId: currentTaskId,
              title: `Invalid arguments: ${call.name}`,
              status: 'failed',
              stepIndex,
              error: errMsg,
            });
            emit({
              type: 'tool_finished',
              stepIndex,
              toolCallId: call.id,
              toolName: call.name,
              status: 'error',
              durationMs: Date.now() - startedAt,
              preview: errMsg,
            });
            agentStore.recordStep({
              runId,
              taskId: currentTaskId,
              stepIndex,
              turnIndex,
              kind: 'tool_call',
              toolName: call.name,
              argsJson: JSON.stringify(call.arguments || {}),
              status: 'error',
              durationMs: Date.now() - startedAt,
              errorMessage: errMsg,
            });
            pushToolFeedback(call, errMsg, true);
            recordFailureOutcome(call.name, rawMsg, cls.severity);
            continue;
          }

          const validatedArgs = validation.parsed;
          const argsSummary = validation.summary || '{}';
          const policyDecision = policyEngine.evaluateToolCall({
            toolName: call.name,
            args: validatedArgs,
            riskTier: registered.riskTier,
            approvalMode,
            workspace,
            selectedWorkspaces,
            approvedPaths: Array.from(approvedPaths),
            rememberedRunAutoApprove: runWorkspaceAutoApproved,
            browserReadViewApproved: isBrowserViewApprovedNow(),
            browserAutonomousMode: isBrowserAutonomousNow(),
            executionAvailable: execCaps.executionAvailable,
          });

          if (!policyDecision.allowed) {
            const cls = classifyToolFailure(policyDecision.reason, 'policy');
            const blockMsg = cls.hint ? `${policyDecision.reason} ${cls.hint}` : policyDecision.reason;
            upsertProgressLedger({
              id: `tool_${call.id}`,
              stage: 'blocked',
              tool: call.name,
              summary: isArabicGoal ? `تم حظر ${call.name}` : `Blocked: ${call.name}`,
              details: blockMsg.slice(0, 180),
              status: 'blocked',
              timestamp: Date.now(),
            });
            emitActivity({
              type: 'warning',
              taskId: currentTaskId,
              title: `Blocked: ${call.name}`,
              status: 'warning',
              detail: blockMsg,
            });
            emit({
              type: 'tool_finished',
              stepIndex,
              toolCallId: call.id,
              toolName: call.name,
              status: 'denied',
              durationMs: Date.now() - startedAt,
              preview: blockMsg,
            });
            agentStore.recordStep({
              runId,
              taskId: currentTaskId,
              stepIndex,
              turnIndex,
              kind: 'policy_denied',
              toolName: call.name,
              argsJson: argsSummary,
              status: 'denied',
              durationMs: Date.now() - startedAt,
              errorMessage: blockMsg,
            });
            pushToolFeedback(call, blockMsg, true);
            recordFailureOutcome(call.name, policyDecision.reason, cls.severity);
            continue;
          }

          if (policyDecision.requiresApproval) {
            const diffPreview = toolRegistry.previewDiffIfApplicable(call.name, validatedArgs, workspace);
            agentStore.updateRun(runId, { status: 'awaiting_approval' });
            emit({ type: 'run_status', status: 'awaiting_approval' });

            const approvalResult = await approvalManager.requestAndAwaitApproval({
              runId,
              taskId: currentTaskId,
              toolName: call.name,
              riskTier: policyDecision.effectiveRiskTier,
              args: validatedArgs,
              workspaceRoot: workspace?.rootPath || '',
              argsSummary,
              targetPaths: policyDecision.targetPaths,
              diffPreview,
              reason: policyDecision.reason,
              elevatedCommand: policyDecision.elevatedCommand,
              signal,
              onCreated: (req) => {
                emit({ type: 'approval_required', approval: req });
                emitActivity({
                  type: 'approval_required',
                  taskId: currentTaskId,
                  title:
                    policyDecision.effectiveRiskTier === 'elevated_exec'
                      ? 'Elevated OS Command Approval Required'
                      : policyDecision.effectiveRiskTier === 'external_write'
                      ? 'External Write Approval Required'
                      : `Approval Required: ${call.name}`,
                  status: 'waiting_approval',
                  approvalId: req.id,
                  toolName: call.name,
                  riskTier: policyDecision.effectiveRiskTier,
                  targetPaths: req.targetPaths,
                  reason: policyDecision.reason,
                  ...(policyDecision.elevatedCommand ? { command: policyDecision.elevatedCommand } : {}),
                  ...(diffPreview ? { diffPreview } : {}),
                });
              },
            });

            const resolvedDecision =
              approvalResult.request.decision === 'pending' ? 'denied' : approvalResult.request.decision;
            emit({
              type: 'approval_resolved',
              approvalId: approvalResult.request.id,
              decision: resolvedDecision,
            });
            emitActivity({
              type: 'approval_resolved',
              taskId: currentTaskId,
              title: `Approval ${resolvedDecision}: ${call.name}`,
              status: resolvedDecision === 'approved' ? 'completed' : 'warning',
              approvalId: approvalResult.request.id,
              decision: resolvedDecision,
            });

            if (signal?.aborted) throw new Error('AGENT_RUN_CANCELLED');

            agentStore.updateRun(runId, { status: 'running' });
            emit({ type: 'run_status', status: 'running' });

            if (!approvalResult.approved) {
              const cls = classifyToolFailure('User denied', 'denied');
              const denyMsg = `User denied "${call.name}"${approvalResult.note ? `: ${approvalResult.note}` : '.'} ${cls.hint || ''}`.trim();
              emit({
                type: 'tool_finished',
                stepIndex,
                toolCallId: call.id,
                toolName: call.name,
                status: 'denied',
                durationMs: Date.now() - startedAt,
                preview: denyMsg,
              });
              agentStore.recordStep({
                runId,
                taskId: currentTaskId,
                stepIndex,
                turnIndex,
                kind: 'tool_call',
                toolName: call.name,
                argsJson: argsSummary,
                status: 'denied',
                durationMs: Date.now() - startedAt,
                errorMessage: denyMsg,
              });
              pushToolFeedback(call, denyMsg, true);
              recordFailureOutcome(call.name, denyMsg, cls.severity);
              continue;
            }

            for (const p of policyDecision.targetPaths) {
              if (!p) continue;
              approvedPaths.add(p);
              if (approvalResult.rememberScope === 'path' || approvalResult.rememberScope === 'run_workspace') {
                const resolvedP = path.isAbsolute(p)
                  ? path.resolve(p)
                  : workspace?.rootPath
                  ? path.resolve(workspace.rootPath, p)
                  : path.resolve(os.homedir(), p);
                const parentDir = path.dirname(resolvedP);
                if (
                  parentDir &&
                  parentDir !== '/' &&
                  parentDir !== path.resolve(os.homedir()) &&
                  !/^\/(?:bin|boot|dev|etc|lib|lib64|proc|root|run|sbin|sys|usr)(?:\/|$)/.test(parentDir)
                ) {
                  approvedPaths.add(parentDir);
                }
              }
            }
            if (approvalResult.rememberScope === 'run_workspace') {
              runWorkspaceAutoApproved = true;
            }
            if (call.name === 'playwright_browser') {
              const browserAction = String(validatedArgs?.action || '').trim().toLowerCase();
              if (PLAYWRIGHT_READ_VIEW_ACTIONS.has(browserAction)) {
                browserReadViewApproved = true;
                input.onBrowserApprovalGranted?.();
                persistCheckpoint();
              }
            }
          }

          agentStore.updateRun(runId, { status: 'waiting_tool' });
          emit({ type: 'run_status', status: 'waiting_tool' });
          emit({
            type: 'tool_started',
            stepIndex,
            toolCallId: call.id,
            toolName: call.name,
            argsSummary,
            riskTier: policyDecision.effectiveRiskTier,
          });

          const mcpServerMatch = registered.definition.source === 'mcp'
            ? /^mcp__([^_]+(?:_[^_]+)*)__/.exec(call.name)
            : null;
          const serverName = mcpServerMatch ? mcpServerMatch[1] : undefined;

          if (call.name !== 'task_plan_update') {
            emitActivity({
              type: 'tool_call_started',
              taskId: currentTaskId,
              title:
                call.name === 'fs_read' || call.name === 'workspace_read_file'
                  ? 'Reading file'
                  : call.name === 'fs_list' || call.name === 'workspace_list_files' || call.name === 'project_overview'
                  ? 'Listing directory'
                  : call.name === 'project_search_content' || call.name === 'project_find_symbol'
                  ? 'Searching project'
                  : call.name === 'exec_command' || call.name === 'exec_elevated_command'
                  ? 'Running terminal command'
                  : call.name === 'web_search_and_read' || call.name === 'web_deep_research'
                  ? 'Searching web documentation'
                  : `Running ${call.name}`,
              summary: validatedArgs.path || validatedArgs.dirPath || validatedArgs.rootPath || validatedArgs.command || validatedArgs.query || argsSummary.slice(0, 100),
              status: 'in_progress',
              toolCallId: call.id,
              toolName: call.name,
              toolSource: registered.definition.source || 'builtin',
              riskTier: policyDecision.effectiveRiskTier,
              ...(serverName ? { serverName } : {}),
              argsSummary: argsSummary.slice(0, 240),
            });
          }

          const idempotencyKey =
            call.id ||
            `t${turnIndex}:${call.name}:${createHash('sha256').update(JSON.stringify(validatedArgs)).digest('hex').slice(0, 12)}`;

          let execOk = false;
          let execContent = '';
          let execMeta: Record<string, any> | undefined;
          let ledgerHit = false;

          if (IDEMPOTENT_MUTATION_TOOLS.has(call.name)) {
            const prevLedger = agentStore.getToolLedgerEntry(runId, idempotencyKey);
            if (prevLedger) {
              execOk = prevLedger.ok;
              execContent = prevLedger.content;
              execMeta = prevLedger.metadata;
              ledgerHit = true;
            }
          }

          if (!ledgerHit) {
            const singleToolSig = createCombinedTurnSignal();
            try {
              const out = await registered.execute(validatedArgs, {
                runId,
                workspace,
                selectedWorkspaces,
                approvedPaths: Array.from(approvedPaths),
                taskGraph,
                model,
                apiKey: input.apiKey,
                endpoint: input.endpoint,
                signal: singleToolSig.signal,
                onTerminalEvent: (phase, payload) => {
                  if (phase === 'started' && payload.terminal) {
                    agentStore.upsertTerminalLog(runId, payload.terminal);
                    emit({ type: 'terminal_started', terminal: payload.terminal });
                    emitActivity({
                      type: 'terminal_started',
                      taskId: currentTaskId,
                      title: payload.terminal.elevated ? 'Terminal (Elevated)' : 'Terminal',
                      summary: payload.terminal.command,
                      status: 'in_progress',
                      terminalId: payload.terminal.id,
                      command: payload.terminal.command,
                      cwd: payload.terminal.cwd,
                      elevated: Boolean(payload.terminal.elevated || call.name === 'exec_elevated_command'),
                    });
                  } else if (phase === 'chunk' && payload.id && payload.chunk) {
                    emit({
                      type: 'terminal_chunk',
                      id: payload.id,
                      stream: payload.stream || 'stdout',
                      chunk: payload.chunk,
                    });
                  } else if (phase === 'finished' && payload.terminal) {
                    agentStore.upsertTerminalLog(runId, payload.terminal);
                    emit({ type: 'terminal_finished', terminal: payload.terminal });
                  }
                },
                onSearchEvent: (phase, payload) => {
                  if (phase === 'started') {
                    emitActivity({
                      type: 'search_started',
                      taskId: currentTaskId,
                      title: 'Searching Web',
                      summary: payload.query,
                      status: 'in_progress',
                      query: payload.query,
                      ...(payload.refinedQueries ? { refinedQueries: payload.refinedQueries } : {}),
                    });
                  }
                },
                onDiffUpdated: (diffs) => {
                  agentStore.setRunDiffs(runId, diffs);
                  emit({ type: 'diff_updated', diffs });
                },
                onTasksUpdated: () => {
                  emit({
                    type: 'tasks_updated',
                    planVersion: taskGraph.getPlanVersion(),
                    tasks: taskGraph.getTasks(),
                  });
                },
                onLiveWorkspace: (patch) => {
                  const nextLive = agentStore.setLiveWorkspace(runId, patch);
                  emit({ type: 'live_workspace', state: nextLive });
                },
              });
              execOk = out.ok;
              execContent = secretVault.redactSecrets(out.content);
              execMeta = out.metadata;
            } catch (toolErr: any) {
              execOk = false;
              execContent = secretVault.redactSecrets(toolErr?.message || `Tool "${call.name}" failed`);
            } finally {
              singleToolSig.cleanup();
            }

            if (signal?.aborted) throw new Error('AGENT_RUN_CANCELLED');

            if (!execOk && (input.isPausedFn?.() || input.getPauseSignal?.().aborted)) {
              callIdx = Math.max(0, callIdx - 1);
              stepIndex = Math.max(0, stepIndex - 1);
              agentStore.updateRun(runId, { stepCount: stepIndex });
              await handlePauseBarrier();
              continue;
            }

            if (IDEMPOTENT_MUTATION_TOOLS.has(call.name)) {
              agentStore.recordToolLedgerEntry({
                runId,
                idempotencyKey,
                toolName: call.name,
                args: validatedArgs,
                ok: execOk,
                content: execContent,
                metadata: execMeta,
              });
            }
          }

          agentStore.updateRun(runId, { status: 'running' });
          emit({ type: 'run_status', status: 'running' });

          recordAndFinalizeExecutedCall({
            call,
            registered,
            validatedArgs,
            argsSummary,
            policyDecision,
            stepIdx: stepIndex,
            taskId: currentTaskId,
            startedAt,
            serverName,
            execOk,
            execContent,
            execMeta,
          });

          if (
            call.name === 'playwright_browser' &&
            execMeta?.browser?.challengeDetected
          ) {
            const challenge = execMeta.browser.challengeDetected;
            emitActivity({
              type: 'warning',
              taskId: currentTaskId,
              title: 'Manual Verification Required',
              status: 'warning',
              detail: challenge.message,
            });
            input.onBrowserChallengePause?.();
            persistCheckpoint();
            await handlePauseBarrier();
          }
        }

        persistCheckpoint();
      }

      // Max step budget reached -> save checkpoint & pause cleanly for resumable continuation
      const budgetMsg = `Stopped at maximum step budget (${effectiveMaxSteps} steps). Checkpoint saved; resume to continue.`;
      taskGraph.finalizeOpenTasks('need-help');
      emit({
        type: 'tasks_updated',
        planVersion: taskGraph.getPlanVersion(),
        tasks: taskGraph.getTasks(),
      });
      emitActivity({
        type: 'warning',
        title: 'Step Budget Reached',
        status: 'warning',
        detail: budgetMsg,
      });
      persistCheckpoint();
      agentStore.updateRun(runId, {
        status: 'paused',
        stepCount: stepIndex,
        summary: agentStore.getAssistantOutput(runId) || budgetMsg,
        errorMessage: budgetMsg,
      });
      emit({ type: 'run_status', status: 'paused', errorMessage: budgetMsg, summary: budgetMsg });
      return agentStore.getRunSnapshot(runId)!;
    } catch (err: any) {
      const isCancelled = signal?.aborted || err?.message === 'AGENT_RUN_CANCELLED';
      if (isCancelled) {
        taskGraph.finalizeOpenTasks('cancelled');
        emit({
          type: 'tasks_updated',
          planVersion: taskGraph.getPlanVersion(),
          tasks: taskGraph.getTasks(),
        });
        emitActivity({
          type: 'task_cancelled',
          title: 'Run Cancelled',
          status: 'cancelled',
          partialPreserved: Boolean(agentStore.getAssistantOutput(runId).trim()),
        });
        persistCheckpoint();
        agentStore.updateRun(runId, {
          status: 'cancelled',
          stepCount: stepIndex,
          errorMessage: 'Run cancelled by user.',
          completedAt: Date.now(),
        });
        emit({ type: 'run_status', status: 'cancelled', errorMessage: 'Run cancelled by user.' });
        return agentStore.getRunSnapshot(runId)!;
      }

      const cleanErr = secretVault.redactSecrets(err?.message || 'Agent run failed');
      const partialText = agentStore.getAssistantOutput(runId);
      taskGraph.finalizeOpenTasks('failed');
      emit({
        type: 'tasks_updated',
        planVersion: taskGraph.getPlanVersion(),
        tasks: taskGraph.getTasks(),
      });
      emitActivity({
        type: 'task_failed',
        title: 'Task Failed',
        status: 'failed',
        error: cleanErr,
        partialPreserved: Boolean(partialText.trim()),
      });
      persistCheckpoint();
      agentStore.updateRun(runId, {
        status: 'failed',
        stepCount: stepIndex,
        ...(partialText.trim() ? { summary: partialText } : {}),
        errorMessage: cleanErr,
        completedAt: Date.now(),
      });
      emit({ type: 'error', error: cleanErr });
      emit({ type: 'run_status', status: 'failed', errorMessage: cleanErr });
      return agentStore.getRunSnapshot(runId)!;
    } finally {
      // Final safety guarantee: never leave a run stuck in non-terminal state after executeRun exits
      const current = agentStore.getRunSnapshot(runId);
      if (
        current &&
        ['planning', 'running', 'waiting_model', 'waiting_tool', 'recovering', 'awaiting_approval'].includes(
          current.status
        )
      ) {
        const partial = agentStore.getAssistantOutput(runId) || current.assistantOutput || '';
        agentStore.updateRun(runId, {
          status: 'failed',
          stepCount: stepIndex,
          ...(partial.trim() ? { summary: partial } : {}),
          errorMessage: current.errorMessage || 'Agent execution exited unexpectedly before terminal state.',
          completedAt: Date.now(),
        });
        emit({
          type: 'run_status',
          status: 'failed',
          errorMessage: 'Agent execution exited unexpectedly before terminal state.',
        });
      }
      // Always sync merged workspace + external diffs at the end of run
      const combinedDiffs = [
        ...workspaceManager.getRunDiffs(runId),
        ...filesystemService.getExternalDiffs(runId),
      ];
      if (combinedDiffs.length > 0) {
        agentStore.setRunDiffs(runId, combinedDiffs);
      }
    }
  }
}

export function createRunId(): string {
  return `run_${randomUUID().slice(0, 12)}`;
}
