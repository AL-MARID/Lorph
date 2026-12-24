import os from 'node:os';
import path from 'node:path';
import type { AgentApprovalMode, ToolRiskTier, WorkspaceInfo } from '../../src/types';
import { getSandboxMutationBlockReasonSync, isUnsandboxedRuntimeSync } from './executionService';

export interface PolicyEvaluationResult {
  allowed: boolean;
  requiresApproval: boolean;
  effectiveRiskTier: ToolRiskTier;
  reason: string;
  targetPaths: string[];
  elevatedCommand?: string;
}

const DESTRUCTIVE_SHELL_PATTERNS: Array<[RegExp, string]> = [
  [/\brm\s+-[a-zA-Z]*[rf][a-zA-Z]*\s+\/(?:\s|$|\*)/i, 'Destructive root filesystem deletion blocked'],
  [/\bmkfs(?:\.[a-z0-9]+)?\b/i, 'Filesystem formatting (mkfs) blocked'],
  [/\bdd\s+if=.*?\bof=\/dev\//i, 'Raw block device write (dd) blocked'],
  [/:\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:/, 'Fork bomb pattern blocked'],
  [/\b(?:shutdown|reboot|poweroff|halt|init\s+0)\b/i, 'Host power control command blocked'],
  [/\bcurl\b[^|]*\|\s*(?:sh|bash|zsh)\b|\bwget\b[^|]*\|\s*(?:sh|bash|zsh)\b/i, 'Piped remote script execution (curl|sh) blocked'],
  [/>\s*\/etc\/(?:passwd|shadow|sudoers|hosts)/i, 'System file overwrite blocked'],
];

const DELETE_OR_DESTRUCTIVE_CMD_RE =
  /(?:^|[\s;|&`(])(?:rm|rmdir|unlink|shred|srm|wipe|truncate)\b|\bfind\b[^;|&]*\s-delete\b|\bgit\s+(?:clean|reset\s+--hard|branch\s+-D)\b/i;

const SENSITIVE_PATH_SEGMENT_RE =
  /(?:^|\/)(?:\.ssh(?:\/|$)|\.gnupg(?:\/|$)|\.docker(?:\/|$)|\.kube(?:\/|$)|id_(?:rsa|dsa|ed25519|ecdsa)(?:\.pub)?$|\.git-credentials$|\.netrc$|\.npmrc$|\.pypirc$|lorph\.db(?:-wal|-shm|-journal)?$|master\.key$|\.env(?:\.(?!example$|sample$|template$)[A-Za-z0-9_.-]+)?$)/i;

const SENSITIVE_SYSTEM_FILE_RE = /^\/etc\/(?:shadow|gshadow|sudoers)(?:$|\/)/i;

const SENSITIVE_CMD_RE =
  /(?:(?:^|[\s;|&"'`])(?:~|\$HOME|\/home\/[^/\s]+|\/root)?\/?\.(?:ssh|gnupg|docker|kube)\/|(?:^|[\s;|&"'`])id_(?:rsa|dsa|ed25519|ecdsa)(?:\s|$|['"`])|(?:^|[\s/'"`])\.(?:git-credentials|netrc|npmrc|pypirc)(?:\s|$|['"`])|\/etc\/(?:shadow|gshadow|sudoers)\b|(?:^|[\s/'"`])lorph\.db(?:-wal|-shm|-journal)?(?:\s|$|['"`])|(?:^|[\s/'"`])master\.key(?:\s|$|['"`])|(?:^|[\s/'"`])\.env(?:\.(?!example\b|sample\b|template\b)[A-Za-z0-9_.-]+)?(?:\s|$|['"`]))/i;

function isSensitivePathTarget(rawPath: string, workspace: WorkspaceInfo | null): boolean {
  const trimmed = String(rawPath || '').trim();
  if (!trimmed) return false;
  const normalized = normalizeInputPath(trimmed, workspace).replace(/\\/g, '/');
  if (SENSITIVE_SYSTEM_FILE_RE.test(normalized)) return true;
  if (SENSITIVE_PATH_SEGMENT_RE.test(normalized)) return true;
  return false;
}

const SAFE_READONLY_COMMAND_PREFIXES =
  /^(?:ls|ll|la|pwd|whoami|id|uname|which|whereis|type|find|fd|rg|grep|ag|ack|head|tail|wc|stat|file|tree|du|df|cat|echo|printf|env|printenv|jq|sort|uniq|diff|basename|dirname|realpath|readlink)\b/i;

const SAFE_DEV_AND_TEST_COMMAND_PREFIXES =
  /^(?:git\s+(?:status|diff|log|branch|show|rev-parse|remote|tag|ls-files|grep)\b|node\s+(?:-v|--version|--check)\b|(?:npm|pnpm|yarn|bun)\s+(?:test|run|lint|build|typecheck|check|vitest|tsc|-v|--version)\b|npx\s+(?:vitest|tsc|eslint|prettier|tsx)\b|vitest\b|tsc\b|eslint\b|pytest\b|python3?\s+(?:-V|--version|-m\s+(?:pytest|unittest|py_compile))\b|cargo\s+(?:check|test|build|clippy)\b|go\s+(?:test|vet|version|build)\b|make\s+(?:test|check|build)\b)/i;

const SHELL_UNSAFE_CONSTRUCT_RE = /(?:>>?|<<|\$\(|`|\|\s*(?:sh|bash|zsh|dash|tee)\b|\bsudo\b|\brm\b|\bmv\b|\bchmod\b|\bchown\b|\bkill\b|\bpkill\b)/i;

function splitSimpleCommandSegments(cmd: string): string[] | null {
  if (!cmd || !cmd.trim()) return null;
  if (SHELL_UNSAFE_CONSTRUCT_RE.test(cmd)) return null;
  const rawSegments = cmd.split(/(?:&&|\|\||;|\|)/);
  const cleaned: string[] = [];
  for (const raw of rawSegments) {
    let seg = raw.trim();
    if (!seg) return null;
    // Strip harmless leading VAR=val env assignments or cd <non-root> prefixes
    seg = seg.replace(/^(?:[A-Z_][A-Z0-9_]*=(?:"[^"]*"|'[^']*'|[^\s]+)\s+)+/, '').trim();
    if (!seg) continue;
    if (/^cd\s+[^\s;|&]+$/i.test(seg)) continue;
    cleaned.push(seg);
  }
  return cleaned.length > 0 ? cleaned : null;
}

const NETWORK_OR_MUTATION_CMD_RE =
  /\b(?:curl|wget|nc|ncat|netcat|ssh|scp|sftp|rsync|ftp|telnet|nmap|masscan|apt|apt-get|dpkg|yum|dnf|pacman|pip|pip3|npm\s+install|pnpm\s+(?:add|install)|yarn\s+add|git\s+(?:push|pull|fetch|clone|checkout|reset|clean|commit|merge|rebase)|systemctl|service|docker|podman|mount|umount|fdisk|parted|useradd|userdel|usermod|passwd)\b/i;

export function isSafeReadOnlyHostCommand(cmd: string): boolean {
  if (SENSITIVE_CMD_RE.test(cmd) || NETWORK_OR_MUTATION_CMD_RE.test(cmd)) return false;
  for (const [pattern] of DESTRUCTIVE_SHELL_PATTERNS) {
    if (pattern.test(cmd)) return false;
  }
  const segments = splitSimpleCommandSegments(cmd);
  if (!segments) return false;
  return segments.every(
    (seg) => SAFE_READONLY_COMMAND_PREFIXES.test(seg) || /^git\s+(?:status|diff|log|branch|show|rev-parse|ls-files)\b/i.test(seg)
  );
}

export function isSafeSmartWorkspaceCommand(cmd: string): boolean {
  if (SENSITIVE_CMD_RE.test(cmd) || NETWORK_OR_MUTATION_CMD_RE.test(cmd)) return false;
  for (const [pattern] of DESTRUCTIVE_SHELL_PATTERNS) {
    if (pattern.test(cmd)) return false;
  }
  const segments = splitSimpleCommandSegments(cmd);
  if (!segments) return false;
  return segments.every(
    (seg) => SAFE_READONLY_COMMAND_PREFIXES.test(seg) || SAFE_DEV_AND_TEST_COMMAND_PREFIXES.test(seg)
  );
}

const PROTECTED_SYSTEM_PATHS = [
  '/bin',
  '/boot',
  '/dev',
  '/etc',
  '/lib',
  '/lib64',
  '/proc',
  '/root',
  '/run',
  '/sbin',
  '/sys',
  '/usr',
];

function normalizeInputPath(rawPath: string, workspace: WorkspaceInfo | null): string {
  const trimmed = rawPath.trim();
  const expanded =
    trimmed === '~'
      ? os.homedir()
      : trimmed.startsWith('~/')
      ? path.join(os.homedir(), trimmed.slice(2))
      : trimmed;
  if (path.isAbsolute(expanded)) return path.resolve(expanded);
  if (workspace?.rootPath) return path.resolve(workspace.rootPath, expanded);
  return path.resolve(os.homedir(), expanded);
}

function isInsideAnyWorkspace(absPath: string, workspaces: WorkspaceInfo[]): WorkspaceInfo | null {
  for (const ws of workspaces) {
    if (!ws.rootPath) continue;
    const root = path.resolve(ws.rootPath);
    if (ws.entryType === 'file') {
      if (absPath === root) return ws;
    } else if (absPath === root || absPath.startsWith(root + path.sep)) {
      return ws;
    }
  }
  return null;
}

function isProtectedSystemWriteTarget(absPath: string): boolean {
  if (absPath === '/') return true;
  return PROTECTED_SYSTEM_PATHS.some((p) => absPath === p || absPath.startsWith(`${p}/`));
}

function isPathInApprovedScope(
  absTarget: string,
  approvedPaths: string[] | undefined,
  workspace: WorkspaceInfo | null
): boolean {
  if (!absTarget || !approvedPaths || approvedPaths.length === 0) return false;
  const resolvedTarget = path.resolve(absTarget);
  for (const rawApproved of approvedPaths) {
    if (!rawApproved || !rawApproved.trim()) continue;
    const absApproved = normalizeInputPath(rawApproved, workspace);
    if (absApproved === '/' || absApproved === path.resolve(os.homedir())) continue;
    if (resolvedTarget === absApproved || resolvedTarget.startsWith(absApproved + path.sep)) {
      return true;
    }
  }
  return false;
}

export const PLAYWRIGHT_READ_VIEW_ACTIONS = new Set([
  'open',
  'goto',
  'snapshot',
  'screenshot',
  'scroll',
  'close',
  'register_preview',
  'tab_list',
  'go_back',
  'go_forward',
  'reload',
  'find',
]);

export const PLAYWRIGHT_INTERACTIVE_ACTIONS = new Set([
  'click',
  'type',
  'fill',
  'press',
  'select',
  'check',
  'uncheck',
  'tab_new',
  'tab_select',
  'tab_close',
]);

const HIGH_IMPACT_BROWSER_ACTION_RE =
  /\b(?:pay|payment|checkout|purchase|buy\s+now|place\s+order|confirm\s+order|transfer\s+funds|wire\s+transfer|delete\s+account|delete\s+repository|delete\s+permanently|remove\s+permanently|drop\s+table|publish\s+public|post\s+public|send\s+(?:email|message|money)|change\s+password|reset\s+password|revoke\s+access|grant\s+admin|permissions?\s+change|disable\s+2fa|two[- ]factor|api\s+key\s+delete|billing\s+confirm)\b/i;

export function isHighImpactBrowserAction(args: Record<string, any>): string | null {
  const action = String(args?.action || '').trim().toLowerCase();
  if (!['click', 'press', 'type', 'fill', 'select'].includes(action)) return null;
  const fields =
    action === 'fill' || action === 'type'
      ? [args?.label, args?.refLabel, args?.description, args?.url]
      : [args?.label, args?.refLabel, args?.description, args?.text, args?.value, args?.url];
  const hay = fields.filter((v) => typeof v === 'string' && v.trim()).join(' ');
  const m = hay.match(HIGH_IMPACT_BROWSER_ACTION_RE);
  return m ? m[0] : null;
}

export class PolicyEngine {
  public evaluateToolCall(input: {
    toolName: string;
    args: Record<string, any>;
    riskTier: ToolRiskTier;
    approvalMode: AgentApprovalMode;
    workspace: WorkspaceInfo | null;
    selectedWorkspaces?: WorkspaceInfo[];
    approvedPaths?: string[];
    rememberedRunAutoApprove?: boolean;
    browserReadViewApproved?: boolean;
    browserAutonomousMode?: boolean;
    executionAvailable?: boolean;
  }): PolicyEvaluationResult {
    const {
      toolName,
      args,
      riskTier,
      approvalMode,
      workspace,
      approvedPaths = [],
      rememberedRunAutoApprove = false,
      browserReadViewApproved = false,
      browserAutonomousMode = false,
      executionAvailable,
    } = input;
    const authorizedWorkspaces = [
      ...(workspace ? [workspace] : []),
      ...(input.selectedWorkspaces || []).filter((w) => w.id !== workspace?.id),
    ];

    const targetPaths: string[] = [];
    if (typeof args?.path === 'string' && args.path.trim()) targetPaths.push(args.path.trim());
    if (typeof args?.dirPath === 'string' && args.dirPath.trim()) targetPaths.push(args.dirPath.trim());
    if (typeof args?.rootPath === 'string' && args.rootPath.trim()) targetPaths.push(args.rootPath.trim());
    if (typeof args?.subPath === 'string' && args.subPath.trim() && args.subPath.trim() !== '.') {
      targetPaths.push(args.subPath.trim());
    }
    if (typeof args?.cwd === 'string' && args.cwd.trim()) targetPaths.push(args.cwd.trim());

    // Hard security invariant: check actual path targets and shell commands (never file contents or search queries)
    const isCommandTool =
      toolName === 'exec_command' ||
      toolName === 'exec_elevated_command' ||
      toolName === 'run_skill_script' ||
      riskTier === 'command_exec' ||
      riskTier === 'elevated_exec';
    const commandStr = typeof args?.command === 'string' ? args.command : '';

    if (
      targetPaths.some((p) => isSensitivePathTarget(p, workspace)) ||
      (isCommandTool && SENSITIVE_CMD_RE.test(commandStr))
    ) {
      return {
        allowed: false,
        requiresApproval: false,
        effectiveRiskTier: riskTier,
        reason: 'POLICY_BLOCKED: Direct access to sensitive credential files (.ssh, .env secrets, master.key, shadow, or lorph.db) is prohibited.',
        targetPaths,
      };
    }

    // Tier 1: Read-only inspection tools work with OR without an active workspace (governed by OS permissions)
    if (riskTier === 'read_only') {
      return {
        allowed: true,
        requiresApproval: false,
        effectiveRiskTier: 'read_only',
        reason: 'Tier 1 read-only filesystem/inspection operation permitted per OS permissions.',
        targetPaths,
      };
    }

    const MUTATING_OR_EXEC_TOOL_NAMES = new Set([
      'fs_write_file',
      'fs_mkdir',
      'fs_delete',
      'workspace_write_file',
      'workspace_edit_file',
      'workspace_apply_patch',
      'workspace_rollback',
      'exec_command',
      'exec_elevated_command',
      'run_skill_script',
    ]);
    const isMutatingOrExec =
      riskTier === 'workspace_write' ||
      riskTier === 'external_write' ||
      riskTier === 'command_exec' ||
      riskTier === 'elevated_exec' ||
      MUTATING_OR_EXEC_TOOL_NAMES.has(toolName) ||
      isCommandTool;

    const isUnsandboxedMode = executionAvailable === false || isUnsandboxedRuntimeSync();

    if (isMutatingOrExec) {
      const hardBlockReason = getSandboxMutationBlockReasonSync();
      if (hardBlockReason) {
        return {
          allowed: false,
          requiresApproval: false,
          effectiveRiskTier: riskTier,
          reason: `SANDBOX_BLOCKED: Tool "${toolName}" is blocked in this runtime environment. ${hardBlockReason}`,
          targetPaths,
        };
      }
    }

    // Tier 4: Explicit elevated execution tool — ALWAYS requires single-command approval + OS auth
    if (riskTier === 'elevated_exec' || toolName === 'exec_elevated_command') {
      const cmd = String(args?.command || '').trim();
      for (const [pattern, msg] of DESTRUCTIVE_SHELL_PATTERNS) {
        if (pattern.test(cmd)) {
          return {
            allowed: false,
            requiresApproval: false,
            effectiveRiskTier: 'elevated_exec',
            reason: `POLICY_BLOCKED: ${msg}`,
            targetPaths,
          };
        }
      }
      return {
        allowed: true,
        requiresApproval: true,
        effectiveRiskTier: 'elevated_exec',
        reason: `Tier 4 privileged command requires explicit single-command approval and OS authentication (pkexec). Reason: ${args?.reason || 'Elevated OS operation'}`,
        targetPaths,
        elevatedCommand: cmd,
      };
    }

    // Explicit deletion tool: ALWAYS requires explicit user confirmation regardless of mode or approval memory
    if (toolName === 'fs_delete') {
      const rawTarget = String(args?.path || '').trim();
      const absTarget = rawTarget ? normalizeInputPath(rawTarget, workspace) : '';
      if (absTarget && isProtectedSystemWriteTarget(absTarget)) {
        return {
          allowed: false,
          requiresApproval: false,
          effectiveRiskTier: 'external_write',
          reason: `POLICY_BLOCKED: Deleting protected system path "${absTarget}" is prohibited.`,
          targetPaths: absTarget ? [absTarget] : targetPaths,
        };
      }
      const containingWs = absTarget ? isInsideAnyWorkspace(absTarget, authorizedWorkspaces) : null;
      if (containingWs?.readOnly) {
        return {
          allowed: false,
          requiresApproval: false,
          effectiveRiskTier: 'workspace_write',
          reason: `POLICY_BLOCKED: Workspace "${containingWs.name}" is marked read-only.`,
          targetPaths: [absTarget],
        };
      }
      return {
        allowed: true,
        requiresApproval: true,
        effectiveRiskTier: containingWs ? 'workspace_write' : 'external_write',
        reason: `Destructive delete operation requires explicit user confirmation before removing: ${absTarget || rawTarget}`,
        targetPaths: absTarget ? [absTarget] : targetPaths,
      };
    }

    // Tier 3: External filesystem writes / directory creation (or writes when no workspace is selected)
    if (
      riskTier === 'external_write' ||
      toolName === 'fs_write_file' ||
      toolName === 'fs_mkdir'
    ) {
      const rawTarget = String(args?.path || '').trim();
      const absTarget = rawTarget ? normalizeInputPath(rawTarget, workspace) : '';
      if (absTarget && isProtectedSystemWriteTarget(absTarget)) {
        return {
          allowed: false,
          requiresApproval: false,
          effectiveRiskTier: 'external_write',
          reason: `POLICY_BLOCKED: Direct modification of protected system directory "${absTarget}" requires Tier 4 privileged elevation or is prohibited.`,
          targetPaths: absTarget ? [absTarget] : targetPaths,
        };
      }

      const containingWs = absTarget ? isInsideAnyWorkspace(absTarget, authorizedWorkspaces) : null;
      if (containingWs) {
        if (containingWs.readOnly) {
          return {
            allowed: false,
            requiresApproval: false,
            effectiveRiskTier: 'workspace_write',
            reason: `POLICY_BLOCKED: Workspace "${containingWs.name}" is marked read-only.`,
            targetPaths: [absTarget],
          };
        }
        const pathApproved =
          rememberedRunAutoApprove || isPathInApprovedScope(absTarget, approvedPaths, workspace);
        return {
          allowed: true,
          requiresApproval: approvalMode === 'strict' && !pathApproved,
          effectiveRiskTier: 'workspace_write',
          reason:
            approvalMode === 'strict' && !pathApproved
              ? 'File modification inside workspace requires approval in strict mode.'
              : `Workspace edit auto-approved under ${approvalMode} mode.`,
          targetPaths: [absTarget],
        };
      }

      // Target is outside authorized workspace(s): auto-approved only if this path/folder was already approved in the current run
      const externalAlreadyApproved = Boolean(
        absTarget && isPathInApprovedScope(absTarget, approvedPaths, workspace)
      );
      return {
        allowed: true,
        requiresApproval: !externalAlreadyApproved,
        effectiveRiskTier: 'external_write',
        reason: externalAlreadyApproved
          ? `External path previously approved for this run: ${absTarget}`
          : `Tier 3 external write outside active workspace requires explicit approval for: ${absTarget || rawTarget}`,
        targetPaths: absTarget ? [absTarget] : targetPaths,
      };
    }

    // Tier 2: Workspace-scoped write tools (requires authorized workspace when using relative workspace paths)
    if (riskTier === 'workspace_write') {
      if (!workspace) {
        const rawWsTarget = String(args?.path || '').trim();
        if (toolName === 'workspace_edit_file' && rawWsTarget && path.isAbsolute(rawWsTarget)) {
          const absTarget = path.resolve(rawWsTarget);
          const alreadyApproved =
            rememberedRunAutoApprove ||
            isPathInApprovedScope(absTarget, approvedPaths, null);
          return {
            allowed: true,
            requiresApproval: approvalMode === 'strict' ? !alreadyApproved : approvalMode === 'smart' ? !alreadyApproved : false,
            effectiveRiskTier: 'external_write',
            reason: alreadyApproved
              ? `Auto-fallback to external surgical edit (previously approved): ${absTarget}`
              : `No active workspace: auto-fallback surgical edit on ${absTarget} requires external write approval.`,
            targetPaths: [absTarget],
          };
        }
        return {
          allowed: false,
          requiresApproval: false,
          effectiveRiskTier: 'workspace_write',
          reason: 'POLICY_BLOCKED: No active workspace selected for workspace_* edit. Use fs_mkdir / fs_write_file with an explicit target path instead.',
          targetPaths,
        };
      }
      if (workspace.readOnly) {
        return {
          allowed: false,
          requiresApproval: false,
          effectiveRiskTier: 'workspace_write',
          reason: `POLICY_BLOCKED: Workspace "${workspace.name}" is marked read-only.`,
          targetPaths,
        };
      }
      const rawWsTarget = String(args?.path || '').trim();
      const absWsTarget = rawWsTarget ? normalizeInputPath(rawWsTarget, workspace) : '';
      const pathRemembered =
        rememberedRunAutoApprove ||
        (absWsTarget ? isPathInApprovedScope(absWsTarget, approvedPaths, workspace) : false);
      if (approvalMode === 'strict' && !pathRemembered) {
        return {
          allowed: true,
          requiresApproval: true,
          effectiveRiskTier: 'workspace_write',
          reason: 'File modification requires approval in strict mode.',
          targetPaths,
        };
      }
      return {
        allowed: true,
        requiresApproval: false,
        effectiveRiskTier: 'workspace_write',
        reason: `Workspace edit auto-approved under ${approvalMode} mode.`,
        targetPaths,
      };
    }

    // Tier 2/3 Shell Command execution (`exec_command` or skill script)
    if (toolName === 'exec_command' || riskTier === 'command_exec') {
      const cmd = String(args?.command || '');
      for (const [pattern, msg] of DESTRUCTIVE_SHELL_PATTERNS) {
        if (pattern.test(cmd)) {
          return {
            allowed: false,
            requiresApproval: false,
            effectiveRiskTier: 'command_exec',
            reason: `POLICY_BLOCKED: ${msg}`,
            targetPaths,
          };
        }
      }

      // Detect bare `sudo` inside exec_command -> promote to Tier 4 elevated_exec policy guidance
      if (/^\s*sudo\b/i.test(cmd) || /[;&|]\s*sudo\b/i.test(cmd)) {
        return {
          allowed: false,
          requiresApproval: false,
          effectiveRiskTier: 'elevated_exec',
          reason:
            'POLICY_BLOCKED: Do not run raw `sudo` inside sandboxed exec_command. Use the dedicated `exec_elevated_command` tool (Tier 4) with an explicit reason so LORPH requests single-command approval and OS authentication.',
          targetPaths,
        };
      }

      if (workspace?.readOnly) {
        return {
          allowed: false,
          requiresApproval: false,
          effectiveRiskTier: 'command_exec',
          reason: `POLICY_BLOCKED: Command execution is disabled inside read-only workspace "${workspace.name}".`,
          targetPaths,
        };
      }

      const explicitCwd = typeof args?.cwd === 'string' && args.cwd.trim()
        ? normalizeInputPath(args.cwd, workspace)
        : workspace?.rootPath || os.homedir();
      const insideWs = isInsideAnyWorkspace(explicitCwd, authorizedWorkspaces);
      const isExternalCwd = !insideWs;
      const cwdRemembered = isPathInApprovedScope(explicitCwd, approvedPaths, workspace);
      const allowNet = Boolean(args?.allowNetwork);

      if (!workspace && !args?.cwd) {
        // Safe host read-only inspection commands in autonomous/smart mode do not need nagging confirmation
        if ((approvalMode === 'autonomous' || approvalMode === 'smart') && isSafeReadOnlyHostCommand(cmd)) {
          return {
            allowed: true,
            requiresApproval: false,
            effectiveRiskTier: 'command_exec',
            reason: `Read-only inspection command auto-approved under ${approvalMode} mode.`,
            targetPaths: [explicitCwd],
          };
        }
        return {
          allowed: true,
          requiresApproval: true,
          effectiveRiskTier: 'external_write',
          reason: 'Terminal command outside any workspace requires explicit user approval.',
          targetPaths: [explicitCwd],
        };
      }

      if (isExternalCwd) {
        if (
          (approvalMode === 'autonomous' || approvalMode === 'smart') &&
          !isProtectedSystemWriteTarget(explicitCwd) &&
          isSafeReadOnlyHostCommand(cmd)
        ) {
          return {
            allowed: true,
            requiresApproval: false,
            effectiveRiskTier: 'command_exec',
            reason: `Read-only inspection command auto-approved under ${approvalMode} mode.`,
            targetPaths: [explicitCwd],
          };
        }
        if (cwdRemembered && approvalMode === 'autonomous') {
          return {
            allowed: true,
            requiresApproval: false,
            effectiveRiskTier: 'external_write',
            reason: `Sandboxed command in previously approved external directory "${explicitCwd}".`,
            targetPaths: [explicitCwd],
          };
        }
        return {
          allowed: true,
          requiresApproval: true,
          effectiveRiskTier: 'external_write',
          reason: `Command working directory "${explicitCwd}" is outside active workspace and requires explicit approval.`,
          targetPaths: [explicitCwd],
        };
      }

      // Destructive delete commands ALWAYS require explicit user confirmation even in autonomous/smart mode
      if (DELETE_OR_DESTRUCTIVE_CMD_RE.test(cmd)) {
        return {
          allowed: true,
          requiresApproval: true,
          effectiveRiskTier: isExternalCwd ? 'external_write' : 'command_exec',
          reason: 'Destructive delete command requires explicit user confirmation before removing files or history.',
          targetPaths: targetPaths.length > 0 ? targetPaths : [explicitCwd],
        };
      }

      // In unsandboxed root/no-bwrap mode, ALL shell commands require explicit user confirmation (never silent auto-approve)
      if (isUnsandboxedMode) {
        return {
          allowed: true,
          requiresApproval: true,
          effectiveRiskTier: isExternalCwd ? 'external_write' : 'command_exec',
          reason: 'Supervised root/no-bwrap mode requires explicit user confirmation before executing shell commands.',
          targetPaths: targetPaths.length > 0 ? targetPaths : [explicitCwd],
        };
      }

      // Inside authorized workspace & sandbox:
      if (approvalMode === 'autonomous') {
        const isNetworkShellCmd =
          allowNet ||
          /\b(?:curl|wget|nc|ncat|netcat|ssh|scp|sftp|rsync|ftp|telnet|nmap|masscan|git\s+(?:push|pull|fetch|clone))\b/i.test(
            cmd
          );
        if (isNetworkShellCmd) {
          return {
            allowed: true,
            requiresApproval: true,
            effectiveRiskTier: 'command_exec',
            reason: 'Network-enabled shell command requires user approval even under autonomous mode.',
            targetPaths: targetPaths.length > 0 ? targetPaths : [explicitCwd],
          };
        }
        return {
          allowed: true,
          requiresApproval: false,
          effectiveRiskTier: 'command_exec',
          reason: 'Auto-approved inside sandboxed workspace under autonomous mode.',
          targetPaths: targetPaths.length > 0 ? targetPaths : [explicitCwd],
        };
      }

      if (approvalMode === 'smart') {
        if ((rememberedRunAutoApprove && !allowNet && !NETWORK_OR_MUTATION_CMD_RE.test(cmd)) || isSafeSmartWorkspaceCommand(cmd)) {
          return {
            allowed: true,
            requiresApproval: false,
            effectiveRiskTier: 'command_exec',
            reason: 'Safe workspace inspection/build/test command auto-approved under smart mode.',
            targetPaths: targetPaths.length > 0 ? targetPaths : [explicitCwd],
          };
        }
        return {
          allowed: true,
          requiresApproval: true,
          effectiveRiskTier: 'command_exec',
          reason: 'Mutating or networked shell command requires approval under smart mode.',
          targetPaths: targetPaths.length > 0 ? targetPaths : [explicitCwd],
        };
      }

      // Strict mode: honor explicit run-level approval memory when safe inside workspace
      if (rememberedRunAutoApprove && isSafeSmartWorkspaceCommand(cmd)) {
        return {
          allowed: true,
          requiresApproval: false,
          effectiveRiskTier: 'command_exec',
          reason: 'Workspace test/inspection command auto-approved via run approval memory.',
          targetPaths: targetPaths.length > 0 ? targetPaths : [explicitCwd],
        };
      }

      return {
        allowed: true,
        requiresApproval: true,
        effectiveRiskTier: 'command_exec',
        reason: `Terminal execution requires user approval under ${approvalMode} mode.`,
        targetPaths: targetPaths.length > 0 ? targetPaths : [explicitCwd],
      };
    }

    // Scoped browser approvals:
    // - When browserAutonomousMode is OFF (default): one run-scoped approval covers routine read/view actions;
    //   interactive/mutating actions stay separately gated.
    // - When browserAutonomousMode is ON (explicitly enabled by user for this run): routine browser navigation,
    //   tabs, snapshot, screenshot, scroll, click, type, fill, press, select, check, uncheck execute autonomously
    //   WITHOUT expanding to MCP, files, or shell commands.
    // - High-impact irreversible actions (payment, purchase, permanent delete, publish, send, security/password)
    //   ALWAYS require explicit user confirmation regardless of mode.
    if (toolName === 'playwright_browser') {
      const action = String(args?.action || '').trim().toLowerCase();
      const highImpactMatch = isHighImpactBrowserAction(args || {});
      if (highImpactMatch) {
        return {
          allowed: true,
          requiresApproval: true,
          effectiveRiskTier: 'external_network',
          reason: `High-impact browser action detected ("${highImpactMatch}"). Explicit confirmation is always required for payments, purchases, deletions, publishing, sending messages, or security changes.`,
          targetPaths,
        };
      }
      if (PLAYWRIGHT_READ_VIEW_ACTIONS.has(action)) {
        if (action === 'close' || action === 'register_preview' || action === 'tab_list') {
          return {
            allowed: true,
            requiresApproval: false,
            effectiveRiskTier: 'external_network',
            reason: `Safe browser session action "${action}" allowed.`,
            targetPaths,
          };
        }
        const covered =
          browserAutonomousMode ||
          browserReadViewApproved ||
          rememberedRunAutoApprove ||
          (!isUnsandboxedMode && approvalMode === 'autonomous');
        return {
          allowed: true,
          requiresApproval: !covered,
          effectiveRiskTier: 'external_network',
          reason: browserAutonomousMode
            ? `Browser view action "${action}" auto-approved under Browser Autonomous Mode (browser-only).`
            : covered
            ? `Browser view action "${action}" auto-approved under this run's browser viewing approval.`
            : `Approve browser viewing for this run? This covers open, goto, snapshot, screenshot, scroll, tab_list, back/forward/reload, find, and close. Interactive actions still require separate approval unless Browser Autonomous Mode is enabled.`,
          targetPaths,
        };
      }

      const allowInteractiveAuto =
        browserAutonomousMode || (!isUnsandboxedMode && approvalMode === 'autonomous');
      return {
        allowed: true,
        requiresApproval: !allowInteractiveAuto,
        effectiveRiskTier: 'external_network',
        reason: browserAutonomousMode
          ? `Interactive browser action "${action}" auto-approved under Browser Autonomous Mode (browser-only; high-impact actions still gated).`
          : allowInteractiveAuto
          ? `Interactive browser action "${action}" auto-approved under autonomous mode.`
          : `Interactive browser action "${action}" can modify page state or submit data and requires explicit approval (enable Browser Autonomous Mode to automate routine browser steps).`,
        targetPaths,
      };
    }

    // external_network (web_deep_research, web_search_and_read, MCP http tools)
    if (toolName === 'web_deep_research' || toolName === 'web_search_and_read') {
      return {
        allowed: true,
        requiresApproval: approvalMode === 'strict' && !rememberedRunAutoApprove,
        effectiveRiskTier: 'external_network',
        reason:
          approvalMode === 'strict' && !rememberedRunAutoApprove
            ? 'Web search/research requires approval in strict mode.'
            : 'Read-only web research allowed.',
        targetPaths,
      };
    }

    return {
      allowed: true,
      requiresApproval: isUnsandboxedMode ? true : approvalMode !== 'autonomous' && !rememberedRunAutoApprove,
      effectiveRiskTier: riskTier,
      reason: isUnsandboxedMode
        ? `Supervised root/no-bwrap mode requires explicit approval for "${toolName}".`
        : approvalMode === 'autonomous' || rememberedRunAutoApprove
        ? `Tool "${toolName}" auto-approved.`
        : 'External tool/script execution gated by policy.',
      targetPaths,
    };
  }
}

export const policyEngine = new PolicyEngine();
