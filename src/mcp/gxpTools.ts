import { assessFmeaRisk } from '../compliance/capaEngine.js';
import {
  assertSafePlainObject,
  handleAuditSopExpirationRisk,
  handleGenerate21CFRPart11Report,
  handleVerifyAuditHashChain
} from '../rovo/regulatoryActions.js';
import { getClinicalTrialDemoDataset } from '../data/clinicalTrialDataset.js';
import type { RegulatoryDatasetSnapshot } from '../graph/regulatoryGraph.js';

export const MCP_PROTOCOL_VERSION = '2025-03-26';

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

export interface McpJsonRpcRequest {
  jsonrpc: '2.0';
  id: string | number | null;
  method: string;
  params?: Record<string, unknown>;
}

export interface McpJsonRpcResponse {
  jsonrpc: '2.0';
  id: string | number | null;
  result?: unknown;
  error?: {
    code: number;
    message: string;
    data?: unknown;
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
  rawArgs: unknown
): Record<string, unknown> {
  const args = assertSafePlainObject(rawArgs, `arguments for '${schema.name}'`);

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

    if (prop.type === 'string') {
      if (typeof value !== 'string') {
        throw new TypeError(`Parameter '${key}' must be a string.`);
      }
      if (value.trim().length === 0) {
        throw new Error(`Parameter '${key}' must not be blank.`);
      }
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

  return args;
}

/**
 * Executes one of the 4 typed TrialGuard GxP MCP tools with strict JSON Schema validation.
 */
export function executeMcpTool(
  toolName: string,
  rawArgs: unknown = {},
  dataset: RegulatoryDatasetSnapshot = getClinicalTrialDemoDataset()
): { tool: string; content: unknown } {
  if (typeof toolName !== 'string' || toolName.trim().length === 0 || toolName.length > 128) {
    throw new TypeError('MCP toolName must be a non-empty string.');
  }

  const schema = GXP_MCP_TOOLS.find((t) => t.name === toolName);
  if (!schema) {
    throw new Error(`Unknown TrialGuard MCP tool '${toolName}'.`);
  }

  const args = validateMcpArguments(schema, rawArgs);

  switch (schema.name) {
    case 'evaluate_fmea_risk':
      return {
        tool: schema.name,
        content: assessFmeaRisk({
          deviationId: (args.deviationId as string).trim(),
          title: (args.title as string).trim(),
          severity: args.severity as number,
          occurrence: args.occurrence as number,
          detection: args.detection as number,
          patientSafetyImpact: args.patientSafetyImpact as boolean | undefined,
          batchQuarantineRequired: args.batchQuarantineRequired as boolean | undefined
        })
      };

    case 'verify_part11_chain':
      return {
        tool: schema.name,
        content: handleVerifyAuditHashChain(
          { recordId: args.recordId as string },
          dataset
        )
      };

    case 'scan_sop_compliance':
      return {
        tool: schema.name,
        content: handleAuditSopExpirationRisk(
          { withinDays: (args.withinDays as number | undefined) ?? 30 },
          dataset
        )
      };

    case 'export_inspection_dossier':
      return {
        tool: schema.name,
        content: handleGenerate21CFRPart11Report(
          { protocolId: args.protocolId as string },
          dataset
        )
      };
  }
}

function extractValidRpcId(rawId: unknown): { valid: boolean; id: string | number | null } {
  if (rawId === undefined || rawId === null) {
    return { valid: true, id: null };
  }
  if (typeof rawId === 'string') {
    return rawId.length <= 256 ? { valid: true, id: rawId } : { valid: false, id: null };
  }
  if (typeof rawId === 'number' && Number.isFinite(rawId)) {
    return { valid: true, id: rawId };
  }
  return { valid: false, id: null };
}

/**
 * Hardened JSON-RPC 2.0 MCP server dispatcher supporting initialize, ping,
 * tools/list, and tools/call with zero unhandled exceptions.
 */
export function handleMcpJsonRpc(
  request: McpJsonRpcRequest | unknown,
  dataset: RegulatoryDatasetSnapshot = getClinicalTrialDemoDataset()
): McpJsonRpcResponse {
  let id: string | number | null = null;
  try {
    let envelope: Record<string, unknown>;
    try {
      envelope = assertSafePlainObject(request, 'JSON-RPC request');
    } catch (err) {
      return {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32600,
          message: `Invalid Request: ${err instanceof Error ? err.message : 'Request must be a JSON object.'}`
        }
      };
    }

    const parsedId = extractValidRpcId(envelope.id);
    if (!parsedId.valid) {
      return {
        jsonrpc: '2.0',
        id: null,
        error: {
          code: -32600,
          message: 'Invalid Request: id must be a string, finite number, or null.'
        }
      };
    }
    id = parsedId.id;

    if (envelope.jsonrpc !== '2.0') {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32600, message: 'Invalid Request: jsonrpc must be "2.0".' }
      };
    }

    if (
      typeof envelope.method !== 'string' ||
      envelope.method.trim().length === 0 ||
      envelope.method.length > 128
    ) {
      return {
        jsonrpc: '2.0',
        id,
        error: { code: -32600, message: 'Invalid Request: method must be a non-empty string.' }
      };
    }

    const method = envelope.method;

    if (method === 'initialize') {
      if (envelope.params !== undefined) {
        try {
          assertSafePlainObject(envelope.params, 'initialize params');
        } catch (err) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32602,
              message: `Invalid params: ${err instanceof Error ? err.message : 'params must be an object.'}`
            }
          };
        }
      }
      return {
        jsonrpc: '2.0',
        id,
        result: {
          protocolVersion: MCP_PROTOCOL_VERSION,
          capabilities: {
            tools: { listChanged: false }
          },
          serverInfo: {
            name: 'trialguard-mcp-server',
            version: '1.0.0'
          }
        }
      };
    }

    if (method === 'notifications/initialized') {
      return {
        jsonrpc: '2.0',
        id,
        result: { acknowledged: true }
      };
    }

    if (method === 'ping') {
      return {
        jsonrpc: '2.0',
        id,
        result: {}
      };
    }

    if (method === 'tools/list') {
      if (envelope.params !== undefined) {
        try {
          assertSafePlainObject(envelope.params, 'tools/list params');
        } catch (err) {
          return {
            jsonrpc: '2.0',
            id,
            error: {
              code: -32602,
              message: `Invalid params: ${err instanceof Error ? err.message : 'params must be an object.'}`
            }
          };
        }
      }
      return {
        jsonrpc: '2.0',
        id,
        result: { tools: GXP_MCP_TOOLS }
      };
    }

    if (method === 'tools/call') {
      let params: Record<string, unknown>;
      try {
        params = assertSafePlainObject(envelope.params, 'tools/call params');
      } catch (err) {
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32602,
            message: `Invalid params: ${err instanceof Error ? err.message : 'params must be a plain object.'}`
          }
        };
      }

      const toolName = typeof params.name === 'string' ? params.name.trim() : '';
      if (!toolName) {
        return {
          jsonrpc: '2.0',
          id,
          error: { code: -32602, message: 'Invalid params: tool name is required.' }
        };
      }

      const schema = GXP_MCP_TOOLS.find((t) => t.name === toolName);
      if (!schema) {
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32601,
            message: `Unknown TrialGuard MCP tool '${toolName}'.`
          }
        };
      }

      const rawArgs = params.arguments === undefined ? {} : params.arguments;
      try {
        const output = executeMcpTool(toolName, rawArgs, dataset);
        return {
          jsonrpc: '2.0',
          id,
          result: {
            tool: output.tool,
            content: [{ type: 'text', text: JSON.stringify(output.content) }],
            structuredContent: output.content
          }
        };
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Invalid MCP tool parameters.';
        return {
          jsonrpc: '2.0',
          id,
          error: {
            code: -32602,
            message: `Invalid params: ${message}`
          }
        };
      }
    }

    return {
      jsonrpc: '2.0',
      id,
      error: { code: -32601, message: `Method not found: ${method}` }
    };
  } catch (err) {
    return {
      jsonrpc: '2.0',
      id,
      error: {
        code: -32603,
        message: err instanceof Error ? err.message : 'Internal JSON-RPC error.'
      }
    };
  }
}
