import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';

interface ForgeManifest {
  app: { id: string; description?: string; runtime: { name: string } };
  modules: {
    'jira:issuePanel': Array<{ key: string; resource: string }>;
    'confluence:contentBylineItem': Array<{ key: string; resource: string }>;
    'rovo:agent': Array<{ key: string; name: string; actions: string[] }>;
    action: Array<{ key: string; name: string; function: string; actionVerb: string }>;
    'rovo:mcp': Array<{ key: string; name: string; tools: string[] }>;
    function: Array<{ key: string; handler: string }>;
  };
  resources: Array<{ key: string; path: string }>;
  permissions: { scopes: string[] };
}

const manifestPath = resolve(process.cwd(), 'manifest.yml');
const manifest = yaml.load(readFileSync(manifestPath, 'utf8')) as ForgeManifest;

describe('Forge manifest.yml integrity', () => {
  it('declares a valid 2026 nodejs24.x runtime', () => {
    expect(manifest.app.id).toContain('ari:cloud:ecosystem::app/');
    expect(manifest.app.runtime.name).toBe('nodejs24.x');
  });

  it('registers Jira issuePanel and Confluence contentBylineItem sharing panel-ui', () => {
    expect(manifest.modules['jira:issuePanel']).toHaveLength(1);
    expect(manifest.modules['jira:issuePanel'][0].resource).toBe('panel-ui');
    expect(manifest.modules['confluence:contentBylineItem']).toHaveLength(1);
    expect(manifest.modules['confluence:contentBylineItem'][0].resource).toBe('panel-ui');
    expect(manifest.resources[0].path).toBe('static/panel/dist');
  });

  it('registers Rovo QA Officer agent with all 4 deterministic actions', () => {
    const agent = manifest.modules['rovo:agent'][0];
    expect(agent.name).toBe('TrialGuard QA Officer');
    expect(agent.name.length).toBeLessThanOrEqual(30);
    expect(agent.actions).toEqual([
      'classifyDeviationSeverity',
      'verifyAuditHashChain',
      'generate21CFRPart11Report',
      'auditSopExpirationRisk'
    ]);

    const actionKeys = new Set(manifest.modules.action.map((a) => a.key));
    for (const ref of agent.actions) {
      expect(actionKeys.has(ref)).toBe(true);
    }
  });

  it('registers Rovo MCP server with 4 typed GxP action tools and matching function handlers', () => {
    const mcp = manifest.modules['rovo:mcp'][0];
    expect(mcp.name.length).toBeLessThanOrEqual(30);
    expect(mcp.tools).toEqual([
      'evaluate-fmea-risk',
      'verify-cfr-chain',
      'scan-sop-compliance',
      'export-inspection-dossier'
    ]);

    const actionKeys = new Set(manifest.modules.action.map((a) => a.key));
    const functionKeys = new Set(manifest.modules.function.map((f) => f.key));
    for (const toolKey of mcp.tools) {
      expect(actionKeys.has(toolKey)).toBe(true);
    }
    for (const action of manifest.modules.action) {
      expect(functionKeys.has(action.function)).toBe(true);
    }
    for (const fn of manifest.modules.function) {
      expect(fn.key.length).toBeLessThanOrEqual(23);
    }
  });

  it('declares least-privilege Jira, Confluence, and Forge storage scopes', () => {
    expect(manifest.permissions.scopes).toEqual(
      expect.arrayContaining([
        'read:jira-work',
        'write:jira-work',
        'read:confluence-content.all',
        'storage:app'
      ])
    );
  });
});
