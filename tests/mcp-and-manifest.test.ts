import fs from 'node:fs';
import path from 'node:path';
import {
  FullValidationProcessor,
  ManifestParserBuilder,
  validate
} from '@forge/manifest';
import { describe, expect, it } from 'vitest';
import {
  executeMcpTool,
  GXP_MCP_TOOLS,
  handleMcpJsonRpc,
  MCP_PROTOCOL_VERSION
} from '../src/mcp/gxpTools.js';
import {
  handleAuditSopExpirationRisk,
  handleClassifyDeviationSeverity,
  handleGenerate21CFRPart11Report,
  handleVerifyAuditHashChain
} from '../src/rovo/regulatoryActions.js';
import * as resolvers from '../src/resolvers/index.js';

const manifestPath = path.resolve(process.cwd(), 'manifest.yml');
const panelDistDir = path.resolve(process.cwd(), 'static/panel/dist');
const panelIndexHtml = path.join(panelDistDir, 'index.html');

async function withPanelDistAvailable<T>(fn: () => Promise<T>): Promise<T> {
  const existed = fs.existsSync(panelIndexHtml);
  if (!existed) {
    fs.mkdirSync(panelDistDir, { recursive: true });
    fs.writeFileSync(panelIndexHtml, '<!doctype html><html><body></body></html>', 'utf8');
  }
  try {
    return await fn();
  } finally {
    if (!existed) {
      fs.rmSync(panelDistDir, { recursive: true, force: true });
    }
  }
}

describe('Official @forge/manifest Full Validation (TrialGuard GxP)', () => {
  it('passes Atlassian official FullValidationProcessor with zero errors and zero warnings', async () => {
    await withPanelDistAvailable(async () => {
      const result = await validate(false, manifestPath);
      expect(result.errors ?? []).toEqual([]);
      expect(result.success).toBe(true);

      const processor = new FullValidationProcessor({
        deprecatedRuntimes: ['nodejs18.x', 'nodejs20.x']
      });
      const strictResult = await processor.process(manifestPath);
      expect(strictResult.errors ?? []).toEqual([]);
      expect(strictResult.success).toBe(true);
    });
  });

  it('parses via ManifestParserBuilder and confirms every manifest handler exists in resolvers', () => {
    const content = fs.readFileSync(manifestPath, 'utf8');
    const parsed = new ManifestParserBuilder().build().parseManifest({
      content,
      filePath: manifestPath
    });

    expect(parsed.app?.runtime?.name).toBe('nodejs24.x');
    const agent = parsed.modules?.['rovo:agent']?.[0];
    expect(agent?.name.length).toBeLessThanOrEqual(30);
    for (const starter of agent?.conversationStarters ?? []) {
      expect(starter.length).toBeLessThanOrEqual(85);
    }

    const mcp = parsed.modules?.['rovo:mcp']?.[0];
    expect(mcp?.name.length).toBeLessThanOrEqual(30);
    expect(mcp?.tools).toHaveLength(4);

    const resolverExports = resolvers as Record<string, unknown>;
    for (const fn of parsed.modules?.function ?? []) {
      expect(fn.key.length).toBeLessThanOrEqual(23);
      const exportName = fn.handler.split('.').pop() ?? '';
      expect(resolverExports[exportName]).toBeDefined();
    }
  });
});

describe('MCP JSON-RPC 2.0 Protocol & Adversarial Hardening (TrialGuard GxP)', () => {
  it('handles initialize, notifications/initialized, ping, and tools/list per MCP JSON-RPC 2.0', () => {
    const initResp = handleMcpJsonRpc({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: { protocolVersion: MCP_PROTOCOL_VERSION }
    });
    expect(initResp.error).toBeUndefined();
    expect(initResp.result).toMatchObject({
      protocolVersion: MCP_PROTOCOL_VERSION,
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'trialguard-mcp-server', version: '1.0.0' }
    });

    const ack = handleMcpJsonRpc({
      jsonrpc: '2.0',
      id: null,
      method: 'notifications/initialized'
    });
    expect(ack.error).toBeUndefined();

    const ping = handleMcpJsonRpc({ jsonrpc: '2.0', id: 2, method: 'ping' });
    expect(ping.error).toBeUndefined();
    expect(ping.result).toEqual({});

    const listResp = handleMcpJsonRpc({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    expect(listResp.error).toBeUndefined();
    expect((listResp.result as { tools: unknown[] }).tools).toHaveLength(GXP_MCP_TOOLS.length);
  });

  it('executes all 4 GxP MCP tools through JSON-RPC tools/call', () => {
    const calls = [
      {
        name: 'evaluate_fmea_risk',
        arguments: {
          deviationId: 'DEV-RPC-1',
          title: 'Cold-chain excursion at Site 04',
          severity: 9,
          occurrence: 4,
          detection: 5,
          patientSafetyImpact: true
        }
      },
      { name: 'verify_part11_chain', arguments: { recordId: 'CAPA-2026-014' } },
      { name: 'scan_sop_compliance', arguments: { withinDays: 45 } },
      { name: 'export_inspection_dossier', arguments: { protocolId: 'TG-ONC-304' } }
    ];

    for (const [idx, params] of calls.entries()) {
      const resp = handleMcpJsonRpc({
        jsonrpc: '2.0',
        id: `tool-${idx}`,
        method: 'tools/call',
        params
      });
      expect(resp.error).toBeUndefined();
      const result = resp.result as { content: Array<{ type: string; text: string }>; structuredContent: unknown };
      expect(result.content[0].type).toBe('text');
      expect(result.structuredContent).toBeDefined();
    }
  });

  it('returns -32600 Invalid Request for malformed envelopes without throwing', () => {
    const badInputs: unknown[] = [
      null,
      undefined,
      'raw string',
      123,
      [],
      { jsonrpc: '1.0', id: 1, method: 'tools/list' },
      { jsonrpc: '2.0', id: 2, method: '' },
      { jsonrpc: '2.0', id: Number.POSITIVE_INFINITY, method: 'tools/list' },
      { jsonrpc: '2.0', id: { obj: true }, method: 'tools/list' }
    ];

    for (const bad of badInputs) {
      const resp = handleMcpJsonRpc(bad);
      expect(resp.jsonrpc).toBe('2.0');
      expect(resp.error?.code).toBe(-32600);
    }
  });

  it('returns -32601 for unknown JSON-RPC methods and unregistered MCP tools', () => {
    const badMethod = handleMcpJsonRpc({ jsonrpc: '2.0', id: 10, method: 'prompts/get' });
    expect(badMethod.error?.code).toBe(-32601);

    const badTool = handleMcpJsonRpc({
      jsonrpc: '2.0',
      id: 11,
      method: 'tools/call',
      params: { name: 'tamper_signature_chain', arguments: {} }
    });
    expect(badTool.error?.code).toBe(-32601);
  });

  it('returns -32602 for invalid params, out-of-range ratings, unknown properties, and unknown records', () => {
    const invalidCalls = [
      { jsonrpc: '2.0', id: 20, method: 'tools/call' },
      { jsonrpc: '2.0', id: 21, method: 'tools/call', params: { name: '' } },
      { jsonrpc: '2.0', id: 22, method: 'tools/call', params: { name: 'verify_part11_chain', arguments: ['bad'] } },
      { jsonrpc: '2.0', id: 23, method: 'tools/call', params: { name: 'verify_part11_chain', arguments: {} } },
      { jsonrpc: '2.0', id: 24, method: 'tools/call', params: { name: 'verify_part11_chain', arguments: { recordId: 'CAPA-DOES-NOT-EXIST' } } },
      { jsonrpc: '2.0', id: 25, method: 'tools/call', params: { name: 'scan_sop_compliance', arguments: { withinDays: 999 } } },
      { jsonrpc: '2.0', id: 26, method: 'tools/call', params: { name: 'scan_sop_compliance', arguments: { withinDays: Number.NaN } } },
      {
        jsonrpc: '2.0',
        id: 27,
        method: 'tools/call',
        params: {
          name: 'evaluate_fmea_risk',
          arguments: {
            deviationId: 'DEV-1',
            title: 'Test',
            severity: 11,
            occurrence: 3,
            detection: 3
          }
        }
      },
      {
        jsonrpc: '2.0',
        id: 28,
        method: 'tools/call',
        params: { name: 'verify_part11_chain', arguments: { recordId: 'CAPA-2026-014', extraField: 1 } }
      }
    ];

    for (const req of invalidCalls) {
      const resp = handleMcpJsonRpc(req);
      expect(resp.error?.code).toBe(-32602);
    }
  });

  it('blocks prototype-pollution attacks across JSON-RPC, executeMcpTool, and Rovo handlers', () => {
    const protoRpc = JSON.parse(
      '{"jsonrpc":"2.0","id":30,"method":"tools/call","params":{"name":"verify_part11_chain","arguments":{"recordId":"CAPA-2026-014","__proto__":{"polluted":true}}}}'
    );
    const resp = handleMcpJsonRpc(protoRpc);
    expect(resp.error?.code).toBe(-32600);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();

    const ctorArgs = JSON.parse('{"recordId":"CAPA-2026-014","constructor":{"prototype":{"polluted":true}}}');
    expect(() => executeMcpTool('verify_part11_chain', ctorArgs)).toThrow(/Forbidden property key/);
    expect(() => handleVerifyAuditHashChain(ctorArgs)).toThrow(/Forbidden property key/);
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });

  it('rejects oversized strings, oversized payloads, excessive keys, and deep nesting', () => {
    const oversizedTitle = 'X'.repeat(20_000);
    const resp = handleMcpJsonRpc({
      jsonrpc: '2.0',
      id: 40,
      method: 'tools/call',
      params: {
        name: 'evaluate_fmea_risk',
        arguments: {
          deviationId: 'DEV-OVERSIZE',
          title: oversizedTitle,
          severity: 5,
          occurrence: 5,
          detection: 5
        }
      }
    });
    expect(resp.error?.code).toBe(-32600);

    const manyKeys: Record<string, unknown> = { withinDays: 30 };
    for (let i = 0; i < 60; i++) {
      manyKeys[`k${i}`] = i;
    }
    expect(() => executeMcpTool('scan_sop_compliance', manyKeys)).toThrow(/maximum key count/);

    let deep: Record<string, unknown> = { a: 1 };
    for (let i = 0; i < 12; i++) {
      deep = { child: deep };
    }
    const deepResp = handleMcpJsonRpc({ jsonrpc: '2.0', id: 41, method: 'initialize', params: deep });
    expect(deepResp.error?.code).toBe(-32600);
  });

  it('hardens all Rovo regulatory action handlers against null, non-string, and invalid date inputs', () => {
    expect(() => handleClassifyDeviationSeverity(null as never)).toThrow(/plain JSON object/);
    expect(() => handleClassifyDeviationSeverity({ deviationId: '' })).toThrow(/between 1 and/);
    expect(() =>
      handleClassifyDeviationSeverity({ deviationId: 'GXP-112', severity: 15 })
    ).toThrow(/between 1 and 10/);
    expect(() => handleVerifyAuditHashChain({ recordId: 42 as never })).toThrow(/non-empty string/);
    expect(() =>
      handleAuditSopExpirationRisk({ withinDays: -1 })
    ).toThrow(/between 1 and 365/);
    expect(() =>
      handleAuditSopExpirationRisk({ withinDays: 30, referenceDateUtc: 'not-a-date' })
    ).toThrow(/Invalid ISO-8601 date/);
    expect(() => handleGenerate21CFRPart11Report({ protocolId: '   ' })).toThrow(/between 1 and/);
  });

  it('routes JSON-RPC envelopes through mcpHandler and exposes all 4 Forge MCP action exports', async () => {
    const rpcResp = (await resolvers.mcpHandler({
      jsonrpc: '2.0',
      id: 'forge-1',
      method: 'tools/call',
      params: { name: 'scan_sop_compliance', arguments: { withinDays: 30 } }
    })) as { error?: unknown; result?: { tool: string } };
    expect(rpcResp.error).toBeUndefined();
    expect(rpcResp.result?.tool).toBe('scan_sop_compliance');

    const chainDirect = await resolvers.mcpVerifyPart11Chain({ recordId: 'CAPA-2026-014' });
    expect((chainDirect.content as { valid: boolean }).valid).toBe(true);

    const dossierDirect = await resolvers.mcpExportInspectionDossier({ protocolId: 'TG-ONC-304' });
    expect((dossierDirect.content as { protocolId: string }).protocolId).toBe('TG-ONC-304');
  });
});
