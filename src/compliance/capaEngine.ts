import type {
  ControlledSop,
  DeviationSeverityBand,
  FmeaAssessment,
  FmeaInput,
  SopComplianceFinding,
  SopComplianceScanResult
} from '../types/gxp';

const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;

function clampRating(value: number, fieldName: string): number {
  if (!Number.isFinite(value) || value < 1 || value > 10) {
    throw new RangeError(`${fieldName} must be an integer between 1 and 10; received ${value}`);
  }
  return Math.round(value);
}

/**
 * Classifies a GxP quality deviation using deterministic ICH Q9 FMEA scoring:
 * RPN = Severity x Occurrence x Detection (range 1..1000).
 *
 * Escalation overrides:
 * - Patient safety impact or RPN >= 200 or Severity >= 9 -> Critical (4h containment)
 * - Batch quarantine required or RPN >= 80 -> Major (24h containment)
 * - Otherwise -> Minor (72h containment)
 */
export function assessFmeaRisk(
  input: FmeaInput,
  detectedAtUtc = new Date().toISOString()
): FmeaAssessment {
  const severity = clampRating(input.severity, 'severity');
  const occurrence = clampRating(input.occurrence, 'occurrence');
  const detection = clampRating(input.detection, 'detection');
  const rpn = severity * occurrence * detection;

  const patientSafety = Boolean(input.patientSafetyImpact);
  const batchQuarantine = Boolean(input.batchQuarantineRequired);

  let classification: DeviationSeverityBand;
  let containmentSlaHours: number;
  let escalationRequired: boolean;
  let regulatoryNotificationRequired: boolean;
  let rationale: string;

  if (patientSafety || severity >= 9 || rpn >= 200) {
    classification = 'Critical';
    containmentSlaHours = 4;
    escalationRequired = true;
    regulatoryNotificationRequired = patientSafety || severity >= 9;
    rationale = patientSafety
      ? `Critical due to direct patient safety exposure (RPN=${rpn}, S=${severity}).`
      : `Critical due to ICH Q9 threshold breach (RPN=${rpn}, S=${severity}).`;
  } else if (batchQuarantine || rpn >= 80) {
    classification = 'Major';
    containmentSlaHours = 24;
    escalationRequired = true;
    regulatoryNotificationRequired = false;
    rationale = batchQuarantine
      ? `Major due to mandatory batch/lot quarantine (RPN=${rpn}).`
      : `Major due to elevated FMEA RPN=${rpn} (80-199 band).`;
  } else {
    classification = 'Minor';
    containmentSlaHours = 72;
    escalationRequired = false;
    regulatoryNotificationRequired = false;
    rationale = `Minor quality event within routine CAPA monitoring band (RPN=${rpn} < 80).`;
  }

  const detectedMs = Date.parse(detectedAtUtc);
  const baseMs = Number.isNaN(detectedMs) ? Date.now() : detectedMs;
  const containmentDeadlineUtc = new Date(baseMs + containmentSlaHours * MS_PER_HOUR).toISOString();

  return {
    deviationId: input.deviationId,
    title: input.title,
    severity,
    occurrence,
    detection,
    rpn,
    classification,
    containmentSlaHours,
    containmentDeadlineUtc,
    escalationRequired,
    regulatoryNotificationRequired,
    rationale
  };
}

/**
 * Evaluates a single controlled SOP for expiration and operator training-gap exposure.
 */
export function evaluateSopCompliance(
  sop: ControlledSop,
  referenceDateUtc: string,
  withinDays = 30
): SopComplianceFinding {
  const refMs = Date.parse(referenceDateUtc);
  const expMs = Date.parse(sop.expirationDateUtc);

  // Fail closed: a controlled record we cannot evaluate is never reported as compliant.
  const integrityProblems: string[] = [];
  if (Number.isNaN(refMs)) integrityProblems.push('reference date is not a valid timestamp');
  if (Number.isNaN(expMs)) integrityProblems.push('expiration date is missing or malformed');
  if (!Number.isFinite(sop.requiredOperators) || !Number.isFinite(sop.trainedOperators)) {
    integrityProblems.push('operator training counts are not finite numbers');
  }
  if (integrityProblems.length > 0) {
    return {
      sopId: sop.sopId,
      title: sop.title,
      version: sop.version,
      status: 'INVALID_RECORD',
      daysUntilExpiration: 0,
      trainingCoveragePct: 0,
      missingOperators: 0,
      recommendedAction: `QA data-integrity hold: ${sop.sopId} cannot be evaluated (${integrityProblems.join('; ')}). Correct the controlled record before relying on it.`
    };
  }

  const daysUntilExpiration = Math.ceil((expMs - refMs) / MS_PER_DAY);

  const required = Math.max(1, sop.requiredOperators);
  const trained = Math.max(0, Math.min(sop.trainedOperators, required));
  const missingOperators = required - trained;
  const trainingCoveragePct = Math.round((trained / required) * 100);

  if (daysUntilExpiration < 0) {
    return {
      sopId: sop.sopId,
      title: sop.title,
      version: sop.version,
      status: 'EXPIRED',
      daysUntilExpiration,
      trainingCoveragePct,
      missingOperators,
      recommendedAction: `Immediate QA freeze: ${sop.sopId} expired ${Math.abs(daysUntilExpiration)} day(s) ago. Initiate periodic review before next batch/site activity.`
    };
  }

  if (missingOperators > 0) {
    return {
      sopId: sop.sopId,
      title: sop.title,
      version: sop.version,
      status: 'TRAINING_GAP',
      daysUntilExpiration,
      trainingCoveragePct,
      missingOperators,
      recommendedAction: `Restrict uncertified signoff: ${missingOperators} operator(s) lack documented training on ${sop.sopId} v${sop.version}.`
    };
  }

  if (daysUntilExpiration <= withinDays) {
    return {
      sopId: sop.sopId,
      title: sop.title,
      version: sop.version,
      status: 'EXPIRING_SOON',
      daysUntilExpiration,
      trainingCoveragePct,
      missingOperators,
      recommendedAction: `Schedule QA periodic review for ${sop.sopId} (${daysUntilExpiration} day(s) remaining).`
    };
  }

  return {
    sopId: sop.sopId,
    title: sop.title,
    version: sop.version,
    status: 'COMPLIANT',
    daysUntilExpiration,
    trainingCoveragePct,
    missingOperators,
    recommendedAction: 'No action required; periodic review and operator training are current.'
  };
}

/**
 * Scans all controlled SOPs against a reference date and lookahead window.
 */
export function scanSopCompliance(
  sops: readonly ControlledSop[],
  referenceDateUtc = new Date().toISOString(),
  withinDays = 30
): SopComplianceScanResult {
  const findings = sops.map((sop) => evaluateSopCompliance(sop, referenceDateUtc, withinDays));
  const compliantCount = findings.filter((f) => f.status === 'COMPLIANT').length;

  return {
    referenceDateUtc,
    withinDays,
    totalSops: sops.length,
    compliantCount,
    atRiskCount: sops.length - compliantCount,
    findings
  };
}
