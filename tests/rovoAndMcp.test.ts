import { describe, expect, it } from 'vitest';
import { executeMcpTool, GXP_MCP_TOOLS } from '../src/mcp/gxpTools.js';
import { getWorkspaceSnapshot, mcpHandler } from '../src/resolvers/index.js';
import {
  handleAuditSopExpirationRisk,
  handleClassifyDeviationSeverity,
  handleGenerate21CFRPart11Report,
  handleVerifyAuditHashChain
} from '../src/rovo/regulatoryActions.js';

describe('Rovo QA Officer deterministic actions', () => {
  it('classifies known deviation by ID or Jira key', () => {
    const assessment = handleClassifyDeviationSeverity({ deviationId: 'GXP-112' });
    expect(assessment.deviationId).toBe('DEV-2026-044');
    expect(assessment.classification).toBe('Critical');
    expect(assessment.containmentSlaHours).toBe(4);
  });

  it('verifies 21 CFR Part 11 hash chain for CAPA-2026-014', () => {
    const verification = handleVerifyAuditHashChain({ recordId: 'CAPA-2026-014' });
    expect(verification.valid).toBe(true);
    expect(verification.totalLinks).toBe(3);
  });

  it('audits SOP expiration risk with configurable lookahead window', () => {
    const scan = handleAuditSopExpirationRisk({ withinDays: 30 });
    expect(scan.atRiskCount).toBe(2);
  });

  it('generates an inspection-ready FDA/EMA dossier in both Markdown and ADF', () => {
    const dossier = handleGenerate21CFRPart11Report({ protocolId: 'TG-ONC-304' });
    expect(dossier.overallReadiness).toBe('INSPECTION_READY');
    expect(dossier.markdown).toContain('FDA / EMA Inspection Readiness Dossier — TG-ONC-304');
    expect(dossier.adf.type).toBe('doc');
    expect(dossier.adf.version).toBe(1);
    expect(dossier.adf.content.length).toBeGreaterThan(4);
  });
});

describe('TrialGuard GxP MCP tools & Forge resolver snapshot', () => {
  it('exposes 4 typed MCP tools with JSON Schema definitions', () => {
    expect(GXP_MCP_TOOLS).toHaveLength(4);
    expect(GXP_MCP_TOOLS.map((t) => t.name)).toEqual([
      'evaluate_fmea_risk',
      'verify_part11_chain',
      'scan_sop_compliance',
      'export_inspection_dossier'
    ]);
  });

  it('executes evaluate_fmea_risk and verify_part11_chain via MCP handler', async () => {
    const listResp = await mcpHandler({ action: 'list_tools' });
    expect('tools' in listResp && listResp.tools).toHaveLength(4);

    const fmeaResp = executeMcpTool('evaluate_fmea_risk', {
      deviationId: 'DEV-MCP-1',
      title: 'Sterile filter integrity pressure drop',
      severity: 8,
      occurrence: 4,
      detection: 5,
      batchQuarantineRequired: true
    });
    expect(fmeaResp.tool).toBe('evaluate_fmea_risk');
    expect((fmeaResp.content as { classification: string }).classification).toBe('Major');

    const chainResp = executeMcpTool('verify_part11_chain', { recordId: 'CAPA-2026-019' });
    expect((chainResp.content as { valid: boolean }).valid).toBe(true);
  });

  it('rejects missing or invalid MCP tool arguments strictly', () => {
    expect(() => executeMcpTool('unknown_tool', {})).toThrow(/Unknown TrialGuard MCP tool/);
    expect(() =>
      executeMcpTool('evaluate_fmea_risk', {
        deviationId: 'DEV-X',
        title: 'Bad',
        severity: 'high',
        occurrence: 2,
        detection: 2
      })
    ).toThrow(TypeError);
    expect(() => executeMcpTool('verify_part11_chain', {})).toThrow(/Missing required MCP parameter/);
  });

  it('provides a complete standalone workspace snapshot for Custom UI', () => {
    const snapshot = getWorkspaceSnapshot('TG-ONC-304');
    expect(snapshot.protocols).toHaveLength(2);
    expect(snapshot.chainVerifications.every((c) => c.valid)).toBe(true);
    expect(snapshot.mcpTools).toHaveLength(4);
  });
});
