import { execFile, spawn, type ChildProcess } from 'node:child_process';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import type {
  BrowserChallengeInfo,
  BrowserTabInfo,
  LiveWorkspaceBrowserState,
} from '../../src/types';
import { resolveAndValidateUrlDns } from '../security/urlGuard';
import { findChromiumExecutable } from './lorphComponentCatalog';

const execFileAsync = promisify(execFile);

export type PlaywrightActionType =
  | 'open'
  | 'goto'
  | 'click'
  | 'type'
  | 'fill'
  | 'press'
  | 'select'
  | 'check'
  | 'uncheck'
  | 'scroll'
  | 'snapshot'
  | 'find'
  | 'screenshot'
  | 'go_back'
  | 'go_forward'
  | 'reload'
  | 'tab_list'
  | 'tab_new'
  | 'tab_select'
  | 'tab_close'
  | 'close'
  | 'register_preview';

export interface PlaywrightRunSession {
  runId: string;
  sessionName: string;
  tempDir: string;
  configPath: string;
  viewerToken: string;
  showPort: number | null;
  showProc: ChildProcess | null;
  viewerReady: boolean;
  active: boolean;
  humanControlActive: boolean;
  browserAutonomousMode: boolean;
  activity: string;
  currentUrl?: string;
  pageTitle?: string;
  tabs: BrowserTabInfo[];
  activeTabIndex: number;
  challengeDetected?: BrowserChallengeInfo | null;
  lastSnapshotText?: string;
  lastScreenshotBase64?: string;
  error?: string;
  updatedAt: number;
}

export interface RegisteredPreviewSession {
  id: string;
  runId: string;
  host: '127.0.0.1';
  port: number;
  origin: string;
  token: string;
  expiresAt: number;
  createdAt: number;
}

const sessions = new Map<string, PlaywrightRunSession>();
const registeredPreviews = new Map<string, RegisteredPreviewSession>();

const DEFAULT_PREVIEW_TTL_MS = 30 * 60 * 1000;

function pruneExpiredPreviews(): void {
  const now = Date.now();
  for (const [id, entry] of registeredPreviews.entries()) {
    if (entry.expiresAt <= now) {
      registeredPreviews.delete(id);
    }
  }
}

export function registerPreviewSession(input: {
  runId: string;
  port: number;
  ttlMs?: number;
}): RegisteredPreviewSession {
  pruneExpiredPreviews();
  const port = Number(input.port);
  if (!Number.isInteger(port) || port < 1024 || port > 65535) {
    throw new Error(`INVALID_PREVIEW_PORT: Port must be between 1024 and 65535 (got ${input.port}).`);
  }
  const now = Date.now();
  const ttlMs = Math.max(60_000, Math.min(2 * 60 * 60 * 1000, Number(input.ttlMs) || DEFAULT_PREVIEW_TTL_MS));
  for (const existing of registeredPreviews.values()) {
    if (existing.runId === input.runId && existing.port === port && existing.expiresAt > now) {
      existing.expiresAt = now + ttlMs;
      return existing;
    }
  }
  const entry: RegisteredPreviewSession = {
    id: `prv_${randomBytes(6).toString('hex')}`,
    runId: input.runId,
    host: '127.0.0.1',
    port,
    origin: `http://127.0.0.1:${port}`,
    token: randomBytes(16).toString('hex'),
    createdAt: now,
    expiresAt: now + ttlMs,
  };
  registeredPreviews.set(entry.id, entry);
  return entry;
}

export function listRegisteredPreviewsForRun(runId: string): RegisteredPreviewSession[] {
  pruneExpiredPreviews();
  const out: RegisteredPreviewSession[] = [];
  for (const entry of registeredPreviews.values()) {
    if (entry.runId === runId) out.push(entry);
  }
  return out;
}

export function revokePreviewSessionsForRun(runId: string): number {
  let removed = 0;
  for (const [id, entry] of registeredPreviews.entries()) {
    if (entry.runId === runId) {
      registeredPreviews.delete(id);
      removed += 1;
    }
  }
  return removed;
}

function isAllowedRegisteredPreview(runId: string | undefined, host: string, port: number): boolean {
  pruneExpiredPreviews();
  if (!runId) return false;
  if (host !== '127.0.0.1' && host !== 'localhost') return false;
  for (const entry of registeredPreviews.values()) {
    if (entry.runId === runId && entry.port === port && entry.expiresAt > Date.now()) {
      return true;
    }
  }
  return false;
}

let sharedDashboard: {
  port: number | null;
  proc: ChildProcess | null;
  ready: boolean;
  starting: Promise<void> | null;
} = {
  port: null,
  proc: null,
  ready: false,
  starting: null,
};

function getCliBin(): string {
  const bin = path.join(process.cwd(), 'node_modules', '.bin', 'playwright-cli');
  if (!fs.existsSync(bin)) {
    throw new Error('PLAYWRIGHT_CLI_MISSING: @playwright/cli binary not found in node_modules/.bin.');
  }
  return bin;
}

async function allocateFreeLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      if (!addr || typeof addr === 'string') {
        srv.close();
        return reject(new Error('Failed to allocate loopback port'));
      }
      const port = addr.port;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function waitForPortListening(port: number, timeoutMs = 6000): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const open = await new Promise<boolean>((resolve) => {
      const sock = net.connect({ host: '127.0.0.1', port }, () => {
        sock.destroy();
        resolve(true);
      });
      sock.on('error', () => {
        sock.destroy();
        resolve(false);
      });
      sock.setTimeout(350, () => {
        sock.destroy();
        resolve(false);
      });
    });
    if (open) return true;
    await new Promise((r) => setTimeout(r, 150));
  }
  return false;
}

export async function validateBrowserNavigationUrl(
  rawUrl: string,
  runId?: string
): Promise<{ ok: boolean; normalized?: string; error?: string; previewSessionAllowed?: boolean }> {
  let parsed: URL;
  try {
    parsed = new URL(String(rawUrl || '').trim());
  } catch {
    return { ok: false, error: `INVALID_URL: "${rawUrl}" is not a valid HTTP/HTTPS URL.` };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, error: `INVALID_URL_PROTOCOL: Protocol "${parsed.protocol}" is blocked.` };
  }
  const host = parsed.hostname.toLowerCase();
  const port = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;
  if ((host === '127.0.0.1' || host === 'localhost') && port === 3000) {
    return { ok: true, normalized: parsed.toString(), previewSessionAllowed: true };
  }
  if (isAllowedRegisteredPreview(runId, host, port)) {
    return { ok: true, normalized: parsed.toString(), previewSessionAllowed: true };
  }
  const dnsCheck = await resolveAndValidateUrlDns(parsed.toString(), { policy: 'public_only' });
  if (!dnsCheck.ok) {
    return {
      ok: false,
      error: `URL_GUARD_BLOCKED: ${dnsCheck.error || 'Target host is restricted.'} (For local app previews, register the exact port first via playwright_browser action="register_preview" with port=<1024..65535>, bound to 127.0.0.1.)`,
    };
  }
  return { ok: true, normalized: dnsCheck.normalized || parsed.toString() };
}

function createOrGetSession(runId: string): PlaywrightRunSession {
  const existing = sessions.get(runId);
  if (existing) return existing;

  const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lorph-pw-'));
  const chromiumPath = findChromiumExecutable();
  const configPath = path.join(tempDir, 'playwright-cli.json');
  const cfg = {
    browser: {
      browserName: 'chromium',
      launchOptions: {
        ...(chromiumPath ? { executablePath: chromiumPath } : {}),
        headless: true,
        args: ['--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage'],
      },
    },
  };
  fs.writeFileSync(configPath, JSON.stringify(cfg, null, 2), 'utf8');

  const safeSuffix = runId.replace(/[^a-zA-Z0-9_-]/g, '').slice(-14) || 'run';
  const session: PlaywrightRunSession = {
    runId,
    sessionName: `lpw_${safeSuffix}`,
    tempDir,
    configPath,
    viewerToken: randomBytes(24).toString('hex'),
    showPort: null,
    showProc: null,
    viewerReady: false,
    active: true,
    humanControlActive: false,
    browserAutonomousMode: false,
    activity: 'Initializing Playwright browser session',
    tabs: [],
    activeTabIndex: 0,
    challengeDetected: null,
    updatedAt: Date.now(),
  };
  sessions.set(runId, session);
  return session;
}

async function ensureShowDashboard(session: PlaywrightRunSession): Promise<void> {
  if (sharedDashboard.ready && sharedDashboard.port && sharedDashboard.proc && !sharedDashboard.proc.killed) {
    session.showPort = sharedDashboard.port;
    session.showProc = sharedDashboard.proc;
    session.viewerReady = true;
    return;
  }
  if (sharedDashboard.starting) {
    await sharedDashboard.starting;
    session.showPort = sharedDashboard.port;
    session.showProc = sharedDashboard.proc;
    session.viewerReady = Boolean(sharedDashboard.ready && sharedDashboard.port);
    return;
  }

  sharedDashboard.starting = (async () => {
    const cliBin = getCliBin();
    await execFileAsync(cliBin, ['show', '--kill'], {
      cwd: session.tempDir,
      timeout: 4000,
    }).catch(() => {});

    const port = await allocateFreeLoopbackPort();
    const proc = spawn(cliBin, ['show', `--port=${port}`, '--host=127.0.0.1'], {
      cwd: session.tempDir,
      env: {
        ...process.env,
        PLAYWRIGHT_CLI_CONFIG: session.configPath,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    proc.unref?.();

    let exited = false;
    let sawDashboardLoser = false;
    proc.stdout?.on('data', (chunk) => {
      const txt = chunk.toString();
      if (/Dashboard is running pid=/i.test(txt)) {
        sawDashboardLoser = true;
      }
    });
    proc.on('exit', () => {
      exited = true;
      if (sharedDashboard.proc === proc) {
        sharedDashboard.ready = false;
        sharedDashboard.port = null;
        sharedDashboard.proc = null;
      }
      for (const s of sessions.values()) {
        if (s.showProc === proc) {
          s.viewerReady = false;
          s.showPort = null;
          s.showProc = null;
        }
      }
    });

    sharedDashboard.port = port;
    sharedDashboard.proc = proc;
    const ready = !exited && !sawDashboardLoser && (await waitForPortListening(port, 6000));
    sharedDashboard.ready = ready && !exited && !sawDashboardLoser;
    if (!sharedDashboard.ready) {
      sharedDashboard.port = null;
      try {
        proc.kill('SIGTERM');
      } catch {}
      sharedDashboard.proc = null;
    }
  })().finally(() => {
    sharedDashboard.starting = null;
  });

  await sharedDashboard.starting;
  session.showPort = sharedDashboard.port;
  session.showProc = sharedDashboard.proc;
  session.viewerReady = Boolean(sharedDashboard.ready && sharedDashboard.port);
}

function isDashboardLive(session: PlaywrightRunSession): boolean {
  return Boolean(
    session.viewerReady &&
      session.showPort &&
      sharedDashboard.ready &&
      sharedDashboard.port === session.showPort &&
      sharedDashboard.proc &&
      !sharedDashboard.proc.killed
  );
}

export function getPlaywrightViewerTarget(
  runId: string,
  token: string
): { port: number; viewerToken: string } | null {
  const session = sessions.get(runId);
  if (!session || !isDashboardLive(session) || !session.showPort || !session.viewerToken) return null;
  const expectedBuf = Buffer.from(session.viewerToken, 'utf8');
  const providedBuf = Buffer.from(String(token || ''), 'utf8');
  if (expectedBuf.length !== providedBuf.length || !timingSafeEqual(expectedBuf, providedBuf)) {
    return null;
  }
  return { port: session.showPort, viewerToken: session.viewerToken };
}

export function getPlaywrightBrowserState(runId: string): LiveWorkspaceBrowserState | null {
  const session = sessions.get(runId);
  if (!session) return null;
  const viewerLive = isDashboardLive(session);
  return {
    active: session.active,
    activity: session.activity,
    browserSessionId: session.sessionName,
    ...(session.currentUrl ? { currentUrl: session.currentUrl } : {}),
    ...(session.pageTitle ? { pageTitle: session.pageTitle } : {}),
    viewerPath: `/api/playwright-view/${encodeURIComponent(runId)}/${encodeURIComponent(session.viewerToken)}/`,
    viewerReady: viewerLive,
    humanControlActive: session.humanControlActive,
    browserAutonomousMode: session.browserAutonomousMode,
    tabs: session.tabs,
    activeTabIndex: session.activeTabIndex,
    challengeDetected: session.challengeDetected ?? null,
    ...(session.lastSnapshotText ? { lastSnapshotText: session.lastSnapshotText } : {}),
    ...(session.lastScreenshotBase64 ? { lastScreenshotBase64: session.lastScreenshotBase64 } : {}),
    ...(session.error ? { error: session.error } : {}),
    updatedAt: session.updatedAt,
  };
}

export function setBrowserAutonomousFlag(runId: string, enabled: boolean): LiveWorkspaceBrowserState | null {
  const session = sessions.get(runId);
  if (!session) return null;
  session.browserAutonomousMode = enabled;
  session.updatedAt = Date.now();
  return getPlaywrightBrowserState(runId);
}

export function isHumanTakeoverActive(runId: string): boolean {
  return Boolean(sessions.get(runId)?.humanControlActive);
}

export function setHumanTakeover(runId: string, active: boolean): LiveWorkspaceBrowserState | null {
  const session = sessions.get(runId);
  if (!session) return null;
  session.humanControlActive = active;
  if (!active) {
    session.challengeDetected = null;
  }
  session.activity = active
    ? 'Human user holds browser control (agent paused)'
    : 'Control returned to LORPH agent';
  session.updatedAt = Date.now();
  return getPlaywrightBrowserState(runId);
}

async function runCliCommand(
  session: PlaywrightRunSession,
  cliArgs: string[],
  timeoutMs = 25_000
): Promise<{ stdout: string; stderr: string }> {
  const cliBin = getCliBin();
  return execFileAsync(cliBin, [`-s=${session.sessionName}`, ...cliArgs], {
    cwd: session.tempDir,
    env: {
      ...process.env,
      PLAYWRIGHT_CLI_CONFIG: session.configPath,
    },
    timeout: timeoutMs,
    maxBuffer: 2 * 1024 * 1024,
  });
}

function parseUrlTitleFromOutput(output: string): { url?: string; title?: string } {
  const urlMatch = output.match(/Page URL:\s*(.+)/i);
  const titleMatch = output.match(/Page Title:\s*(.+)/i);
  return {
    ...(urlMatch ? { url: urlMatch[1].trim() } : {}),
    ...(titleMatch ? { title: titleMatch[1].trim() } : {}),
  };
}

export function parsePlaywrightTabList(output: string): { tabs: BrowserTabInfo[]; activeTabIndex: number } {
  const tabs: BrowserTabInfo[] = [];
  let activeTabIndex = 0;
  for (const rawLine of String(output || '').split(/\r?\n/)) {
    const line = rawLine.trim();
    const m = line.match(/^-\s*(\d+):\s*(\(current\)\s*)?\[([^\]]*)\]\(([^)]*)\)/i);
    if (!m) continue;
    const index = Number(m[1]);
    const active = Boolean(m[2]);
    const title = m[3].trim() || `Tab ${index + 1}`;
    const url = m[4].trim() || 'about:blank';
    if (active) activeTabIndex = index;
    tabs.push({ index, title, url, active });
  }
  return { tabs, activeTabIndex };
}

export function detectSecurityChallenge(input: {
  url?: string;
  title?: string;
  snapshotText?: string;
}): BrowserChallengeInfo | null {
  const url = String(input.url || '');
  const title = String(input.title || '');
  const snap = String(input.snapshotText || '').slice(0, 6000);
  const combined = `${title}\n${snap}`;

  if (
    /\/cdn-cgi\/challenge-platform|challenges\.cloudflare\.com/i.test(url) ||
    /(?:just a moment\.\.\.|verify you are human|checking your browser before accessing|cloudflare turnstile|enable javascript and cookies to continue|attention required!\s*\|\s*cloudflare)/i.test(
      combined
    )
  ) {
    return {
      kind: 'bot_verification',
      message:
        'Security verification / Cloudflare check detected. Automated control is paused — please take manual control to complete verification in the browser, then click Return Control to Agent.',
      url: url || undefined,
      detectedAt: Date.now(),
    };
  }

  if (
    /(?:recaptcha|hcaptcha|i am not a robot|unusual traffic from your computer|solve the captcha|enter the characters you see|press & hold to confirm you are a human|لست برنامج روبوت|التحقق الأمني)/i.test(
      combined
    )
  ) {
    return {
      kind: 'captcha',
      message:
        'CAPTCHA challenge detected. Automated control is paused — please take manual control to solve the CAPTCHA yourself, then click Return Control to Agent.',
      url: url || undefined,
      detectedAt: Date.now(),
    };
  }

  if (/(?:403 forbidden|access denied|you have been blocked|sorry, you have been blocked)/i.test(title)) {
    return {
      kind: 'access_blocked',
      message:
        'The website blocked automated access (Access Denied / 403). You can inspect it manually or try an alternative public source.',
      url: url || undefined,
      detectedAt: Date.now(),
    };
  }

  return null;
}

function readLatestArtifactContent(session: PlaywrightRunSession): {
  snapshotText?: string;
  screenshotBase64?: string;
} {
  const outDir = path.join(session.tempDir, '.playwright-cli');
  if (!fs.existsSync(outDir)) return {};
  try {
    const files = fs
      .readdirSync(outDir)
      .map((name) => {
        const full = path.join(outDir, name);
        return { name, full, mtime: fs.statSync(full).mtimeMs };
      })
      .sort((a, b) => b.mtime - a.mtime);

    let snapshotText: string | undefined;
    let screenshotBase64: string | undefined;

    for (const f of files) {
      if (!snapshotText && f.name.endsWith('.yml')) {
        snapshotText = fs.readFileSync(f.full, 'utf8').slice(0, 12_000);
      } else if (!screenshotBase64 && f.name.endsWith('.png')) {
        const buf = fs.readFileSync(f.full);
        if (buf.length <= 1024 * 1024) {
          screenshotBase64 = `data:image/png;base64,${buf.toString('base64')}`;
        }
      }
      if (snapshotText && screenshotBase64) break;
    }
    return { snapshotText, screenshotBase64 };
  } catch {
    return {};
  }
}

async function syncTabs(session: PlaywrightRunSession): Promise<void> {
  try {
    const { stdout } = await runCliCommand(session, ['tab-list'], 8000);
    const parsed = parsePlaywrightTabList(stdout);
    if (parsed.tabs.length > 0) {
      session.tabs = parsed.tabs;
      session.activeTabIndex = parsed.activeTabIndex;
      const cur = parsed.tabs.find((t) => t.active);
      if (cur) {
        if (cur.url && cur.url !== 'about:blank') session.currentUrl = cur.url;
        if (cur.title && !/^Loading /i.test(cur.title)) session.pageTitle = cur.title;
      }
    }
  } catch {}
}

function findElementRoleLineInSnapshot(snapshotText: string | undefined, ref: string): string | null {
  if (!snapshotText || !ref) return null;
  const escaped = ref.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(`^.*\\[ref=${escaped}\\].*$`, 'm');
  const m = snapshotText.match(re);
  return m ? m[0].trim() : null;
}

async function verifyFilledValueViaEval(
  session: PlaywrightRunSession,
  ref: string
): Promise<{ supported: boolean; actualValue?: string; tagName?: string; inputType?: string }> {
  try {
    const { stdout } = await runCliCommand(
      session,
      [
        'eval',
        '(el) => ({ tag: el?.tagName || "", type: el?.type || "", value: typeof el?.value === "string" ? el.value : "", selectedText: el?.tagName === "SELECT" ? (el.options?.[el.selectedIndex]?.text || "") : "" })',
        ref,
      ],
      6000
    );
    // Extract the payload immediately following "### Result" before "### Ran Playwright code"
    const resMatch = stdout.match(/###\s*Result\s*\r?\n([\s\S]*?)(?:\r?\n###\s*|$)/i);
    const rawCandidate = (resMatch ? resMatch[1] : stdout).trim();
    if (!rawCandidate) return { supported: false };

    let parsed: any;
    try {
      parsed = JSON.parse(rawCandidate);
    } catch {
      const jsonMatch = rawCandidate.match(/\{[\s\S]*\}/);
      if (!jsonMatch) return { supported: false };
      parsed = JSON.parse(jsonMatch[0]);
    }
    if (typeof parsed === 'string') {
      parsed = JSON.parse(parsed);
    }
    if (!parsed || typeof parsed !== 'object') return { supported: false };

    const tagName = String(parsed.tag || '').toLowerCase();
    const inputType = String(parsed.type || '').toLowerCase();
    const selectedText = String(parsed.selectedText || '');
    const value = typeof parsed.value === 'string' ? parsed.value : '';
    return {
      supported: true,
      tagName,
      inputType,
      actualValue: tagName === 'select' && selectedText ? selectedText : value,
    };
  } catch {
    return { supported: false };
  }
}

async function executeFillWithRecovery(
  session: PlaywrightRunSession,
  ref: string,
  text: string
): Promise<{ ok: boolean; stdout: string; stderr: string; recoveredVia?: string; verifiedValue?: string; error?: string }> {
  const roleLine = findElementRoleLineInSnapshot(session.lastSnapshotText, ref);
  const looksLikeCombobox = Boolean(roleLine && /\b(?:combobox|listbox)\b/i.test(roleLine));

  // Proactive <select> / combobox handling: playwright-cli `fill` fails on native <select>; use `select` directly
  if (looksLikeCombobox) {
    try {
      const selOut = await runCliCommand(session, ['select', ref, text]);
      const verified = await verifyFilledValueViaEval(session, ref);
      return {
        ok: true,
        stdout: selOut.stdout,
        stderr: selOut.stderr,
        recoveredVia: 'select_for_combobox',
        verifiedValue: verified.actualValue ?? text,
      };
    } catch (selErr: any) {
      // Fall through to normal fill attempt
      const selMsg = String(selErr?.stderr || selErr?.message || '');
      if (!/not a select/i.test(selMsg)) {
        // Refresh snapshot to report exact options/state cleanly
        const snapRes = await runCliCommand(session, ['snapshot']).catch(() => null);
        if (snapRes) {
          const artifacts = readLatestArtifactContent(session);
          if (artifacts.snapshotText) session.lastSnapshotText = artifacts.snapshotText;
        }
        return {
          ok: false,
          stdout: '',
          stderr: selMsg,
          error: `Cannot select "${text}" on element ${ref} (${roleLine || 'combobox'}): ${selMsg.slice(0, 320)}. Snapshot refreshed — inspect valid option labels/values before retrying.`,
        };
      }
    }
  }

  try {
    const out = await runCliCommand(session, ['fill', ref, text]);
    const verified = await verifyFilledValueViaEval(session, ref);
    if (verified.supported && typeof verified.actualValue === 'string' && text.length > 0 && verified.actualValue !== text) {
      // Check case-insensitive / trimmed equality (e.g., date/number normalization)
      const normActual = verified.actualValue.trim().toLowerCase();
      const normExpected = text.trim().toLowerCase();
      if (normActual !== normExpected && !normActual.includes(normExpected)) {
        return {
          ok: false,
          stdout: out.stdout,
          stderr: out.stderr,
          verifiedValue: verified.actualValue,
          error: `Fill command returned 0 for ${ref}, but value verification failed: expected "${text}", actual "${verified.actualValue}" (element: ${verified.tagName}/${verified.inputType || 'default'}).`,
        };
      }
    }
    return {
      ok: true,
      stdout: out.stdout,
      stderr: out.stderr,
      verifiedValue: verified.actualValue,
    };
  } catch (firstErr: any) {
    const firstMsg = String(firstErr?.stderr || firstErr?.message || 'fill failed');
    // Step 1: Refresh snapshot immediately to handle stale DOM refs
    await runCliCommand(session, ['snapshot'], 10_000).catch(() => {});
    const freshArtifacts = readLatestArtifactContent(session);
    if (freshArtifacts.snapshotText) session.lastSnapshotText = freshArtifacts.snapshotText;

    const freshRoleLine = findElementRoleLineInSnapshot(session.lastSnapshotText, ref);
    const elementGone = !freshRoleLine;

    // Step 2: If element is actually a combobox/select, retry via `select` once
    if (freshRoleLine && /\b(?:combobox|listbox)\b/i.test(freshRoleLine)) {
      try {
        const selOut = await runCliCommand(session, ['select', ref, text]);
        const verified = await verifyFilledValueViaEval(session, ref);
        return {
          ok: true,
          stdout: selOut.stdout,
          stderr: selOut.stderr,
          recoveredVia: 'refreshed_snapshot_then_select',
          verifiedValue: verified.actualValue ?? text,
        };
      } catch (selErr: any) {
        return {
          ok: false,
          stdout: '',
          stderr: String(selErr?.stderr || selErr?.message || ''),
          error: `Element ${ref} is a select/combobox (${freshRoleLine}) and neither fill nor select accepted "${text}": ${String(selErr?.stderr || selErr?.message || '').slice(0, 260)}`,
        };
      }
    }

    // Step 3: One bounded diagnostic error — do NOT hammer stale refs blindly
    const reasonHint = elementGone
      ? `Element ref "${ref}" is stale or missing after DOM update. Use the refreshed snapshot refs before retrying.`
      : `Element ref "${ref}" (${freshRoleLine}) rejected value "${text}". Verify input type (e.g., YYYY-MM-DD for date inputs, exact option text for select).`;
    return {
      ok: false,
      stdout: '',
      stderr: firstMsg,
      error: `${reasonHint} Raw error: ${firstMsg.slice(0, 280)}`,
    };
  }
}

export async function executePlaywrightAction(input: {
  runId: string;
  action: PlaywrightActionType;
  url?: string;
  port?: number;
  ref?: string;
  text?: string;
  value?: string;
  key?: string;
  dx?: number;
  dy?: number;
  direction?: 'up' | 'down';
  tabIndex?: number;
  query?: string;
}): Promise<{
  ok: boolean;
  content: string;
  browserState?: LiveWorkspaceBrowserState;
}> {
  if (input.action === 'register_preview') {
    try {
      let port = Number(input.port);
      if ((!Number.isFinite(port) || port <= 0) && input.url) {
        const parsed = new URL(input.url);
        port = Number(parsed.port || (parsed.protocol === 'https:' ? 443 : 80));
      }
      const preview = registerPreviewSession({ runId: input.runId, port });
      return {
        ok: true,
        content: JSON.stringify({
          ok: true,
          action: 'register_preview',
          previewId: preview.id,
          runId: preview.runId,
          host: preview.host,
          port: preview.port,
          origin: preview.origin,
          expiresAt: preview.expiresAt,
          tokenPrefix: preview.token.slice(0, 8),
        }),
        browserState: getPlaywrightBrowserState(input.runId) || undefined,
      };
    } catch (err: any) {
      return { ok: false, content: String(err?.message || 'Failed to register preview session.') };
    }
  }

  const session = createOrGetSession(input.runId);

  if (session.humanControlActive && input.action !== 'close' && input.action !== 'tab_list') {
    return {
      ok: false,
      content:
        'HUMAN_TAKEOVER_ACTIVE: Browser control is currently held by the user. Do not send concurrent browser commands until the user clicks "Return Control to Agent".',
      browserState: getPlaywrightBrowserState(input.runId) || undefined,
    };
  }

  try {
    if (input.action === 'close') {
      await runCliCommand(session, ['close']).catch(() => {});
      revokePreviewSessionsForRun(input.runId);
      session.active = false;
      session.tabs = [];
      session.activeTabIndex = 0;
      session.challengeDetected = null;
      session.activity = 'Browser session closed';
      session.updatedAt = Date.now();
      return {
        ok: true,
        content: JSON.stringify({ ok: true, action: 'close', session: session.sessionName }),
        browserState: getPlaywrightBrowserState(input.runId) || undefined,
      };
    }

    let targetUrl: string | undefined;
    if (input.action === 'open' || input.action === 'goto' || (input.action === 'tab_new' && input.url)) {
      if ((input.action === 'open' || input.action === 'goto') && !input.url) {
        return {
          ok: false,
          content: `Action "${input.action}" requires a target URL (e.g. url="http://127.0.0.1:3000" or a public https:// URL).`,
        };
      }
      if (input.url) {
        const check = await validateBrowserNavigationUrl(input.url, input.runId);
        if (!check.ok || !check.normalized) {
          return { ok: false, content: check.error || 'URL blocked by LORPH security policy.' };
        }
        targetUrl = check.normalized;
      }
    }

    await ensureShowDashboard(session);

    // Special path for `fill` with smart recovery & value verification
    if (input.action === 'fill') {
      if (!input.ref || typeof (input.text ?? input.value) !== 'string') {
        return { ok: false, content: 'fill requires ref and text.' };
      }
      const val = String(input.text ?? input.value ?? '');
      session.activity = `Playwright — filling ${input.ref}`;
      session.active = true;
      const fillRes = await executeFillWithRecovery(session, input.ref, val);
      await runCliCommand(session, ['screenshot']).catch(() => {});
      const artifacts = readLatestArtifactContent(session);
      if (artifacts.snapshotText) session.lastSnapshotText = artifacts.snapshotText;
      if (artifacts.screenshotBase64) session.lastScreenshotBase64 = artifacts.screenshotBase64;
      await syncTabs(session);
      session.error = fillRes.ok ? undefined : fillRes.error;
      session.updatedAt = Date.now();
      const browserState = getPlaywrightBrowserState(input.runId)!;
      if (!fillRes.ok) {
        return {
          ok: false,
          content: `Playwright action "fill" failed: ${fillRes.error}`,
          browserState,
        };
      }
      return {
        ok: true,
        content: JSON.stringify({
          ok: true,
          action: 'fill',
          ref: input.ref,
          verifiedValue: fillRes.verifiedValue,
          recoveredVia: fillRes.recoveredVia,
          currentUrl: browserState.currentUrl,
          pageTitle: browserState.pageTitle,
          tabs: browserState.tabs,
          activeTabIndex: browserState.activeTabIndex,
          ...(artifacts.snapshotText ? { snapshotPreview: artifacts.snapshotText.slice(0, 3500) } : {}),
          stdout: fillRes.stdout.trim().slice(0, 3000),
        }),
        browserState,
      };
    }

    let cliArgs: string[] = [];
    let activityDesc = '';
    switch (input.action) {
      case 'open':
        cliArgs = ['open', targetUrl!];
        activityDesc = `Playwright — opening ${targetUrl}`;
        break;
      case 'goto':
        cliArgs = ['goto', targetUrl!];
        activityDesc = `Playwright — navigating to ${targetUrl}`;
        break;
      case 'click':
        if (!input.ref) return { ok: false, content: 'click requires target element ref (e.g. e12).' };
        cliArgs = ['click', input.ref];
        activityDesc = `Playwright — clicking ${input.ref}`;
        break;
      case 'type':
        if (!input.text) return { ok: false, content: 'type requires text.' };
        cliArgs = ['type', input.text];
        activityDesc = 'Playwright — typing text';
        break;
      case 'select': {
        if (!input.ref || typeof (input.value ?? input.text) !== 'string') {
          return { ok: false, content: 'select requires ref and value (or text).' };
        }
        const optVal = String(input.value ?? input.text ?? '');
        cliArgs = ['select', input.ref, optVal];
        activityDesc = `Playwright — selecting "${optVal}" on ${input.ref}`;
        break;
      }
      case 'check':
        if (!input.ref) return { ok: false, content: 'check requires target element ref.' };
        cliArgs = ['check', input.ref];
        activityDesc = `Playwright — checking ${input.ref}`;
        break;
      case 'uncheck':
        if (!input.ref) return { ok: false, content: 'uncheck requires target element ref.' };
        cliArgs = ['uncheck', input.ref];
        activityDesc = `Playwright — unchecking ${input.ref}`;
        break;
      case 'press':
        if (!input.key) return { ok: false, content: 'press requires key (e.g. Enter).' };
        cliArgs = ['press', input.key];
        activityDesc = `Playwright — pressing ${input.key}`;
        break;
      case 'scroll': {
        const dx = Number.isFinite(Number(input.dx)) ? Math.round(Number(input.dx)) : 0;
        const mag = Number.isFinite(Number(input.dy)) ? Math.round(Number(input.dy)) : 600;
        const dy = input.direction === 'up' && mag > 0 ? -mag : input.direction === 'down' && mag < 0 ? -mag : mag;
        cliArgs = ['mousewheel', String(dx), String(dy)];
        activityDesc = `Playwright — scrolling ${dy < 0 ? 'up' : 'down'} (${Math.abs(dy)}px)`;
        break;
      }
      case 'go_back':
        cliArgs = ['go-back'];
        activityDesc = 'Playwright — navigating back';
        break;
      case 'go_forward':
        cliArgs = ['go-forward'];
        activityDesc = 'Playwright — navigating forward';
        break;
      case 'reload':
        cliArgs = ['reload'];
        activityDesc = 'Playwright — reloading page';
        break;
      case 'tab_list':
        cliArgs = ['tab-list'];
        activityDesc = 'Playwright — listing open tabs';
        break;
      case 'tab_new':
        cliArgs = targetUrl ? ['tab-new', targetUrl] : ['tab-new'];
        activityDesc = targetUrl ? `Playwright — opening new tab ${targetUrl}` : 'Playwright — opening new tab';
        break;
      case 'tab_select':
        if (!Number.isInteger(Number(input.tabIndex)) || Number(input.tabIndex) < 0) {
          return { ok: false, content: 'tab_select requires non-negative integer tabIndex.' };
        }
        cliArgs = ['tab-select', String(Number(input.tabIndex))];
        activityDesc = `Playwright — switching to tab ${Number(input.tabIndex) + 1}`;
        break;
      case 'tab_close':
        cliArgs =
          Number.isInteger(Number(input.tabIndex)) && Number(input.tabIndex) >= 0
            ? ['tab-close', String(Number(input.tabIndex))]
            : ['tab-close'];
        activityDesc = 'Playwright — closing tab';
        break;
      case 'find':
        if (!(input.query || input.text)) return { ok: false, content: 'find requires query or text.' };
        cliArgs = ['find', String(input.query || input.text)];
        activityDesc = `Playwright — searching snapshot for "${input.query || input.text}"`;
        break;
      case 'snapshot':
        cliArgs = ['snapshot'];
        activityDesc = 'Playwright — capturing accessibility snapshot';
        break;
      case 'screenshot':
        cliArgs = ['screenshot'];
        activityDesc = 'Playwright — capturing viewport screenshot';
        break;
    }

    session.activity = activityDesc;
    session.active = true;
    const { stdout, stderr } = await runCliCommand(session, cliArgs);
    const meta = parseUrlTitleFromOutput(stdout);
    if (meta.url) session.currentUrl = meta.url;
    else if (targetUrl) session.currentUrl = targetUrl;
    if (meta.title) session.pageTitle = meta.title;

    if (input.action === 'tab_list') {
      const parsedTabs = parsePlaywrightTabList(stdout);
      session.tabs = parsedTabs.tabs;
      session.activeTabIndex = parsedTabs.activeTabIndex;
    } else {
      await syncTabs(session);
    }

    if (input.action !== 'screenshot' && input.action !== 'tab_list' && input.action !== 'find') {
      await runCliCommand(session, ['screenshot']).catch(() => {});
    }
    const artifacts = readLatestArtifactContent(session);
    if (artifacts.snapshotText) session.lastSnapshotText = artifacts.snapshotText;
    if (artifacts.screenshotBase64) session.lastScreenshotBase64 = artifacts.screenshotBase64;

    // Detect CAPTCHA / bot-verification challenges honestly — pause automation and request manual human takeover
    const challenge =
      input.action !== 'tab_list' && input.action !== 'tab_close'
        ? detectSecurityChallenge({
            url: session.currentUrl,
            title: session.pageTitle,
            snapshotText: artifacts.snapshotText || stdout,
          })
        : null;
    session.challengeDetected = challenge;
    if (challenge) {
      session.humanControlActive = true;
      session.activity = challenge.message;
    }

    session.error = undefined;
    session.updatedAt = Date.now();

    const browserState = getPlaywrightBrowserState(input.runId)!;
    return {
      ok: true,
      content: JSON.stringify({
        ok: true,
        action: input.action,
        browserSessionId: session.sessionName,
        currentUrl: browserState.currentUrl,
        pageTitle: browserState.pageTitle,
        tabs: browserState.tabs,
        activeTabIndex: browserState.activeTabIndex,
        viewerReady: browserState.viewerReady,
        viewerPath: browserState.viewerPath,
        humanControlActive: browserState.humanControlActive,
        ...(challenge ? { challengeDetected: challenge } : {}),
        ...(artifacts.snapshotText && input.action !== 'tab_list' && input.action !== 'tab_close'
          ? { snapshotPreview: artifacts.snapshotText.slice(0, 3500) }
          : {}),
        stdout: stdout.trim().slice(0, 4000),
        ...(stderr?.trim() ? { stderr: stderr.trim().slice(0, 800) } : {}),
      }),
      browserState,
    };
  } catch (err: any) {
    const errMsg = String(err?.stderr || err?.message || 'Playwright execution error').slice(0, 600);
    session.error = errMsg;
    session.updatedAt = Date.now();
    return {
      ok: false,
      content: `Playwright action "${input.action}" failed: ${errMsg}`,
      browserState: getPlaywrightBrowserState(input.runId) || undefined,
    };
  }
}

export async function cleanupPlaywrightRun(runId: string): Promise<void> {
  const session = sessions.get(runId);
  if (!session) return;
  try {
    await runCliCommand(session, ['close'], 5000).catch(() => {});
  } catch {}
  try {
    fs.rmSync(session.tempDir, { recursive: true, force: true });
  } catch {}
  sessions.delete(runId);

  if (sessions.size === 0) {
    const cliBin = path.join(process.cwd(), 'node_modules', '.bin', 'playwright-cli');
    if (sharedDashboard.proc && !sharedDashboard.proc.killed) {
      try {
        sharedDashboard.proc.kill('SIGTERM');
      } catch {}
    }
    if (fs.existsSync(cliBin)) {
      await execFileAsync(cliBin, ['show', '--kill'], { timeout: 3000 }).catch(() => {});
    }
    sharedDashboard.port = null;
    sharedDashboard.proc = null;
    sharedDashboard.ready = false;
  }
}
