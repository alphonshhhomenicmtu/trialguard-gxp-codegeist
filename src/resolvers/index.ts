import ResolverMod from '@forge/resolver';
import { assessFmeaRisk, scanSopCompliance } from '../compliance/capaEngine.js';
import { simulateChainTamper, verifyHashChain } from '../compliance/hashChain.js';
import {
  DEMO_REFERENCE_DATE_UTC,
  getClinicalTrialDemoDataset
} from '../data/clinicalTrialDataset.js';
import { buildRegulatoryLineageGraph } from '../graph/regulatoryGraph.js';
import { executeMcpTool, GXP_MCP_TOOLS, handleMcpJsonRpc } from '../mcp/gxpTools.js';
import {
  handleAuditSopExpirationRisk,
  handleClassifyDeviationSeverity,
  handleGenerate21CFRPart11Report,
  handleVerifyAuditHashChain
} from '../rovo/regulatoryActions.js';

type ResolverClass = typeof ResolverMod extends { default: infer D } ? D : typeof ResolverMod;
const ResolverCtor = (
  (ResolverMod as unknown as { default?: ResolverClass }).default ?? ResolverMod
) as new () => InstanceType<typeof ResolverMod['default']>;
const resolver = new ResolverCtor();

/**
 * Loads the full TrialGuard GxP workspace snapshot (with deterministic clinical-trial
 * dataset fallback when running outside an Atlassian Cloud Jira/Confluence tenant).
 */
export function getWorkspaceSnapshot(protocolId?: string) {
  const dataset = getClinicalTrialDemoDataset();
  const fmeaAssessments = dataset.deviations.map((dev) =>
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
  const chainVerifications = dataset.capas.map((capa) =>
    verifyHashChain(capa.capaId, capa.signatures, DEMO_REFERENCE_DATE_UTC)
  );
  const sopScan = scanSopCompliance(dataset.sops, DEMO_REFERENCE_DATE_UTC, 30);
  const graph = buildRegulatoryLineageGraph(dataset, protocolId);

  return {
    mode: 'atlassian-forge-with-demo-dataset',
    referenceDateUtc: DEMO_REFERENCE_DATE_UTC,
    protocols: dataset.protocols,
    deviations: dataset.deviations,
    capas: dataset.capas,
    sops: dataset.sops,
    fmeaAssessments,
    chainVerifications,
    sopScan,
    graph,
    mcpTools: GXP_MCP_TOOLS
  };
}

resolver.define('getWorkspaceSnapshot', ({ payload }: { payload: Record<string, unknown> }) => {
  const protocolId = typeof payload?.protocolId === 'string' ? payload.protocolId : undefined;
  return getWorkspaceSnapshot(protocolId);
});

resolver.define(
  'verifyChainWithOptionalTamper',
  ({ payload }: { payload: Record<string, unknown> }) => {
    const dataset = getClinicalTrialDemoDataset();
    const recordId =
      typeof payload?.recordId === 'string' ? payload.recordId : 'CAPA-2026-014';
    const simulateTamper = Boolean(payload?.simulateTamper);
    const capa = dataset.capas.find((c) => c.capaId === recordId) ?? dataset.capas[0];

    const chain = simulateTamper
      ? simulateChainTamper(
          capa.signatures,
          0,
          `${capa.signatures[0].payloadSnapshot}|TAMPERED_LOT=UNVERIFIED_RELEASE`
        )
      : capa.signatures;

    return {
      capaId: capa.capaId,
      tamperSimulated: simulateTamper,
      chain,
      verification: verifyHashChain(capa.capaId, chain, DEMO_REFERENCE_DATE_UTC)
    };
  }
);

resolver.define('evaluateFmea', ({ payload }: { payload: Record<string, unknown> }) => {
  return assessFmeaRisk({
    deviationId: String(payload?.deviationId ?? 'DEV-CUSTOM'),
    title: String(payload?.title ?? 'Ad-hoc Quality Deviation'),
    severity: Number(payload?.severity ?? 5),
    occurrence: Number(payload?.occurrence ?? 4),
    detection: Number(payload?.detection ?? 4),
    patientSafetyImpact: Boolean(payload?.patientSafetyImpact),
    batchQuarantineRequired: Boolean(payload?.batchQuarantineRequired)
  });
});

resolver.define(
  'generateInspectionDossier',
  ({ payload }: { payload: Record<string, unknown> }) => {
    const protocolId =
      typeof payload?.protocolId === 'string' ? payload.protocolId : 'TG-ONC-304';
    return handleGenerate21CFRPart11Report({ protocolId });
  }
);

resolver.define('executeMcpTool', ({ payload }: { payload: Record<string, unknown> }) => {
  const toolName = String(payload?.toolName ?? '');
  const args = (payload?.args ?? {}) as Record<string, unknown>;
  return executeMcpTool(toolName, args);
});

export const handler = resolver.getDefinitions();

// Rovo Agent Action Handlers (declared in manifest.yml)
export async function rovoClassifyDeviation(payload?: {
  deviationId: string;
  severity?: number;
  occurrence?: number;
  detection?: number;
}) {
  return handleClassifyDeviationSeverity(payload ?? ({} as { deviationId: string }));
}

export async function rovoVerifyHashChain(payload?: { recordId: string }) {
  return handleVerifyAuditHashChain(payload ?? ({} as { recordId: string }));
}

export async function rovoGenerateReport(payload?: { protocolId: string }) {
  return handleGenerate21CFRPart11Report(payload ?? ({} as { protocolId: string }));
}

export async function rovoAuditSopRisk(payload?: { withinDays?: number }) {
  return handleAuditSopExpirationRisk(payload ?? {});
}

// Atlassian Forge MCP Tool Action Handlers (declared in manifest.yml)
export async function mcpEvaluateFmeaRisk(payload?: Record<string, unknown>) {
  return executeMcpTool('evaluate_fmea_risk', payload ?? {});
}

export async function mcpVerifyPart11Chain(payload?: Record<string, unknown>) {
  return executeMcpTool('verify_part11_chain', payload ?? {});
}

export async function mcpScanSopCompliance(payload?: Record<string, unknown>) {
  return executeMcpTool('scan_sop_compliance', payload ?? {});
}

export async function mcpExportInspectionDossier(payload?: Record<string, unknown>) {
  return executeMcpTool('export_inspection_dossier', payload ?? {});
}

export async function mcpHandler(
  payload?:
    | {
        jsonrpc?: string;
        id?: string | number | null;
        method?: string;
        params?: Record<string, unknown>;
        action?: 'list_tools' | 'call_tool';
        toolName?: string;
        arguments?: Record<string, unknown>;
      }
    | unknown
) {
  if (payload && typeof payload === 'object' && 'jsonrpc' in payload) {
    return handleMcpJsonRpc(payload);
  }
  const legacy = (payload ?? {}) as {
    action?: 'list_tools' | 'call_tool';
    toolName?: string;
    arguments?: Record<string, unknown>;
  };
  if (legacy.action === 'list_tools') {
    return { tools: GXP_MCP_TOOLS };
  }
  return executeMcpTool(legacy.toolName ?? '', legacy.arguments ?? {});
}
