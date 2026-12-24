import type { ToolCall, ToolCallDelta } from '../../src/types';

interface PendingCallBuffer {
  index: number;
  id: string;
  name: string;
  rawArgs: string;
  parsedArgs?: Record<string, any>;
}

export interface AssembledToolCallsResult {
  calls: ToolCall[];
  parseErrors: Array<{
    index: number;
    id: string;
    name: string;
    rawArguments: string;
    error: string;
  }>;
}

/**
 * Deterministic accumulator that merges incremental tool_call deltas (keyed by stream index)
 * and complete tool call payloads into validated ToolCall records without crashing on partial/malformed JSON.
 */
export class ToolCallAssembler {
  private byIndex = new Map<number, PendingCallBuffer>();
  private anonSeq = 1;

  public pushDelta(delta: ToolCallDelta): void {
    const idx = Number.isInteger(delta.index) && delta.index >= 0 ? delta.index : 0;
    let buf = this.byIndex.get(idx);
    if (!buf) {
      buf = {
        index: idx,
        id: delta.id || `call_${idx}_${this.anonSeq++}`,
        name: delta.name || '',
        rawArgs: '',
      };
      this.byIndex.set(idx, buf);
    }

    if (delta.id && delta.id.trim()) {
      buf.id = delta.id.trim();
    }
    if (delta.name && delta.name.trim()) {
      buf.name = delta.name.trim();
    }
    if (typeof delta.argumentsDelta === 'string' && delta.argumentsDelta.length > 0) {
      buf.rawArgs += delta.argumentsDelta;
    }
    if (delta.parsedArguments && typeof delta.parsedArguments === 'object' && !Array.isArray(delta.parsedArguments)) {
      buf.parsedArgs = delta.parsedArguments;
      if (!buf.rawArgs) {
        buf.rawArgs = JSON.stringify(delta.parsedArguments);
      }
    }
  }

  public pushComplete(call: ToolCall, preferredIndex?: number): void {
    const idx =
      typeof preferredIndex === 'number' && preferredIndex >= 0
        ? preferredIndex
        : this.byIndex.size;
    const rawArgs = call.rawArguments ?? JSON.stringify(call.arguments ?? {});
    this.byIndex.set(idx, {
      index: idx,
      id: call.id || `call_${idx}_${this.anonSeq++}`,
      name: call.name,
      rawArgs,
      parsedArgs: call.arguments,
    });
  }

  public hasPending(): boolean {
    return this.byIndex.size > 0;
  }

  public finalize(): AssembledToolCallsResult {
    const ordered = Array.from(this.byIndex.values()).sort((a, b) => a.index - b.index);
    const calls: ToolCall[] = [];
    const parseErrors: AssembledToolCallsResult['parseErrors'] = [];

    for (const item of ordered) {
      const cleanName = item.name.trim();
      if (!cleanName) continue;

      if (item.parsedArgs) {
        calls.push({
          id: item.id,
          name: cleanName,
          arguments: item.parsedArgs,
          rawArguments: item.rawArgs,
        });
        continue;
      }

      const rawTrimmed = item.rawArgs.trim();
      if (!rawTrimmed) {
        calls.push({
          id: item.id,
          name: cleanName,
          arguments: {},
          rawArguments: '{}',
        });
        continue;
      }

      try {
        const parsed = JSON.parse(rawTrimmed);
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
          calls.push({
            id: item.id,
            name: cleanName,
            arguments: parsed,
            rawArguments: rawTrimmed,
          });
        } else {
          const errorMsg = 'Tool call arguments JSON must decode to an object';
          parseErrors.push({
            index: item.index,
            id: item.id,
            name: cleanName,
            rawArguments: rawTrimmed,
            error: errorMsg,
          });
          calls.push({
            id: item.id,
            name: cleanName,
            arguments: {},
            rawArguments: rawTrimmed,
            parseError: errorMsg,
          });
        }
      } catch (err: any) {
        const errorMsg = `Malformed JSON arguments for "${cleanName}": ${err?.message || 'parse error'}`;
        parseErrors.push({
          index: item.index,
          id: item.id,
          name: cleanName,
          rawArguments: rawTrimmed,
          error: errorMsg,
        });
        calls.push({
          id: item.id,
          name: cleanName,
          arguments: {},
          rawArguments: rawTrimmed,
          parseError: errorMsg,
        });
      }
    }

    return { calls, parseErrors };
  }
}
