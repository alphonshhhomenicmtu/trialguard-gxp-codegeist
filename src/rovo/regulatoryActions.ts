import { assessFmeaRisk, scanSopCompliance } from '../compliance/capaEngine';
import { verifyHashChain } from '../compliance/hashChain';
import {
  DEMO_REFERENCE_DATE_UTC,
  getClinicalTrialDemoDataset
} from '../data/clinicalTrialDataset';
import type { RegulatoryDatasetSnapshot } from '../graph/regulatoryGraph';
import type {
  AdfDocument,
  AdfNode,
  FmeaAssessment,
  HashChainVerificationResult,
  InspectionDossier,
  SopComplianceScanResult
} from '../types/gxp';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const MAX_PAYLOAD_BYTES = 65_536;
const MAX_STRING_LENGTH = 16_384;
const MAX_IDENTIFIER_LENGTH = 128;
const MAX_OBJECT_KEYS = 50;
const MAX_NESTING_DEPTH = 8;

function inspectValueSafety(value: unknown, depth: number, label: string): void {
  if (depth > MAX_NESTING_DEPTH) {
    throw new RangeError(`${label} exceeds maximum nesting depth (${MAX_NESTING_DEPTH}).`);
  }
  if (typeof value === 'string') {
    if (value.length > MAX_STRING_LENGTH) {
      throw new RangeError(`${label} exceeds maximum string length (${MAX_STRING_LENGTH} characters).`);
    }
    return;
  }
  if (Array.isArray(value)) {
    if (value.length > MAX_OBJECT_KEYS) {
      throw new RangeError(`${label} exceeds maximum array length (${MAX_OBJECT_KEYS}).`);
    }
    for (let i = 0; i < value.length; i++) {
      inspectValueSafety(value[i], depth + 1, `${label}[${i}]`);
    }
    return;
  }
  if (value !== null && typeof value === 'object') {
    const ownKeys = Object.getOwnPropertyNames(value);
    if (ownKeys.length > MAX_OBJECT_KEYS) {
      throw new RangeError(`${label} exceeds maximum key count (${MAX_OBJECT_KEYS}).`);
    }
    for (const key of ownKeys) {
      if (FORBIDDEN_KEYS.has(key)) {
        throw new Error(`Forbidden property key '${key}' detected in ${label}.`);
      }
      inspectValueSafety((value as Record<string, unknown>)[key], depth + 1, `${label}.${key}`);
    }
  }
}

export function assertSafePlainObject(
  value: unknown,
  label = 'parameters'
): Record<string, unknown> {
  if (value === null || typeof value !== 'object' || Array.isArray(value)) {
    throw new TypeError(`${label} must be a plain JSON object.`);
  }
  const proto = Object.getPrototypeOf(value);
  if (proto !== null && proto !== Object.prototype) {
    throw new TypeError(`${label} must be a plain JSON object.`);
  }
  inspectValueSafety(value, 0, label);
  let serialized: string;
  try {
    serialized = JSON.stringify(value);
  } catch {
    throw new TypeError(`${label} must be JSON-serializable.`);
  }
  if (serialized.length > MAX_PAYLOAD_BYTES) {
    throw new RangeError(`${label} exceeds maximum serialized payload size (${MAX_PAYLOAD_BYTES} bytes).`);
  }
  return value as Record<string, unknown>;
}

function assertNonEmptyIdentifier(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new TypeError(`${fieldName} must be a non-empty string.`);
  }
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > MAX_IDENTIFIER_LENGTH) {
    throw new RangeError(
      `${fieldName} must be between 1 and ${MAX_IDENTIFIER_LENGTH} characters.`
    );
  }
  return trimmed;
}

function assertOptionalRating(value: unknown, fieldName: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new TypeError(`${fieldName} must be an integer between 1 and 10.`);
  }
  if (value < 1 || value > 10) {
    throw new RangeError(`${fieldName} must be between 1 and 10.`);
  }
  return value;
}

function assertOptionalWithinDays(value: unknown): number {
  if (value === undefined) return 30;
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new TypeError('withinDays must be an integer between 1 and 365.');
  }
  if (value < 1 || value > 365) {
    throw new RangeError('withinDays must be between 1 and 365.');
  }
  return value;
}

function assertOptionalIsoDate(value: unknown, fallback: string): string {
  if (value === undefined) return fallback;
  if (typeof value !== 'string' || value.trim().length === 0 || value.length > 64) {
    throw new TypeError('referenceDateUtc must be a valid ISO-8601 UTC timestamp string.');
  }
  if (Number.isNaN(Date.parse(value))) {
    throw new RangeError(`Invalid ISO-8601 date '${value}'.`);
  }
  return value.trim();
}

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
  const safe = assertSafePlainObject(params, 'classifyDeviationSeverity params');
  const deviationId = assertNonEmptyIdentifier(safe.deviationId, 'deviationId');
  const severityOverride = assertOptionalRating(safe.severity, 'severity');
  const occurrenceOverride = assertOptionalRating(safe.occurrence, 'occurrence');
  const detectionOverride = assertOptionalRating(safe.detection, 'detection');

  const deviation = dataset.deviations.find(
    (d) =>
      d.deviationId.toLowerCase() === deviationId.toLowerCase() ||
      d.jiraIssueKey.toLowerCase() === deviationId.toLowerCase()
  );

  if (!deviation) {
    if (
      severityOverride !== undefined &&
      occurrenceOverride !== undefined &&
      detectionOverride !== undefined
    ) {
      return assessFmeaRisk({
        deviationId,
        title: `Ad-hoc Deviation ${deviationId}`,
        severity: severityOverride,
        occurrence: occurrenceOverride,
        detection: detectionOverride
      });
    }
    throw new Error(`Deviation '${deviationId}' not found in TrialGuard registry.`);
  }

  return assessFmeaRisk(
    {
      deviationId: deviation.deviationId,
      title: deviation.title,
      severity: severityOverride ?? deviation.severity,
      occurrence: occurrenceOverride ?? deviation.occurrence,
      detection: detectionOverride ?? deviation.detection,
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
  const safe = assertSafePlainObject(params, 'verifyAuditHashChain params');
  const recordId = assertNonEmptyIdentifier(safe.recordId, 'recordId');

  const capa = dataset.capas.find(
    (c) =>
      c.capaId.toLowerCase() === recordId.toLowerCase() ||
      c.jiraIssueKey.toLowerCase() === recordId.toLowerCase()
  );

  if (!capa) {
    const dev = dataset.deviations.find(
      (d) =>
        d.deviationId.toLowerCase() === recordId.toLowerCase() ||
        d.jiraIssueKey.toLowerCase() === recordId.toLowerCase()
    );
    if (dev) {
      const linkedCapa = dataset.capas.find((c) => c.capaId === dev.linkedCapaId);
      if (linkedCapa) {
        return verifyHashChain(linkedCapa.capaId, linkedCapa.signatures, checkedAtUtc);
      }
    }
    throw new Error(`CAPA or deviation record '${recordId}' not found.`);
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
  const safe = assertSafePlainObject(params, 'auditSopExpirationRisk params');
  const withinDays = assertOptionalWithinDays(safe.withinDays);
  const refDate = assertOptionalIsoDate(safe.referenceDateUtc, DEMO_REFERENCE_DATE_UTC);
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
  const safe = assertSafePlainObject(params, 'generate21CFRPart11Report params');
  const protocolId = assertNonEmptyIdentifier(safe.protocolId, 'protocolId');
  const refDate = assertOptionalIsoDate(safe.referenceDateUtc, DEMO_REFERENCE_DATE_UTC);

  const protocolSops = dataset.sops.filter((s) =>
    s.linkedProtocolIds.includes(protocolId)
  );
  const protocolDeviations = dataset.deviations.filter(
    (d) => d.protocolId === protocolId
  );
  const protocolCapas = dataset.capas.filter((c) => c.protocolId === protocolId);

  if (protocolSops.length === 0 && protocolDeviations.length === 0 && protocolCapas.length === 0) {
    throw new Error(`No regulatory records found for protocol '${protocolId}'.`);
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
  // Allow-list the statuses that are safe for inspection instead of deny-listing known bad ones,
  // so any new or unexpected status (such as INVALID_RECORD) blocks readiness by default.
  const noExpiredOrTrainingGap = sopScan.findings.every(
    (f) => f.status === 'COMPLIANT' || f.status === 'EXPIRING_SOON'
  );
  const overallReadiness =
    allChainsValid && noExpiredOrTrainingGap ? 'INSPECTION_READY' : 'ACTION_REQUIRED';

  const markdownLines: string[] = [
    `# FDA / EMA Inspection Readiness Dossier — ${protocolId}`,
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
      adfHeading(1, `FDA / EMA Inspection Readiness Dossier — ${protocolId}`),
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
    protocolId,
    generatedAtUtc: refDate,
    overallReadiness,
    fmeaAssessments,
    chainVerifications,
    sopScan,
    markdown: markdownLines.join('\n'),
    adf
  };
}
