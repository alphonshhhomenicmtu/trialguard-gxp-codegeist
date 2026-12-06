import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { describe, expect, it, vi } from 'vitest';

vi.mock('@forge/resolver', () => ({
  default: class {
    define() {}
    getDefinitions() {
      return {};
    }
  }
}));

import { buildSignatureChain, verifyHashChain } from '../src/compliance/hashChain.js';
import { evaluateSopCompliance } from '../src/compliance/capaEngine.js';
import { handleGenerate21CFRPart11Report } from '../src/rovo/regulatoryActions.js';
import { getClinicalTrialDemoDataset } from '../src/data/clinicalTrialDataset.js';
import {
  mcpEvaluateFmeaRisk,
  mcpExportInspectionDossier,
  mcpScanSopCompliance,
  mcpVerifyPart11Chain
} from '../src/resolvers/index.js';
import type { ControlledSop } from '../src/types/gxp.js';

const REF = '2026-11-27T00:00:00.000Z';

function baseSop(overrides: Partial<ControlledSop> = {}): ControlledSop {
  const dataset = getClinicalTrialDemoDataset();
  return { ...dataset.sops[1], ...overrides } as ControlledSop;
}

describe('21 CFR Part 11 signature-to-record binding', () => {
  const chainForA = buildSignatureChain([
    {
      recordId: 'CAPA-A',
      signerId: 'u1',
      signerName: 'Alice Mercer',
      signerRole: 'QA Specialist',
      meaning: 'Author',
      timestampUtc: '2026-11-20T10:00:00.000Z',
      payloadSnapshot: 'Lot=A100'
    },
    {
      recordId: 'CAPA-A',
      signerId: 'u2',
      signerName: 'Bob Ortiz',
      signerRole: 'QA Manager',
      meaning: 'QA_Review',
      timestampUtc: '2026-11-21T10:00:00.000Z',
      payloadSnapshot: 'Lot=A100|Approved=true'
    }
  ]);

  it('accepts a chain verified against the record it was signed for', () => {
    expect(verifyHashChain('CAPA-A', chainForA, REF).valid).toBe(true);
  });

  it('rejects a valid chain that was signed for a different record (signature transplant)', () => {
    const result = verifyHashChain('CAPA-B', chainForA, REF);
    expect(result.valid).toBe(false);
    expect(result.verifiedLinks).toBe(0);
    expect(result.breaks.map((b) => b.reason)).toContain('RECORD_ID_MISMATCH');
  });
});

describe('SOP compliance must fail closed on malformed records', () => {
  it('does not report an SOP with an unparseable expiration date as COMPLIANT', () => {
    const finding = evaluateSopCompliance(baseSop({ expirationDateUtc: 'not-a-date' }), REF, 30);
    expect(finding.status).not.toBe('COMPLIANT');
    expect(finding.status).toBe('INVALID_RECORD');
  });

  it('does not report an SOP with non-numeric training counts as COMPLIANT', () => {
    const finding = evaluateSopCompliance(
      baseSop({ trainedOperators: Number.NaN, requiredOperators: 12 }),
      REF,
      30
    );
    expect(finding.status).toBe('INVALID_RECORD');
  });

  it('blocks INSPECTION_READY when any protocol SOP record is malformed', () => {
    const dataset = getClinicalTrialDemoDataset();
    const brokenSops = dataset.sops.map((s) =>
      s.linkedProtocolIds.includes('TG-ONC-304') ? { ...s, expirationDateUtc: '' } : s
    );
    const dossier = handleGenerate21CFRPart11Report(
      { protocolId: 'TG-ONC-304' },
      { ...dataset, sops: brokenSops }
    );
    expect(dossier.overallReadiness).toBe('ACTION_REQUIRED');
  });
});

describe('Forge action entrypoints tolerate the platform-injected context field', () => {
  const forgeContext = {
    cloudId: 'a1b2c3',
    moduleKey: 'verify-cfr-chain',
    jira: { issueKey: 'GXP-104', projectKey: 'GXP' }
  };

  it('verify-cfr-chain accepts payload.context from Rovo', async () => {
    const out = (await mcpVerifyPart11Chain({ recordId: 'CAPA-2026-014', context: forgeContext })) as {
      content: { recordId: string };
    };
    expect(out.content.recordId).toBe('CAPA-2026-014');
  });

  it('evaluate-fmea-risk, scan-sop-compliance and export-inspection-dossier accept payload.context', async () => {
    await expect(
      mcpEvaluateFmeaRisk({
        deviationId: 'DEV-1',
        title: 'Probe drift',
        severity: 5,
        occurrence: 4,
        detection: 4,
        context: forgeContext
      })
    ).resolves.toBeTruthy();
    await expect(mcpScanSopCompliance({ context: forgeContext })).resolves.toBeTruthy();
    await expect(
      mcpExportInspectionDossier({ protocolId: 'TG-ONC-304', context: forgeContext })
    ).resolves.toBeTruthy();
  });

  it('still rejects genuinely unexpected arguments', async () => {
    await expect(
      mcpVerifyPart11Chain({ recordId: 'CAPA-2026-014', admin: true } as Record<string, unknown>)
    ).rejects.toThrow(/Unexpected parameter 'admin'/);
  });
});

describe('manifest least privilege', () => {
  const manifest = yaml.load(
    fs.readFileSync(path.resolve(process.cwd(), 'manifest.yml'), 'utf8')
  ) as { permissions?: { scopes?: string[] } };

  it('requests no Jira/Confluence write, storage, or user-profile scopes the code never uses', () => {
    const scopes = manifest.permissions?.scopes ?? [];
    for (const unused of ['write:jira-work', 'storage:app', 'read:me', 'read:confluence-props']) {
      expect(scopes).not.toContain(unused);
    }
  });
});
