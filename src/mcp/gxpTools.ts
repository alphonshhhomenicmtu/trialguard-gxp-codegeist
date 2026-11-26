import { assessFmeaRisk } from '../compliance/capaEngine.js';
import {
  handleAuditSopExpirationRisk,
  handleGenerate21CFRPart11Report,
  handleVerifyAuditHashChain
} from '../rovo/regulatoryActions.js';
import { getClinicalTrialDemoDataset } from '../data/clinicalTrialDataset.js';
import type { RegulatoryDatasetSnapshot } from '../graph/regulatoryGraph.js';

export interface McpToolSchema {
  name:
    | 'evaluate_fmea_risk'
    | 'verify_part11_chain'
    | 'scan_sop_compliance'
    | 'export_inspection_dossier';
  description: string;
  inputSchema: {
    type: 'object';
    properties: Record<string, { type: string; description: string; minimum?: number; maximum?: number }>;
    required: string[];
    additionalProperties: boolean;
  };
}

export const GXP_MCP_TOOLS: McpToolSchema[] = [
  {
    name: 'evaluate_fmea_risk',
    description:
      'Compute deterministic ICH Q9 FMEA Risk Priority Number (Severity x Occurrence x Detection), severity band, and mandatory containment SLA.',
    inputSchema: {
      type: 'object',
      properties: {
        deviationId: { type: 'string', description: 'Deviation identifier (e.g., DEV-2026-041)' },
        title: { type: 'string', description: 'Short clinical or device deviation title' },
        severity: { type: 'integer', description: 'Severity rating (1-10)', minimum: 1, maximum: 10 },
        occurrence: { type: 'integer', description: 'Occurrence rating (1-10)', minimum: 1, maximum: 10 },
        detection: { type: 'integer', description: 'Detection rating (1-10)', minimum: 1, maximum: 10 },
        patientSafetyImpact: { type: 'boolean', description: 'True if patient safety is directly impacted' },
        batchQuarantineRequired: { type: 'boolean', description: 'True if lot/batch quarantine is required' }
      },
      required: ['deviationId', 'title', 'severity', 'occurrence', 'detection'],
      additionalProperties: false
    }
  },
  {
    name: 'verify_part11_chain',
    description:
      'Verify the SHA-256 cryptographic electronic-signature hash chain for a CAPA or deviation record under FDA 21 CFR Part 11.',
    inputSchema: {
      type: 'object',
      properties: {
        recordId: { type: 'string', description: 'CAPA or deviation ID (e.g., CAPA-2026-014)' }
      },
      required: ['recordId'],
      additionalProperties: false
    }
  },
  {
    name: 'scan_sop_compliance',
    description:
      'Scan controlled SOPs for overdue periodic reviews, upcoming expirations, and operator training-gap exposure.',
    inputSchema: {
      type: 'object',
      properties: {
        withinDays: {
          type: 'integer',
          description: 'Lookahead window in days (1-365, default 30)',
          minimum: 1,
          maximum: 365
        }
      },
      required: [],
      additionalProperties: false
    }
  },
  {
    name: 'export_inspection_dossier',
    description:
      'Generate a complete FDA/EMA inspection readiness dossier (Markdown + ADF) for a clinical protocol or medical device family.',
    inputSchema: {
      type: 'object',
      properties: {
        protocolId: { type: 'string', description: 'Protocol or device family ID (e.g., TG-ONC-304)' }
      },
      required: ['protocolId'],
      additionalProperties: false
    }
  }
];

function validateMcpArguments(
  schema: McpToolSchema,
  args: Record<string, unknown>
): void {
  for (const req of schema.inputSchema.required) {
    if (args[req] === undefined || args[req] === null || args[req] === '') {
      throw new Error(`Missing required MCP parameter '${req}' for tool '${schema.name}'.`);
    }
  }

  for (const [key, value] of Object.entries(args)) {
    const prop = schema.inputSchema.properties[key];
    if (!prop && schema.inputSchema.additionalProperties === false) {
      throw new Error(`Unexpected parameter '${key}' for MCP tool '${schema.name}'.`);
    }
    if (!prop || value === undefined) continue;

    if (prop.type === 'string' && typeof value !== 'string') {
      throw new TypeError(`Parameter '${key}' must be a string.`);
    }
    if (prop.type === 'boolean' && typeof value !== 'boolean') {
      throw new TypeError(`Parameter '${key}' must be a boolean.`);
    }
    if (prop.type === 'integer') {
      if (typeof value !== 'number' || !Number.isInteger(value)) {
        throw new TypeError(`Parameter '${key}' must be an integer.`);
      }
      if (prop.minimum !== undefined && value < prop.minimum) {
        throw new RangeError(`Parameter '${key}' must be >= ${prop.minimum}.`);
      }
      if (prop.maximum !== undefined && value > prop.maximum) {
        throw new RangeError(`Parameter '${key}' must be <= ${prop.maximum}.`);
      }
    }
  }
}

/**
 * Executes one of the 4 typed TrialGuard GxP MCP tools with strict JSON Schema validation.
 */
export function executeMcpTool(
  toolName: string,
  rawArgs: Record<string, unknown> = {},
  dataset: RegulatoryDatasetSnapshot = getClinicalTrialDemoDataset()
): { tool: string; content: unknown } {
  const schema = GXP_MCP_TOOLS.find((t) => t.name === toolName);
  if (!schema) {
    throw new Error(`Unknown TrialGuard MCP tool '${toolName}'.`);
  }

  validateMcpArguments(schema, rawArgs);

  switch (schema.name) {
    case 'evaluate_fmea_risk':
      return {
        tool: schema.name,
        content: assessFmeaRisk({
          deviationId: rawArgs.deviationId as string,
          title: rawArgs.title as string,
          severity: rawArgs.severity as number,
          occurrence: rawArgs.occurrence as number,
          detection: rawArgs.detection as number,
          patientSafetyImpact: rawArgs.patientSafetyImpact as boolean | undefined,
          batchQuarantineRequired: rawArgs.batchQuarantineRequired as boolean | undefined
        })
      };

    case 'verify_part11_chain':
      return {
        tool: schema.name,
        content: handleVerifyAuditHashChain(
          { recordId: rawArgs.recordId as string },
          dataset
        )
      };

    case 'scan_sop_compliance':
      return {
        tool: schema.name,
        content: handleAuditSopExpirationRisk(
          { withinDays: (rawArgs.withinDays as number | undefined) ?? 30 },
          dataset
        )
      };

    case 'export_inspection_dossier':
      return {
        tool: schema.name,
        content: handleGenerate21CFRPart11Report(
          { protocolId: rawArgs.protocolId as string },
          dataset
        )
      };
  }
}
