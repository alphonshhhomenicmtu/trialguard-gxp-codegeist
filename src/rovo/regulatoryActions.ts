import { assessFmeaRisk, scanSopCompliance } from '../compliance/capaEngine.js';
import { verifyHashChain } from '../compliance/hashChain.js';
import {
  DEMO_REFERENCE_DATE_UTC,
  getClinicalTrialDemoDataset
} from '../data/clinicalTrialDataset.js';
import type { RegulatoryDatasetSnapshot } from '../graph/regulatoryGraph.js';
import type {
  AdfDocument,
  AdfNode,
  FmeaAssessment,
  HashChainVerificationResult,
  InspectionDossier,
  SopComplianceScanResult
} from '../types/gxp.js';

function adfHeading(level: number, text: string): AdfNode {
  return {
    type: 'heading',
    attrs: { level },
    content: [{ type: 'text', text }]
  };
}

function adfParagraph(text: string): AdfNode {
  return {
    type: 'paragraph',
    content: [{ type: 'text', text }]
  };
}

function adfBulletList(items: string[]): AdfNode {
  return {
    type: 'bulletList',
    content: items.map((item) => ({
      type: 'listItem',
      content: [adfParagraph(item)]
    }))
  };
}

/**
 * Rovo Action 1: Classify deviation severity via ICH Q9 FMEA.
 */
export function handleClassifyDeviationSeverity(
  params: {
    deviationId: string;
    severity?: number;
    occurrence?: number;
    detection?: number;
  },
  dataset: RegulatoryDatasetSnapshot = getClinicalTrialDemoDataset()
): FmeaAssessment {
  const deviation = dataset.deviations.find(
    (d) =>
      d.deviationId.toLowerCase() === params.deviationId.toLowerCase() ||
      d.jiraIssueKey.toLowerCase() === params.deviationId.toLowerCase()
  );

  if (!deviation) {
    if (
      params.severity !== undefined &&
      params.occurrence !== undefined &&
      params.detection !== undefined
    ) {
      return assessFmeaRisk({
        deviationId: params.deviationId,
        title: `Ad-hoc Deviation ${params.deviationId}`,
        severity: params.severity,
        occurrence: params.occurrence,
        detection: params.detection
      });
    }
    throw new Error(`Deviation '${params.deviationId}' not found in TrialGuard registry.`);
  }

  return assessFmeaRisk(
    {
      deviationId: deviation.deviationId,
      title: deviation.title,
      severity: params.severity ?? deviation.severity,
      occurrence: params.occurrence ?? deviation.occurrence,
      detection: params.detection ?? deviation.detection,
      patientSafetyImpact: deviation.patientSafetyImpact,
      batchQuarantineRequired: deviation.batchQuarantineRequired
    },
    deviation.detectedAtUtc
  );
}

/**
 * Rovo Action 2: Verify FDA 21 CFR Part 11 SHA-256 electronic-signature hash chain.
 */
export function handleVerifyAuditHashChain(
  params: { recordId: string },
  dataset: RegulatoryDatasetSnapshot = getClinicalTrialDemoDataset(),
  checkedAtUtc = DEMO_REFERENCE_DATE_UTC
): HashChainVerificationResult {
  const capa = dataset.capas.find(
    (c) =>
      c.capaId.toLowerCase() === params.recordId.toLowerCase() ||
      c.jiraIssueKey.toLowerCase() === params.recordId.toLowerCase()
  );

  if (!capa) {
    const dev = dataset.deviations.find(
      (d) =>
        d.deviationId.toLowerCase() === params.recordId.toLowerCase() ||
        d.jiraIssueKey.toLowerCase() === params.recordId.toLowerCase()
    );
    if (dev) {
      const linkedCapa = dataset.capas.find((c) => c.capaId === dev.linkedCapaId);
      if (linkedCapa) {
        return verifyHashChain(linkedCapa.capaId, linkedCapa.signatures, checkedAtUtc);
      }
    }
    throw new Error(`CAPA or deviation record '${params.recordId}' not found.`);
  }

  return verifyHashChain(capa.capaId, capa.signatures, checkedAtUtc);
}

/**
 * Rovo Action 3: Audit controlled SOP expiration & training-gap risk.
 */
export function handleAuditSopExpirationRisk(
  params: { withinDays?: number; referenceDateUtc?: string } = {},
  dataset: RegulatoryDatasetSnapshot = getClinicalTrialDemoDataset()
): SopComplianceScanResult {
  const withinDays = params.withinDays ?? 30;
  const refDate = params.referenceDateUtc ?? DEMO_REFERENCE_DATE_UTC;
  return scanSopCompliance(dataset.sops, refDate, withinDays);
}

/**
 * Rovo Action 4: Generate an inspection-ready FDA/EMA 21 CFR Part 11 dossier
 * in both Markdown and Atlassian Document Format (ADF).
 */
export function handleGenerate21CFRPart11Report(
  params: { protocolId: string; referenceDateUtc?: string },
  dataset: RegulatoryDatasetSnapshot = getClinicalTrialDemoDataset()
): InspectionDossier {
  const refDate = params.referenceDateUtc ?? DEMO_REFERENCE_DATE_UTC;
  const protocolSops = dataset.sops.filter((s) =>
    s.linkedProtocolIds.includes(params.protocolId)
  );
  const protocolDeviations = dataset.deviations.filter(
    (d) => d.protocolId === params.protocolId
  );
  const protocolCapas = dataset.capas.filter((c) => c.protocolId === params.protocolId);

  if (protocolSops.length === 0 && protocolDeviations.length === 0 && protocolCapas.length === 0) {
    throw new Error(`No regulatory records found for protocol '${params.protocolId}'.`);
  }

  const fmeaAssessments = protocolDeviations.map((dev) =>
    assessFmeaRisk(
      {
        deviationId: dev.deviationId,
        title: dev.title,
        severity: dev.severity,
        occurrence: dev.occurrence,
        detection: dev.detection,
        patientSafetyImpact: dev.patientSafetyImpact,
        batchQuarantineRequired: dev.batchQuarantineRequired
      },
      dev.detectedAtUtc
    )
  );

  const chainVerifications = protocolCapas.map((capa) =>
    verifyHashChain(capa.capaId, capa.signatures, refDate)
  );

  const sopScan = scanSopCompliance(protocolSops, refDate, 30);

  const allChainsValid = chainVerifications.every((c) => c.valid);
  const noExpiredOrTrainingGap = sopScan.findings.every(
    (f) => f.status !== 'EXPIRED' && f.status !== 'TRAINING_GAP'
  );
  const overallReadiness =
    allChainsValid && noExpiredOrTrainingGap ? 'INSPECTION_READY' : 'ACTION_REQUIRED';

  const markdownLines: string[] = [
    `# FDA / EMA Inspection Readiness Dossier — ${params.protocolId}`,
    '',
    `- **Generated (UTC)**: ${refDate}`,
    `- **Overall Readiness**: ${overallReadiness}`,
    `- **Regulatory Scope**: FDA 21 CFR Part 11, ISO 13485, ICH Q9`,
    '',
    '## 1. ICH Q9 FMEA Deviation Risk Summary',
    ...fmeaAssessments.map(
      (a) =>
        `- **${a.deviationId}** (${a.classification}, RPN ${a.rpn} = ${a.severity}x${a.occurrence}x${a.detection}): ${a.title} — Containment SLA: ${a.containmentSlaHours}h (by ${a.containmentDeadlineUtc})`
    ),
    '',
    '## 2. 21 CFR Part 11 Electronic-Signature Hash Chains',
    ...chainVerifications.map(
      (v) =>
        `- **${v.recordId}**: ${v.valid ? 'VERIFIED' : 'TAMPER_DETECTED'} (${v.verifiedLinks}/${v.totalLinks} links valid, head \`${v.headHash.slice(0, 16)}...\`)`
    ),
    '',
    '## 3. Controlled SOP Compliance & Training Coverage',
    ...sopScan.findings.map(
      (f) =>
        `- **${f.sopId} v${f.version}** [${f.status}]: ${f.trainingCoveragePct}% trained, ${f.daysUntilExpiration} day(s) to expiration — ${f.recommendedAction}`
    )
  ];

  const adf: AdfDocument = {
    version: 1,
    type: 'doc',
    content: [
      adfHeading(1, `FDA / EMA Inspection Readiness Dossier — ${params.protocolId}`),
      adfParagraph(
        `Generated: ${refDate} | Overall Readiness: ${overallReadiness} | Scope: FDA 21 CFR Part 11, ISO 13485, ICH Q9`
      ),
      adfHeading(2, '1. ICH Q9 FMEA Deviation Risk Summary'),
      adfBulletList(
        fmeaAssessments.map(
          (a) =>
            `${a.deviationId} [${a.classification} | RPN ${a.rpn}]: ${a.title} (Containment SLA: ${a.containmentSlaHours}h)`
        )
      ),
      adfHeading(2, '2. 21 CFR Part 11 Electronic-Signature Hash Chains'),
      adfBulletList(
        chainVerifications.map(
          (v) =>
            `${v.recordId}: ${v.valid ? 'VERIFIED' : 'TAMPER_DETECTED'} (${v.verifiedLinks}/${v.totalLinks} links valid)`
        )
      ),
      adfHeading(2, '3. Controlled SOP Compliance & Training Coverage'),
      adfBulletList(
        sopScan.findings.map(
          (f) =>
            `${f.sopId} v${f.version} [${f.status}]: ${f.trainingCoveragePct}% trained, ${f.daysUntilExpiration}d to expiration`
        )
      )
    ]
  };

  return {
    protocolId: params.protocolId,
    generatedAtUtc: refDate,
    overallReadiness,
    fmeaAssessments,
    chainVerifications,
    sopScan,
    markdown: markdownLines.join('\n'),
    adf
  };
}
