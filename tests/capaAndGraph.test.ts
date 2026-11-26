import { describe, expect, it } from 'vitest';
import { assessFmeaRisk, scanSopCompliance } from '../src/compliance/capaEngine.js';
import {
  DEMO_REFERENCE_DATE_UTC,
  getClinicalTrialDemoDataset
} from '../src/data/clinicalTrialDataset.js';
import { buildRegulatoryLineageGraph } from '../src/graph/regulatoryGraph.js';

describe('ICH Q9 FMEA risk engine & SOP compliance scanner', () => {
  it('classifies Minor deviations (RPN < 80) with 72h containment SLA', () => {
    const result = assessFmeaRisk(
      {
        deviationId: 'DEV-1',
        title: 'Minor label alignment offset',
        severity: 3,
        occurrence: 3,
        detection: 4
      },
      '2026-11-27T00:00:00.000Z'
    );
    expect(result.rpn).toBe(36);
    expect(result.classification).toBe('Minor');
    expect(result.containmentSlaHours).toBe(72);
    expect(result.escalationRequired).toBe(false);
  });

  it('classifies Major deviations (80 <= RPN < 200 or batch quarantine) with 24h SLA', () => {
    const result = assessFmeaRisk({
      deviationId: 'DEV-2',
      title: 'Cold-chain excursion',
      severity: 7,
      occurrence: 4,
      detection: 5,
      batchQuarantineRequired: true
    });
    expect(result.rpn).toBe(140);
    expect(result.classification).toBe('Major');
    expect(result.containmentSlaHours).toBe(24);
    expect(result.escalationRequired).toBe(true);
    expect(result.regulatoryNotificationRequired).toBe(false);
  });

  it('escalates patient-safety or RPN >= 200 deviations to Critical (4h SLA)', () => {
    const result = assessFmeaRisk({
      deviationId: 'DEV-3',
      title: 'Infusion pump false-negative occlusion alarm',
      severity: 9,
      occurrence: 4,
      detection: 7,
      patientSafetyImpact: true
    });
    expect(result.rpn).toBe(252);
    expect(result.classification).toBe('Critical');
    expect(result.containmentSlaHours).toBe(4);
    expect(result.regulatoryNotificationRequired).toBe(true);
  });

  it('rejects out-of-range FMEA ratings (<1 or >10)', () => {
    expect(() =>
      assessFmeaRisk({
        deviationId: 'DEV-BAD',
        title: 'Invalid',
        severity: 11,
        occurrence: 2,
        detection: 2
      })
    ).toThrow(RangeError);
  });

  it('detects expired, expiring-soon, and training-gap SOPs accurately', () => {
    const dataset = getClinicalTrialDemoDataset();
    const scan = scanSopCompliance(dataset.sops, DEMO_REFERENCE_DATE_UTC, 30);

    expect(scan.totalSops).toBe(3);
    expect(scan.compliantCount).toBe(1);
    expect(scan.atRiskCount).toBe(2);

    const byId = Object.fromEntries(scan.findings.map((f) => [f.sopId, f]));
    expect(byId['SOP-CAPA-003'].status).toBe('COMPLIANT');
    expect(byId['SOP-COLD-012'].status).toBe('EXPIRING_SOON');
    expect(byId['SOP-DEV-019'].status).toBe('EXPIRED');
    expect(byId['SOP-DEV-019'].missingOperators).toBe(3);
  });
});

describe('Teamwork Graph regulatory lineage connector', () => {
  it('builds connected protocol -> SOP -> deviation -> CAPA signoff subgraph', () => {
    const dataset = getClinicalTrialDemoDataset();
    const graph = buildRegulatoryLineageGraph(dataset, 'TG-ONC-304');

    const nodeIds = new Set(graph.nodes.map((n) => n.id));
    expect(nodeIds.has('TG-ONC-304')).toBe(true);
    expect(nodeIds.has('SOP-COLD-012')).toBe(true);
    expect(nodeIds.has('DEV-2026-041')).toBe(true);
    expect(nodeIds.has('CAPA-2026-014')).toBe(true);
    expect(graph.edges.some((e) => e.relation === 'APPROVED_BY_SIGNOFF')).toBe(true);
  });

  it('flags orphan SOPs and unverified CAPAs when present', () => {
    const dataset = getClinicalTrialDemoDataset();
    dataset.sops.push({
      sopId: 'SOP-ORPHAN-999',
      title: 'Unlinked Draft SOP',
      version: '0.1',
      confluencePageId: 'conf-999',
      owner: 'QA',
      effectiveDateUtc: '2026-01-01T00:00:00.000Z',
      expirationDateUtc: '2027-01-01T00:00:00.000Z',
      trainedOperators: 5,
      requiredOperators: 5,
      linkedProtocolIds: [],
      standardRef: 'ISO 13485'
    });
    dataset.capas.push({
      capaId: 'CAPA-UNSIGNED-999',
      jiraIssueKey: 'GXP-999',
      protocolId: 'TG-ONC-304',
      linkedDeviationIds: [],
      linkedSopIds: [],
      title: 'Unsigned CAPA',
      rootCauseSummary: 'Pending',
      effectivenessCriteria: 'Pending',
      owner: 'QA',
      dueDateUtc: '2026-12-30T00:00:00.000Z',
      status: 'DRAFT',
      signatures: []
    });

    const graph = buildRegulatoryLineageGraph(dataset);
    expect(graph.orphanSops).toContain('SOP-ORPHAN-999');
    expect(graph.unverifiedCapas).toContain('CAPA-UNSIGNED-999');
  });
});
