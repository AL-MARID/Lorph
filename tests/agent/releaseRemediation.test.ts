import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  PLAYWRIGHT_INTERACTIVE_ACTIONS,
  PLAYWRIGHT_READ_VIEW_ACTIONS,
  isHighImpactBrowserAction,
  policyEngine,
} from '../../server/agent/policyEngine';
import {
  detectSecurityChallenge,
  parsePlaywrightTabList,
} from '../../server/agent/playwrightBridge';
import {
  evaluateReadQuality,
  isStrictImageRelevant,
} from '../../server/deepResearch';

describe('Release Remediation Verification', () => {
  describe('Browser Autonomous Mode & High-Impact Action Gating', () => {
    it('keeps browserAutonomousMode OFF by default and requires approval for interactive browser actions', () => {
      for (const action of PLAYWRIGHT_INTERACTIVE_ACTIONS) {
        const res = policyEngine.evaluateToolCall({
          toolName: 'playwright_browser',
          args: { action, ref: 'e1', text: 'hello', url: 'https://example.com' },
          riskTier: 'external_network',
          approvalMode: 'smart',
          workspace: null,
          browserReadViewApproved: true,
          browserAutonomousMode: false,
          executionAvailable: true,
        });
        expect(res.allowed).toBe(true);
        expect(res.requiresApproval).toBe(true);
      }
    });

    it('auto-approves routine view and interactive browser actions only when browserAutonomousMode is ON', () => {
      for (const action of [...PLAYWRIGHT_READ_VIEW_ACTIONS, ...PLAYWRIGHT_INTERACTIVE_ACTIONS]) {
        const res = policyEngine.evaluateToolCall({
          toolName: 'playwright_browser',
          args: { action, ref: 'e2', text: 'search term', value: 'opt1', url: 'https://example.com' },
          riskTier: 'external_network',
          approvalMode: 'strict',
          workspace: null,
          browserReadViewApproved: false,
          browserAutonomousMode: true,
          executionAvailable: true,
        });
        expect(res.allowed).toBe(true);
        expect(res.requiresApproval).toBe(false);
      }
    });

    it('NEVER expands browserAutonomousMode to non-browser tools (MCP, shell, files)', () => {
      const mcp = policyEngine.evaluateToolCall({
        toolName: 'mcp__ext__delete_item',
        args: { id: '42' },
        riskTier: 'external_network',
        approvalMode: 'smart',
        workspace: null,
        browserAutonomousMode: true,
        executionAvailable: true,
      });
      expect(mcp.requiresApproval).toBe(true);

      const shell = policyEngine.evaluateToolCall({
        toolName: 'exec_command',
        args: { command: 'rm -rf ./tmp-build' },
        riskTier: 'command_exec',
        approvalMode: 'smart',
        workspace: null,
        browserAutonomousMode: true,
        executionAvailable: true,
      });
      expect(shell.requiresApproval).toBe(true);
    });

    it('ALWAYS requires explicit confirmation for irreversible high-impact browser actions even when Browser Auto is ON', () => {
      expect(isHighImpactBrowserAction({ action: 'click', label: 'Confirm Order & Pay Now' })).toBeTruthy();
      expect(isHighImpactBrowserAction({ action: 'click', label: 'Delete Account Permanently' })).toBeTruthy();
      expect(isHighImpactBrowserAction({ action: 'click', label: 'Change Password' })).toBeTruthy();
      expect(isHighImpactBrowserAction({ action: 'click', label: 'Publish Public Release' })).toBeTruthy();
      expect(isHighImpactBrowserAction({ action: 'fill', refLabel: 'Search box', text: 'playwright docs' })).toBeNull();

      const res = policyEngine.evaluateToolCall({
        toolName: 'playwright_browser',
        args: { action: 'click', ref: 'e9', label: 'Place Order / Purchase' },
        riskTier: 'external_network',
        approvalMode: 'smart',
        workspace: null,
        browserAutonomousMode: true,
        executionAvailable: true,
      });
      expect(res.allowed).toBe(true);
      expect(res.requiresApproval).toBe(true);
    });
  });

  describe('Multi-tab Parsing & Security Challenge Detection', () => {
    it('parses playwright-cli tab-list output accurately', () => {
      const sample = [
        '- 0: [GitHub - AL-MARID/Lorph](https://github.com/AL-MARID/Lorph)',
        '- 1: (current) [Playwright Docs](https://playwright.dev/docs/intro)',
        '- 2: [](about:blank)',
      ].join('\n');
      const parsed = parsePlaywrightTabList(sample);
      expect(parsed.activeTabIndex).toBe(1);
      expect(parsed.tabs).toHaveLength(3);
      expect(parsed.tabs[0]).toMatchObject({ index: 0, title: 'GitHub - AL-MARID/Lorph', active: false });
      expect(parsed.tabs[1]).toMatchObject({ index: 1, title: 'Playwright Docs', active: true });
      expect(parsed.tabs[2]).toMatchObject({ index: 2, title: 'Tab 3', url: 'about:blank', active: false });
    });

    it('detects Cloudflare, CAPTCHA, and access block challenges for legitimate manual takeover', () => {
      const cf = detectSecurityChallenge({
        url: 'https://example.com/cdn-cgi/challenge-platform/h/b',
        title: 'Just a moment...',
        snapshotText: 'Verify you are human by completing the action below.',
      });
      expect(cf?.kind).toBe('bot_verification');

      const cap = detectSecurityChallenge({
        url: 'https://example.com/login',
        title: 'Sign in',
        snapshotText: 'Please solve the CAPTCHA (I am not a robot) to continue.',
      });
      expect(cap?.kind).toBe('captcha');

      const blocked = detectSecurityChallenge({
        url: 'https://example.com/private',
        title: '403 Forbidden',
        snapshotText: 'Access denied',
      });
      expect(blocked?.kind).toBe('access_blocked');

      const normal = detectSecurityChallenge({
        url: 'https://example.com/article',
        title: 'Technical Documentation',
        snapshotText: 'This guide explains how to configure local workspaces and MCP servers safely.',
      });
      expect(normal).toBeNull();
    });
  });

  describe('Deep Research Read Quality & Strict Image Relevance', () => {
    it('rejects unresolved Google News RSS wrappers, short shells, and bot walls as not read', () => {
      expect(
        evaluateReadQuality('Some headline snippet...', 'https://news.google.com/rss/articles/CBMiTEST123').ok
      ).toBe(false);
      expect(evaluateReadQuality('Too short text', 'https://example.com/a').ok).toBe(false);
      expect(
        evaluateReadQuality(
          'Just a moment... Checking your browser before accessing example.com. Enable JavaScript and cookies to continue. ' +
            'Ray ID 1234567890 Cloudflare security verification page placeholder text.',
          'https://example.com/b'
        ).ok
      ).toBe(false);
      expect(
        evaluateReadQuality(
          'Model Context Protocol is an open standard that enables AI assistants to connect securely to external tools and data sources through structured JSON-RPC interfaces over stdio or HTTP transports. Implementations expose tools, resources, and prompts with explicit permission boundaries.',
          'https://modelcontextprotocol.io/introduction'
        ).ok
      ).toBe(true);
    });

    it('rejects Clint Eastwood / Gorillaz split-screen and missing/short captions for Hamza Bendelladj', () => {
      expect(
        isStrictImageRelevant({
          url: 'https://ichef.bbci.co.uk/ace/standard/400/cpsprodpb/9885/live/c6d197a0-ff05-11f1-b462-6bbda1ac84cb.jpg',
          caption: 'A split screen image. At the top, Clint Eastwood. At the bottom, an album cover from music band Gorillaz.',
          sourceTitle: 'Hamza Bendelladj',
          query: 'من هو حمزة بن دلاج؟',
          entityTokens: ['hamza', 'bendelladj', 'حمزة', 'دلاج'],
          coreEntityMatched: true,
        })
      ).toBe(false);

      expect(
        isStrictImageRelevant({
          url: 'https://upload.wikimedia.org/wikipedia/commons/example.jpg',
          caption: 'Short',
          sourceTitle: 'Hamza Bendelladj',
          query: 'من هو حمزة بن دلاج؟',
          entityTokens: ['hamza', 'bendelladj', 'حمزة', 'دلاج'],
          coreEntityMatched: true,
        })
      ).toBe(false);

      expect(
        isStrictImageRelevant({
          url: 'https://upload.wikimedia.org/wikipedia/commons/hamza.jpg',
          caption: 'Hamza Bendelladj Algerian computer programmer portrait',
          sourceTitle: 'Hamza Bendelladj - Wikipedia',
          query: 'من هو حمزة بن دلاج؟',
          entityTokens: ['hamza', 'bendelladj', 'حمزة', 'دلاج'],
          coreEntityMatched: true,
        })
      ).toBe(true);

      expect(
        isStrictImageRelevant({
          url: 'https://example.com/random.jpg',
          caption: 'Unrelated mountain sunset wallpaper over alpine lake',
          sourceTitle: 'Nature Gallery',
          query: 'من هو حمزة بن دلاج؟',
          entityTokens: ['hamza', 'bendelladj', 'حمزة', 'دلاج'],
          coreEntityMatched: false,
        })
      ).toBe(false);
    });
  });

  describe('useAgentRun Takeover/Return-Control Crash Regression Guard', () => {
    it('guards upsertRunInSession against undefined and uses patchRunById for takeover/return-control', () => {
      const hookPath = path.resolve(process.cwd(), 'src/hooks/useAgentRun.ts');
      const src = fs.readFileSync(hookPath, 'utf8');
      expect(src).toContain('if (!temp || !temp.id) return prev;');
      expect(src).toContain('const patchRunById = useCallback(');
      const takeoverSection = src.slice(src.indexOf('const takeoverBrowser'), src.indexOf('const returnBrowserControl') + 900);
      expect(takeoverSection).toContain('patchRunById(');
    });
  });
});
