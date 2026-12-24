import { describe, expect, it } from 'vitest';
import {
  PLAYWRIGHT_INTERACTIVE_ACTIONS,
  PLAYWRIGHT_READ_VIEW_ACTIONS,
  policyEngine,
} from '../../server/agent/policyEngine';
import { buildAgentSystemPrompt } from '../../server/agent/agentPolicyPrompt';
import {
  isFabricatedExecutionClaim,
  needsMandatoryToolExecution,
} from '../../server/agent/agentLoop';
import type { ExecutionEnvironmentStatus } from '../../src/types';

const mockExecCaps: ExecutionEnvironmentStatus = {
  isRoot: false,
  euid: 1000,
  bwrapAvailable: false,
  executionAvailable: true,
  sandboxMode: 'isolated_worker',
  backendName: 'isolated_worker',
  pkexecAvailable: false,
  reason: 'ready',
};

describe('Scoped Browser Approvals & Tool Inventory Awareness', () => {
  it('requires one-time approval for first browser view action, then auto-approves routine view actions in the same run', () => {
    const firstOpen = policyEngine.evaluateToolCall({
      toolName: 'playwright_browser',
      args: { action: 'open', url: 'https://github.com/AL-MARID/Lorph' },
      riskTier: 'external_network',
      approvalMode: 'smart',
      workspace: null,
      browserReadViewApproved: false,
      executionAvailable: true,
    });
    expect(firstOpen.allowed).toBe(true);
    expect(firstOpen.requiresApproval).toBe(true);

    for (const action of PLAYWRIGHT_READ_VIEW_ACTIONS) {
      const res = policyEngine.evaluateToolCall({
        toolName: 'playwright_browser',
        args: { action, url: 'https://github.com/AL-MARID/Lorph' },
        riskTier: 'external_network',
        approvalMode: 'strict',
        workspace: null,
        browserReadViewApproved: true,
        executionAvailable: true,
      });
      expect(res.allowed).toBe(true);
      expect(res.requiresApproval).toBe(false);
    }
  });

  it('keeps interactive/mutating browser actions explicitly gated even when browser view approval is active', () => {
    for (const action of PLAYWRIGHT_INTERACTIVE_ACTIONS) {
      const res = policyEngine.evaluateToolCall({
        toolName: 'playwright_browser',
        args: { action, ref: 'e1', text: 'hello', key: 'Enter' },
        riskTier: 'external_network',
        approvalMode: 'smart',
        workspace: null,
        browserReadViewApproved: true,
        executionAvailable: true,
      });
      expect(res.allowed).toBe(true);
      expect(res.requiresApproval).toBe(true);
      expect(res.reason).toContain('requires explicit approval');
    }
  });

  it('re-enables approval gating once browser view approval is revoked and never grants blanket permission to other tools', () => {
    const revokedView = policyEngine.evaluateToolCall({
      toolName: 'playwright_browser',
      args: { action: 'screenshot' },
      riskTier: 'external_network',
      approvalMode: 'smart',
      workspace: null,
      browserReadViewApproved: false,
      executionAvailable: true,
    });
    expect(revokedView.requiresApproval).toBe(true);

    const otherExternalTool = policyEngine.evaluateToolCall({
      toolName: 'mcp__demo__mutate',
      args: { payload: 'x' },
      riskTier: 'external_network',
      approvalMode: 'smart',
      workspace: null,
      browserReadViewApproved: true,
      executionAvailable: true,
    });
    expect(otherExternalTool.requiresApproval).toBe(true);
  });

  it('injects live registered tools, MCP server error reasons, and disabled skill statuses into the system prompt', () => {
    const prompt = buildAgentSystemPrompt({
      workspace: null,
      executionStatus: mockExecCaps,
      approvalMode: 'smart',
      skills: [
        {
          id: 'sk_1',
          name: 'playwright-cli',
          description: 'Browser automation',
          scope: 'workspace',
          sourcePath: '.lorph/skills/playwright-cli',
          hasScripts: false,
          isEnabled: false,
          allowScripts: false,
        },
      ],
      mcpToolCount: 0,
      mcpServers: [
        {
          id: 'mcp_1',
          name: 'docs-server',
          transport: 'http',
          url: 'https://example.com/mcp',
          permissionTier: 'read_only',
          isEnabled: true,
          lastStatus: 'error',
          lastError: 'Connection refused (ECONNREFUSED)',
          tools: [],
        },
      ],
      registeredToolNames: ['playwright_browser', 'web_search_and_read', 'fs_read'],
      maxSteps: 20,
    });

    expect(prompt).toContain('LIVE REGISTERED TOOL INVENTORY (3): playwright_browser, web_search_and_read, fs_read');
    expect(prompt).toContain('status: error, tools: 0 — reason: Connection refused (ECONNREFUSED)');
    expect(prompt).toContain('status: DISABLED');
    expect(prompt).toContain('open, visit, show, view, or browse ANY URL');
  });

  it('detects Arabic and English URL-opening goals and flags false missing-browser-tool claims', () => {
    expect(needsMandatoryToolExecution('افتح صفحة https://github.com/AL-MARID/Lorph واعرضها')).toBe(true);
    expect(needsMandatoryToolExecution('Open https://github.com/AL-MARID/Lorph and show it')).toBe(true);
    expect(isFabricatedExecutionClaim('مافي أداة لفتح وعرض الصفحات حالياً')).toBe(true);
    expect(isFabricatedExecutionClaim('I do not have a browser tool to open that URL.')).toBe(true);
  });
});
