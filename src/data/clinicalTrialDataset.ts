import { buildSignatureChain } from '../compliance/hashChain.js';
import type { RegulatoryDatasetSnapshot } from '../graph/regulatoryGraph.js';

export const DEMO_REFERENCE_DATE_UTC = '2026-11-27T00:00:00.000Z';

/**
 * Deterministic Biotech / Clinical Trial / MedTech GxP dataset used for
 * standalone previews, Vitest verification, and Forge fallback mode.
 */
export function getClinicalTrialDemoDataset(): RegulatoryDatasetSnapshot {
  const capa014Chain = buildSignatureChain([
    {
      recordId: 'CAPA-2026-014',
      signerId: 'usr-qa-01',
      signerName: 'Dr. Elena Vance',
      signerRole: 'Lead Clinical QA Specialist',
      meaning: 'Author',
      timestampUtc: '2026-11-24T09:15:00.000Z',
      payloadSnapshot:
        'CAPA-2026-014|RootCause=Cold-chain telemetry probe drift +2.4C on Site-07|Containment=Quarantine Lot ONC-304-B7'
    },
    {
      recordId: 'CAPA-2026-014',
      signerId: 'usr-clin-02',
      signerName: 'Marcus Chen, MD',
      signerRole: 'Principal Clinical Safety Officer',
      meaning: 'Clinical_Lead_Approval',
      timestampUtc: '2026-11-24T13:40:00.000Z',
      payloadSnapshot:
        'CAPA-2026-014|MedicalImpact=No subjects dosed from quarantined Lot ONC-304-B7|Approved=true'
    },
    {
      recordId: 'CAPA-2026-014',
      signerId: 'usr-qp-03',
      signerName: 'Claire Moreau, PharmD',
      signerRole: 'Qualified Person (QP)',
      meaning: 'QA_Review',
      timestampUtc: '2026-11-25T11:05:00.000Z',
      payloadSnapshot:
        'CAPA-2026-014|SOP-COLD-012 recalibration verified across 14 clinical depots|Status=VERIFICATION'
    }
  ]);

  const capa019Chain = buildSignatureChain([
    {
      recordId: 'CAPA-2026-019',
      signerId: 'usr-eng-04',
      signerName: 'David Park',
      signerRole: 'Medical Device Quality Engineer',
      meaning: 'Author',
      timestampUtc: '2026-11-26T08:30:00.000Z',
      payloadSnapshot:
        'CAPA-2026-019|RootCause=Infusion pump occlusion sensor firmware debounce <12ms|Fix=v2.4.1 patch'
    },
    {
      recordId: 'CAPA-2026-019',
      signerId: 'usr-qa-01',
      signerName: 'Dr. Elena Vance',
      signerRole: 'Lead Clinical QA Specialist',
      meaning: 'QA_Review',
      timestampUtc: '2026-11-26T16:20:00.000Z',
      payloadSnapshot:
        'CAPA-2026-019|ISO13485_DesignChange=Approved for regression bench verification|Status=ACTIVE'
    }
  ]);

  return {
    protocols: [
      {
        id: 'TG-ONC-304',
        name: 'Phase III Oncology Biologic Infusion Study',
        phase: 'Phase III',
        status: 'ACTIVE_ENROLLING'
      },
      {
        id: 'ISO-PUMP-200',
        name: 'SmartFlow Class II Ambulatory Infusion Pump',
        phase: 'Post-Market Surveillance',
        status: 'ACTIVE_PRODUCTION'
      }
    ],
    sops: [
      {
        sopId: 'SOP-COLD-012',
        title: 'Investigational Product Cold-Chain Excursion & Quarantine',
        version: '4.2',
        confluencePageId: 'conf-page-41012',
        owner: 'Dr. Elena Vance',
        effectiveDateUtc: '2025-12-01T00:00:00.000Z',
        expirationDateUtc: '2026-12-10T00:00:00.000Z', // Expiring in 13 days
        trainedOperators: 28,
        requiredOperators: 28,
        linkedProtocolIds: ['TG-ONC-304'],
        standardRef: 'ICH GCP E6(R2) / 21 CFR Part 11'
      },
      {
        sopId: 'SOP-CAPA-003',
        title: 'Deviation Triage, ICH Q9 FMEA Scoring & CAPA Closure',
        version: '3.1',
        confluencePageId: 'conf-page-41003',
        owner: 'Claire Moreau, PharmD',
        effectiveDateUtc: '2026-03-15T00:00:00.000Z',
        expirationDateUtc: '2027-03-15T00:00:00.000Z',
        trainedOperators: 42,
        requiredOperators: 42,
        linkedProtocolIds: ['TG-ONC-304', 'ISO-PUMP-200'],
        standardRef: 'ISO 13485 §8.5.2 & ICH Q9'
      },
      {
        sopId: 'SOP-DEV-019',
        title: 'Medical Device Firmware Verification & Occlusion Alarm Testing',
        version: '2.0',
        confluencePageId: 'conf-page-41019',
        owner: 'David Park',
        effectiveDateUtc: '2025-10-01T00:00:00.000Z',
        expirationDateUtc: '2026-10-01T00:00:00.000Z', // Expired
        trainedOperators: 11,
        requiredOperators: 14, // Training gap
        linkedProtocolIds: ['ISO-PUMP-200'],
        standardRef: '21 CFR 820.30 / IEC 62304'
      }
    ],
    deviations: [
      {
        deviationId: 'DEV-2026-041',
        jiraIssueKey: 'GXP-104',
        protocolId: 'TG-ONC-304',
        linkedSopId: 'SOP-COLD-012',
        linkedCapaId: 'CAPA-2026-014',
        title: 'Site-07 Biologic Refrigerator Excursion (+9.8C for 42 min)',
        summary:
          'Automated depot logger recorded +9.8C excursion during backup generator transfer. Lot ONC-304-B7 quarantined pending stability assessment.',
        siteId: 'Boston-Clinical-07',
        detectedAtUtc: '2026-11-24T08:00:00.000Z',
        severity: 8,
        occurrence: 5,
        detection: 6,
        patientSafetyImpact: false,
        batchQuarantineRequired: true,
        status: 'CAPA_IN_PROGRESS'
      },
      {
        deviationId: 'DEV-2026-044',
        jiraIssueKey: 'GXP-112',
        protocolId: 'ISO-PUMP-200',
        linkedSopId: 'SOP-DEV-019',
        linkedCapaId: 'CAPA-2026-019',
        title: 'False-Negative Occlusion Alarm on Firmware v2.3.9',
        summary:
          'Bench stress test revealed intermittent 14ms occlusion spikes missed under low-flow infusion profile (0.5 mL/hr).',
        siteId: 'SanDiego-R&D-Lab',
        detectedAtUtc: '2026-11-26T06:45:00.000Z',
        severity: 9,
        occurrence: 4,
        detection: 7,
        patientSafetyImpact: true,
        batchQuarantineRequired: true,
        status: 'CONTAINED'
      },
      {
        deviationId: 'DEV-2026-047',
        jiraIssueKey: 'GXP-118',
        protocolId: 'TG-ONC-304',
        linkedSopId: 'SOP-CAPA-003',
        linkedCapaId: 'CAPA-2026-014',
        title: 'Missing Secondary Witness Initials on Paper Backup Log',
        summary:
          'During planned EHR maintenance window, two shipping manifest entries lacked secondary QA witness timestamp.',
        siteId: 'Zurich-Depot-02',
        detectedAtUtc: '2026-11-26T14:10:00.000Z',
        severity: 3,
        occurrence: 3,
        detection: 4,
        patientSafetyImpact: false,
        batchQuarantineRequired: false,
        status: 'OPEN'
      }
    ],
    capas: [
      {
        capaId: 'CAPA-2026-014',
        jiraIssueKey: 'GXP-201',
        protocolId: 'TG-ONC-304',
        linkedDeviationIds: ['DEV-2026-041', 'DEV-2026-047'],
        linkedSopIds: ['SOP-COLD-012', 'SOP-CAPA-003'],
        title: 'Cold-Chain Telemetry Redundancy & Electronic Witness Enforcement',
        rootCauseSummary:
          'Single-probe thermal lag during generator cutover plus manual paper fallback without mandatory electronic dual-signoff.',
        effectivenessCriteria:
          'Zero unverified excursions across 60 consecutive depot-days and 100% Part 11 e-signature coverage.',
        owner: 'Dr. Elena Vance',
        dueDateUtc: '2026-12-15T00:00:00.000Z',
        status: 'VERIFICATION',
        signatures: capa014Chain
      },
      {
        capaId: 'CAPA-2026-019',
        jiraIssueKey: 'GXP-209',
        protocolId: 'ISO-PUMP-200',
        linkedDeviationIds: ['DEV-2026-044'],
        linkedSopIds: ['SOP-DEV-019', 'SOP-CAPA-003'],
        title: 'Infusion Pump Occlusion Debounce Firmware Patch & IEC 62304 Re-Verification',
        rootCauseSummary:
          'ADC sampling window clipped transient pressure spikes below 15ms at ultra-low infusion rates.',
        effectivenessCriteria:
          '100% occlusion detection across 500 simulated low-flow cycles with zero false negatives.',
        owner: 'David Park',
        dueDateUtc: '2026-12-05T00:00:00.000Z',
        status: 'ACTIVE',
        signatures: capa019Chain
      }
    ]
  };
}
