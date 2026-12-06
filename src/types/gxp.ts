/**
 * Core domain types for TrialGuard GxP regulatory compliance,
 * FDA 21 CFR Part 11 electronic signatures, ICH Q9 FMEA risk scoring,
 * and Teamwork Graph lineage.
 */

export type DeviationSeverityBand = 'Minor' | 'Major' | 'Critical';

export type SignatureMeaning =
  | 'Author'
  | 'QA_Review'
  | 'Clinical_Lead_Approval'
  | 'QP_Batch_Release'
  | 'CAPA_Effectiveness_Verification';

export interface ElectronicSignatureRecord {
  sequence: number;
  signatureId: string;
  recordId: string;
  signerId: string;
  signerName: string;
  signerRole: string;
  meaning: SignatureMeaning;
  timestampUtc: string;
  payloadSnapshot: string;
  previousHash: string;
  recordHash: string;
}

export interface HashChainBreak {
  sequence: number;
  signatureId: string;
  reason: 'PREVIOUS_HASH_MISMATCH' | 'RECORD_HASH_MISMATCH' | 'SEQUENCE_GAP' | 'RECORD_ID_MISMATCH';
  expectedHash: string;
  actualHash: string;
}

export interface HashChainVerificationResult {
  recordId: string;
  valid: boolean;
  totalLinks: number;
  verifiedLinks: number;
  genesisHash: string;
  headHash: string;
  breaks: HashChainBreak[];
  checkedAtUtc: string;
  regulationRef: string;
}

export interface FmeaInput {
  deviationId: string;
  title: string;
  severity: number; // 1-10
  occurrence: number; // 1-10
  detection: number; // 1-10
  patientSafetyImpact?: boolean;
  batchQuarantineRequired?: boolean;
}

export interface FmeaAssessment {
  deviationId: string;
  title: string;
  severity: number;
  occurrence: number;
  detection: number;
  rpn: number;
  classification: DeviationSeverityBand;
  containmentSlaHours: number;
  containmentDeadlineUtc: string;
  escalationRequired: boolean;
  regulatoryNotificationRequired: boolean;
  rationale: string;
}

export interface ControlledSop {
  sopId: string;
  title: string;
  version: string;
  confluencePageId: string;
  owner: string;
  effectiveDateUtc: string;
  expirationDateUtc: string;
  trainedOperators: number;
  requiredOperators: number;
  linkedProtocolIds: string[];
  standardRef: string;
}

export interface SopComplianceFinding {
  sopId: string;
  title: string;
  version: string;
  status: 'COMPLIANT' | 'EXPIRING_SOON' | 'EXPIRED' | 'TRAINING_GAP' | 'INVALID_RECORD';
  daysUntilExpiration: number;
  trainingCoveragePct: number;
  missingOperators: number;
  recommendedAction: string;
}

export interface SopComplianceScanResult {
  referenceDateUtc: string;
  withinDays: number;
  totalSops: number;
  compliantCount: number;
  atRiskCount: number;
  findings: SopComplianceFinding[];
}

export interface DeviationRecord {
  deviationId: string;
  jiraIssueKey: string;
  protocolId: string;
  linkedSopId: string;
  linkedCapaId: string;
  title: string;
  summary: string;
  siteId: string;
  detectedAtUtc: string;
  severity: number;
  occurrence: number;
  detection: number;
  patientSafetyImpact: boolean;
  batchQuarantineRequired: boolean;
  status: 'OPEN' | 'CONTAINED' | 'CAPA_IN_PROGRESS' | 'CLOSED_VERIFIED';
}

export interface CapaRecord {
  capaId: string;
  jiraIssueKey: string;
  protocolId: string;
  linkedDeviationIds: string[];
  linkedSopIds: string[];
  title: string;
  rootCauseSummary: string;
  effectivenessCriteria: string;
  owner: string;
  dueDateUtc: string;
  status: 'DRAFT' | 'ACTIVE' | 'VERIFICATION' | 'CLOSED';
  signatures: ElectronicSignatureRecord[];
}

export type GraphNodeType =
  | 'ClinicalProtocol'
  | 'ControlledSOP'
  | 'QualityDeviation'
  | 'CapaApprovalSignoff';

export type GraphEdgeType =
  | 'GOVERNS_SOP'
  | 'TRIGGERED_DEVIATION'
  | 'REQUIRES_CAPA'
  | 'APPROVED_BY_SIGNOFF';

export interface RegulatoryGraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  status: string;
  metadata: Record<string, string | number | boolean>;
}

export interface RegulatoryGraphEdge {
  id: string;
  source: string;
  target: string;
  relation: GraphEdgeType;
}

export interface RegulatoryLineageResult {
  rootId: string;
  nodes: RegulatoryGraphNode[];
  edges: RegulatoryGraphEdge[];
  orphanSops: string[];
  unverifiedCapas: string[];
}

export interface AdfNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: AdfNode[];
  text?: string;
  marks?: Array<{ type: string; attrs?: Record<string, unknown> }>;
}

export interface AdfDocument {
  version: 1;
  type: 'doc';
  content: AdfNode[];
}

export interface InspectionDossier {
  protocolId: string;
  generatedAtUtc: string;
  overallReadiness: 'INSPECTION_READY' | 'ACTION_REQUIRED';
  fmeaAssessments: FmeaAssessment[];
  chainVerifications: HashChainVerificationResult[];
  sopScan: SopComplianceScanResult;
  markdown: string;
  adf: AdfDocument;
}
