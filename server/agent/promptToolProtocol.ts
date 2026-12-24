import { randomUUID } from 'node:crypto';
import type { ToolCall, ToolDefinition } from '../../src/types';

export interface ParsedPromptToolCallsResult {
  calls: ToolCall[];
  strippedText: string;
}

function summarizeToolParameters(def: ToolDefinition): string {
  const props = def.parameters?.properties;
  if (!props || typeof props !== 'object') return '{}';
  const required = new Set(Array.isArray(def.parameters?.required) ? def.parameters.required : []);
  const entries = Object.entries(props);
  if (entries.length === 0) return '{}';

  const formatted = entries.map(([key, schema]) => {
    const typeStr = typeof schema?.type === 'string' ? schema.type : 'any';
    const opt = required.has(key) ? '' : '?';
    return `${key}${opt}: ${typeStr}`;
  });
  return `{ ${formatted.join(', ')} }`;
}

export function buildPromptToolEngineSection(tools: ToolDefinition[]): string {
  const toolLines = tools.map((def) => {
    const cleanDesc = String(def.description || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 140);
    return `- ${def.name}${summarizeToolParameters(def)} — ${cleanDesc}`;
  });

  return [
    `LORPH ENGINE PROMPT-DRIVEN TOOL HARNESS (ACTIVE):`,
    `LORPH's local runtime executes all tools natively on your behalf whenever you emit structured tool-call tags—even if your underlying chat API has no native JSON function-calling endpoint.`,
    `To invoke one or more tools, output exact XML tag(s) using valid JSON inside:`,
    `<lorph_tool_call>{"name":"TOOL_NAME","arguments":{...}}</lorph_tool_call>`,
    `Rules:`,
    `1. Inside <lorph_tool_call>...</lorph_tool_call>, ALWAYS include valid JSON with "name" and "arguments".`,
    `2. You may emit multiple <lorph_tool_call> blocks in the same turn to run independent read/search calls in parallel.`,
    `3. NEVER fabricate [LORPH_TOOL_RESULT] blocks or pretend a tool ran—emit the <lorph_tool_call> tag(s) and stop so LORPH returns the real outputs in the next turn.`,
    `4. When no further tools are needed, write your final answer directly without <lorph_tool_call> tags.`,
    ``,
    `REGISTERED TOOLS (${tools.length}):`,
    ...toolLines,
  ].join('\n');
}

function normalizeJsonCandidate(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .replace(/,\s*([}\]])/g, '$1')
    .trim();
}

function coerceParsedCallObjects(parsed: unknown): Array<{ name: string; arguments: Record<string, any> }> {
  if (!parsed) return [];
  const list = Array.isArray(parsed) ? parsed : [parsed];
  const out: Array<{ name: string; arguments: Record<string, any> }> = [];

  for (const item of list) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, any>;
    const fnObj = obj.function && typeof obj.function === 'object' ? obj.function : null;
    const rawName =
      typeof obj.name === 'string'
        ? obj.name
        : typeof obj.tool === 'string'
        ? obj.tool
        : typeof obj.toolName === 'string'
        ? obj.toolName
        : typeof fnObj?.name === 'string'
        ? fnObj.name
        : '';
    const name = rawName.trim();
    if (!name) continue;

    let rawArgs = obj.arguments ?? obj.args ?? obj.input ?? obj.parameters ?? fnObj?.arguments ?? {};
    if (typeof rawArgs === 'string') {
      try {
        rawArgs = JSON.parse(normalizeJsonCandidate(rawArgs));
      } catch {
        rawArgs = {};
      }
    }
    const args =
      rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs)
        ? (rawArgs as Record<string, any>)
        : {};
    out.push({ name, arguments: args });
  }
  return out;
}

const TOOL_BLOCK_RE =
  /<lorph_tool_call\b[^>]*>([\s\S]*?)<\/lorph_tool_call>|<tool_call\b[^>]*>([\s\S]*?)<\/tool_call>|```lorph_tool_call\s*([\s\S]*?)```/gi;

export function extractPromptToolCalls(rawText: string): ParsedPromptToolCallsResult {
  if (!rawText || typeof rawText !== 'string') {
    return { calls: [], strippedText: '' };
  }

  const calls: ToolCall[] = [];
  let hadValidTagMatch = false;

  const stripped = rawText.replace(TOOL_BLOCK_RE, (fullMatch, g1, g2, g3) => {
    const body = normalizeJsonCandidate(String(g1 ?? g2 ?? g3 ?? ''));
    if (!body) return fullMatch;

    let parsed: unknown = null;
    try {
      parsed = JSON.parse(body);
    } catch {
      const startBrace = body.indexOf('{');
      const endBrace = body.lastIndexOf('}');
      if (startBrace >= 0 && endBrace > startBrace) {
        try {
          parsed = JSON.parse(body.slice(startBrace, endBrace + 1));
        } catch {
          return fullMatch;
        }
      } else {
        return fullMatch;
      }
    }

    const coerced = coerceParsedCallObjects(parsed);
    if (coerced.length === 0) return fullMatch;

    hadValidTagMatch = true;
    for (const c of coerced) {
      calls.push({
        id: `ptc_${randomUUID().slice(0, 10)}`,
        name: c.name,
        arguments: c.arguments,
      });
    }
    return '';
  });

  if (!hadValidTagMatch) {
    return { calls: [], strippedText: rawText };
  }

  const cleanText = stripped.replace(/\n{3,}/g, '\n\n').trim();
  return { calls, strippedText: cleanText };
}

export function findPromptToolTagStart(text: string): number {
  const lower = text.toLowerCase();
  const candidates = [
    lower.indexOf('<lorph_tool_call'),
    lower.indexOf('<tool_call'),
    lower.indexOf('```lorph_tool_call'),
  ].filter((idx) => idx >= 0);
  if (candidates.length === 0) return -1;
  return Math.min(...candidates);
}
