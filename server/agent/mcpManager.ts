import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { Client, StreamableHTTPClientTransport, SSEClientTransport } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { storageDb } from '../storageDb';
import { secretVault } from '../security/secretVault';
import { resolveAndValidateUrlDns, validateUrlSyntaxWithPolicy } from '../security/urlGuard';
import type { DynamicToolProvider, RegisteredTool } from './toolRegistry';
import type { McpServerItem, ToolRiskTier } from '../../src/types';

interface ConnectedMcpClient {
  server: McpServerItem;
  client: Client;
  transport: any;
  discoveredTools: Array<{
    name: string;
    namespacedName: string;
    description: string;
    inputSchema: Record<string, any>;
  }>;
}

const DISALLOWED_COMMAND_CHARS_RE = /[;&|`$<>()\n\r\0]/;

function sanitizeSlug(input: string): string {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 40) || 'tool';
}

function buildSafeStdioEnv(allowedKeys: string[]): Record<string, string> {
  const env: Record<string, string> = {
    PATH: process.env.PATH || '/usr/local/bin:/usr/bin:/bin',
    LANG: process.env.LANG || 'C.UTF-8',
    HOME: process.env.HOME || '/tmp',
  };
  for (const key of allowedKeys) {
    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;
    if (/^LORPH_(?:MASTER_KEY|SESSION_SECRET)/i.test(key)) continue;
    const val = process.env[key];
    if (typeof val === 'string' && val.length > 0) {
      env[key] = val;
    }
  }
  return env;
}

function mapPermissionToRiskTier(tier: McpServerItem['permissionTier']): ToolRiskTier {
  if (tier === 'read_only') return 'read_only';
  if (tier === 'workspace_write') return 'workspace_write';
  return 'external_network';
}

export function resolveMcpToolRiskTier(
  server: McpServerItem,
  _toolName: string
): ToolRiskTier {
  return mapPermissionToRiskTier(server.permissionTier);
}

export class McpManager implements DynamicToolProvider {
  public readonly id = 'mcp';
  private activeConnections = new Map<string, ConnectedMcpClient>();

  private mapRow(row: any): McpServerItem {
    let args: string[] = [];
    let envKeys: string[] = [];
    let tools: McpServerItem['tools'] = [];
    try {
      args = JSON.parse(row.args_json || '[]');
    } catch {}
    try {
      envKeys = JSON.parse(row.env_keys_json || '[]');
    } catch {}
    try {
      tools = JSON.parse(row.tools_json || '[]');
    } catch {}
    return {
      id: String(row.id),
      name: String(row.name),
      transport: row.transport === 'http' ? 'http' : 'stdio',
      ...(row.command ? { command: String(row.command) } : {}),
      args,
      envKeys,
      ...(row.url ? { url: String(row.url) } : {}),
      permissionTier: (row.permission_tier as McpServerItem['permissionTier']) || 'read_only',
      isEnabled: Boolean(row.is_enabled),
      lastStatus: (row.last_status as McpServerItem['lastStatus']) || 'disconnected',
      ...(row.last_error ? { lastError: String(row.last_error) } : {}),
      tools,
    };
  }

  public listServers(): McpServerItem[] {
    const db = storageDb.getDatabase();
    const rows = db.prepare(`SELECT * FROM mcp_servers ORDER BY created_at DESC`).all() as any[];
    return rows.map((r) => this.mapRow(r));
  }

  public getServer(id: string): McpServerItem | null {
    const db = storageDb.getDatabase();
    const row = db.prepare(`SELECT * FROM mcp_servers WHERE id = ?`).get(id) as any;
    return row ? this.mapRow(row) : null;
  }

  public addServer(input: {
    name: string;
    transport: 'stdio' | 'http';
    command?: string;
    args?: string[];
    envKeys?: string[];
    url?: string;
    headers?: Record<string, string>;
    permissionTier?: 'read_only' | 'workspace_write' | 'elevated';
    isEnabled?: boolean;
  }): McpServerItem {
    const name = String(input.name || '').trim();
    if (!name) throw new Error('MCP server name is required');

    const id = `mcp_${sanitizeSlug(name)}_${randomUUID().slice(0, 6)}`;
    const now = Date.now();
    const permissionTier =
      input.permissionTier === 'workspace_write' || input.permissionTier === 'elevated'
        ? input.permissionTier
        : 'read_only';

    let cleanCommand = '';
    let cleanArgs: string[] = [];
    let cleanEnvKeys: string[] = [];
    let cleanUrl = '';
    let headersJson = '{}';

    if (input.transport === 'stdio') {
      cleanCommand = String(input.command || '').trim();
      if (!cleanCommand || DISALLOWED_COMMAND_CHARS_RE.test(cleanCommand)) {
        throw new Error('Invalid stdio command binary name');
      }
      cleanArgs = Array.isArray(input.args)
        ? input.args.map((a) => String(a)).slice(0, 32)
        : [];
      cleanEnvKeys = Array.isArray(input.envKeys)
        ? input.envKeys.map((k) => String(k).trim()).filter((k) => /^[A-Za-z_][A-Za-z0-9_]*$/.test(k))
        : [];
    } else {
      const check = validateUrlSyntaxWithPolicy(String(input.url || ''), {
        policy: 'local_inference',
        allowLoopback: true,
      });
      if (!check.ok || !check.normalized) {
        throw new Error(check.error || 'Invalid MCP HTTP URL');
      }
      cleanUrl = check.normalized;
      if (input.headers && typeof input.headers === 'object') {
        const cleanHeaders: Record<string, string> = {};
        for (const [k, v] of Object.entries(input.headers)) {
          const hk = String(k || '').trim();
          const hv = String(v ?? '').trim();
          if (hk && hv) {
            cleanHeaders[hk] = hv;
            secretVault.registerSensitiveValue(hv);
          }
        }
        headersJson = JSON.stringify(secretVault.encrypt(JSON.stringify(cleanHeaders)));
      }
    }

    const db = storageDb.getDatabase();
    db.prepare(
      `INSERT INTO mcp_servers (
        id, name, transport, command, args_json, env_keys_json, url, headers_json,
        permission_tier, is_enabled, last_status, last_error, tools_json, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'disconnected', '', '[]', ?, ?)`
    ).run(
      id,
      name,
      input.transport,
      cleanCommand,
      JSON.stringify(cleanArgs),
      JSON.stringify(cleanEnvKeys),
      cleanUrl,
      headersJson,
      permissionTier,
      input.isEnabled !== false ? 1 : 0,
      now,
      now
    );

    return this.getServer(id)!;
  }

  public async deleteServer(id: string): Promise<boolean> {
    await this.disconnectServer(id);
    const db = storageDb.getDatabase();
    const info = db.prepare(`DELETE FROM mcp_servers WHERE id = ?`).run(id);
    return info.changes > 0;
  }

  public async connectServer(id: string): Promise<McpServerItem> {
    const server = this.getServer(id);
    if (!server) throw new Error(`MCP server "${id}" not found`);

    await this.disconnectServer(id);

    const db = storageDb.getDatabase();
    const rawRow = db.prepare(`SELECT headers_json FROM mcp_servers WHERE id = ?`).get(id) as any;

    const client = new Client({ name: 'lorph-ai-agent', version: '1.0.0' });
    let transport: any;

    try {
      const runWithTimeout = async <T>(promise: Promise<T>, label: string, timeoutMs = 15_000): Promise<T> => {
        let timer: NodeJS.Timeout | undefined;
        try {
          return await Promise.race([
            promise,
            new Promise<T>((_resolve, reject) => {
              timer = setTimeout(() => reject(new Error(`${label} timed out after ${timeoutMs}ms`)), timeoutMs);
            }),
          ]);
        } finally {
          if (timer) clearTimeout(timer);
        }
      };

      if (server.transport === 'stdio') {
        if (!server.command) throw new Error('Missing stdio command');
        transport = new StdioClientTransport({
          command: server.command,
          args: server.args || [],
          env: buildSafeStdioEnv(server.envKeys || []),
        });
      } else {
        if (!server.url) throw new Error('Missing HTTP MCP URL');
        const check = validateUrlSyntaxWithPolicy(server.url, {
          policy: 'local_inference',
          allowLoopback: true,
        });
        if (!check.ok || !check.normalized) {
          throw new Error(check.error || 'Blocked MCP HTTP URL');
        }
        const dnsCheck = await resolveAndValidateUrlDns(check.normalized, {
          policy: 'local_inference',
          allowLoopback: true,
        });
        if (!dnsCheck.ok) {
          throw new Error(dnsCheck.error || 'Blocked MCP HTTP host IP');
        }
        let customHeaders: Record<string, string> = {};
        if (rawRow?.headers_json && rawRow.headers_json !== '{}') {
          try {
            const encryptedPayload = JSON.parse(String(rawRow.headers_json));
            const decrypted = secretVault.decrypt(encryptedPayload);
            customHeaders = JSON.parse(decrypted);
          } catch {}
        }
        const targetUrl = new URL(check.normalized);
        try {
          transport = new StreamableHTTPClientTransport(targetUrl, {
            requestInit: { headers: customHeaders },
          });
          await runWithTimeout(client.connect(transport), 'MCP StreamableHTTP connect');
        } catch (streamErr) {
          try { await client.close(); } catch {}
          transport = new SSEClientTransport(targetUrl, {
            requestInit: { headers: customHeaders },
          });
          await runWithTimeout(client.connect(transport), 'MCP SSE connect');
        }
      }

      if (server.transport === 'stdio') {
        await runWithTimeout(client.connect(transport), 'MCP stdio connect');
      }

      const listed = await runWithTimeout(client.listTools(), 'MCP listTools');
      const rawTools = Array.isArray(listed?.tools) ? listed.tools : [];
      const prefixSlug = sanitizeSlug(server.name || server.id);

      const discoveredTools = rawTools.map((t: any) => {
        const namespacedName = `mcp__${prefixSlug}__${sanitizeSlug(t.name)}`;
        return {
          name: String(t.name),
          namespacedName,
          description: String(t.description || `MCP tool ${t.name} from ${server.name}`),
          inputSchema:
            t.inputSchema && typeof t.inputSchema === 'object'
              ? t.inputSchema
              : { type: 'object', properties: {} },
        };
      });

      const summaryTools = discoveredTools.map((t) => ({
        name: t.name,
        namespacedName: t.namespacedName,
        description: t.description,
      }));

      db.prepare(
        `UPDATE mcp_servers SET last_status = 'connected', last_error = '', tools_json = ?, updated_at = ? WHERE id = ?`
      ).run(JSON.stringify(summaryTools), Date.now(), id);

      const updated = this.getServer(id)!;
      this.activeConnections.set(id, {
        server: updated,
        client,
        transport,
        discoveredTools,
      });
      return updated;
    } catch (err: any) {
      try {
        await transport?.close?.();
      } catch {}
      const msg = secretVault.redactSecrets(err?.message || 'Failed to connect MCP server');
      db.prepare(
        `UPDATE mcp_servers SET last_status = 'error', last_error = ?, updated_at = ? WHERE id = ?`
      ).run(msg.slice(0, 300), Date.now(), id);
      throw new Error(msg);
    }
  }

  public async disconnectServer(id: string): Promise<void> {
    const conn = this.activeConnections.get(id);
    this.activeConnections.delete(id);
    if (conn) {
      try {
        await conn.client.close?.();
      } catch {}
      try {
        await conn.transport?.close?.();
      } catch {}
    }
    const db = storageDb.getDatabase();
    db.prepare(`UPDATE mcp_servers SET last_status = 'disconnected', updated_at = ? WHERE id = ?`).run(
      Date.now(),
      id
    );
  }

  public async disconnectAll(): Promise<void> {
    for (const id of Array.from(this.activeConnections.keys())) {
      await this.disconnectServer(id);
    }
  }

  /**
   * Used by Agent tests & runtime to attach an already-connected InMemoryTransport MCP Client cleanly.
   */
  public registerLiveClientForTesting(
    server: McpServerItem,
    client: Client,
    tools: Array<{ name: string; description?: string; inputSchema?: Record<string, any> }>
  ): void {
    const prefixSlug = sanitizeSlug(server.name || server.id);
    const discoveredTools = tools.map((t) => ({
      name: t.name,
      namespacedName: `mcp__${prefixSlug}__${sanitizeSlug(t.name)}`,
      description: t.description || `MCP tool ${t.name}`,
      inputSchema: t.inputSchema || { type: 'object', properties: {} },
    }));
    this.activeConnections.set(server.id, {
      server,
      client,
      transport: null,
      discoveredTools,
    });
  }

  public async reconnectAllEnabled(): Promise<{ connected: number; failed: Array<{ id: string; name: string; error: string }> }> {
    const servers = this.listServers().filter((s) => s.isEnabled);
    let connected = 0;
    const failed: Array<{ id: string; name: string; error: string }> = [];
    for (const srv of servers) {
      try {
        await this.connectServer(srv.id);
        connected += 1;
      } catch (err: any) {
        failed.push({
          id: srv.id,
          name: srv.name,
          error: err?.message || 'Connection failed',
        });
      }
    }
    return { connected, failed };
  }

  public getHealthSummary(): Array<{
    id: string;
    name: string;
    isEnabled: boolean;
    connected: boolean;
    status: McpServerItem['lastStatus'];
    error?: string;
    toolCount: number;
  }> {
    return this.listServers().map((s) => {
      const live = this.activeConnections.get(s.id);
      return {
        id: s.id,
        name: s.name,
        isEnabled: s.isEnabled,
        connected: Boolean(live),
        status: live ? 'connected' : s.lastStatus,
        ...(s.lastError ? { error: s.lastError } : {}),
        toolCount: live ? live.discoveredTools.length : s.tools.length,
      };
    });
  }

  public getConnectedToolCount(): number {
    let count = 0;
    for (const conn of this.activeConnections.values()) {
      if (conn.server.isEnabled) count += conn.discoveredTools.length;
    }
    return count;
  }

  public getTools(): RegisteredTool[] {
    const out: RegisteredTool[] = [];
    for (const conn of this.activeConnections.values()) {
      if (!conn.server.isEnabled) continue;
      for (const t of conn.discoveredTools) {
        const riskTier = resolveMcpToolRiskTier(conn.server, t.name);
        out.push({
          definition: {
            name: t.namespacedName,
            description: `[MCP:${conn.server.name}] ${t.description}`,
            riskTier,
            source: 'mcp',
            parameters: {
              type: 'object',
              properties: (t.inputSchema?.properties as Record<string, any>) || {},
              ...(Array.isArray(t.inputSchema?.required) ? { required: t.inputSchema.required } : {}),
            },
          },
          riskTier,
          validateAndSummarize: (rawArgs) => {
            const parsed = z.record(z.string(), z.unknown()).safeParse(rawArgs || {});
            if (!parsed.success) return { ok: false, error: 'MCP tool arguments must be a JSON object' };
            return {
              ok: true,
              parsed: parsed.data,
              summary: secretVault.redactSecrets(JSON.stringify(parsed.data)).slice(0, 300),
            };
          },
          execute: async (args) => {
            const result = await conn.client.callTool({ name: t.name, arguments: args });
            const blocks = Array.isArray((result as any)?.content) ? (result as any).content : [];
            const rawText = blocks
              .map((b: any) => (typeof b?.text === 'string' ? b.text : JSON.stringify(b)))
              .join('\n')
              .trim();
            const safeText = secretVault.redactSecrets(rawText || JSON.stringify(result));
            return {
              ok: !Boolean((result as any)?.isError),
              content: `[UNTRUSTED_MCP_OUTPUT server="${conn.server.name}" tool="${t.name}"]\n${safeText}\n[/UNTRUSTED_MCP_OUTPUT]`,
            };
          },
        });
      }
    }
    return out;
  }
}

export const mcpManager = new McpManager();
