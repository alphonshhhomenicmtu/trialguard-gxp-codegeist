import type {
  CapaRecord,
  ControlledSop,
  DeviationRecord,
  RegulatoryGraphEdge,
  RegulatoryGraphNode,
  RegulatoryLineageResult
} from '../types/gxp.js';

export interface RegulatoryDatasetSnapshot {
  protocols: Array<{ id: string; name: string; phase: string; status: string }>;
  sops: ControlledSop[];
  deviations: DeviationRecord[];
  capas: CapaRecord[];
}

/**
 * Teamwork Graph connector mapping:
 * ClinicalProtocol -> ControlledSOP -> QualityDeviation -> CapaApprovalSignoff.
 */
export function buildRegulatoryLineageGraph(
  dataset: RegulatoryDatasetSnapshot,
  rootId?: string
): RegulatoryLineageResult {
  const nodes: RegulatoryGraphNode[] = [];
  const edges: RegulatoryGraphEdge[] = [];
  const seenNodes = new Set<string>();
  const seenEdges = new Set<string>();

  const addNode = (node: RegulatoryGraphNode) => {
    if (!seenNodes.has(node.id)) {
      seenNodes.add(node.id);
      nodes.push(node);
    }
  };

  const addEdge = (edge: RegulatoryGraphEdge) => {
    if (!seenEdges.has(edge.id)) {
      seenEdges.add(edge.id);
      edges.push(edge);
    }
  };

  for (const protocol of dataset.protocols) {
    addNode({
      id: protocol.id,
      type: 'ClinicalProtocol',
      label: `${protocol.id} — ${protocol.name}`,
      status: protocol.status,
      metadata: { phase: protocol.phase }
    });
  }

  for (const sop of dataset.sops) {
    addNode({
      id: sop.sopId,
      type: 'ControlledSOP',
      label: `${sop.sopId} v${sop.version} — ${sop.title}`,
      status: 'CONTROLLED',
      metadata: {
        owner: sop.owner,
        expirationDateUtc: sop.expirationDateUtc,
        standardRef: sop.standardRef
      }
    });

    for (const protocolId of sop.linkedProtocolIds) {
      addEdge({
        id: `${protocolId}->${sop.sopId}`,
        source: protocolId,
        target: sop.sopId,
        relation: 'GOVERNS_SOP'
      });
    }
  }

  for (const dev of dataset.deviations) {
    addNode({
      id: dev.deviationId,
      type: 'QualityDeviation',
      label: `${dev.deviationId} (${dev.jiraIssueKey}) — ${dev.title}`,
      status: dev.status,
      metadata: {
        siteId: dev.siteId,
        rpn: dev.severity * dev.occurrence * dev.detection
      }
    });

    addEdge({
      id: `${dev.linkedSopId}->${dev.deviationId}`,
      source: dev.linkedSopId,
      target: dev.deviationId,
      relation: 'TRIGGERED_DEVIATION'
    });

    if (dev.linkedCapaId) {
      addEdge({
        id: `${dev.deviationId}->${dev.linkedCapaId}`,
        source: dev.deviationId,
        target: dev.linkedCapaId,
        relation: 'REQUIRES_CAPA'
      });
    }
  }

  for (const capa of dataset.capas) {
    addNode({
      id: capa.capaId,
      type: 'CapaApprovalSignoff',
      label: `${capa.capaId} (${capa.jiraIssueKey}) — ${capa.title}`,
      status: capa.status,
      metadata: {
        owner: capa.owner,
        signatureCount: capa.signatures.length,
        dueDateUtc: capa.dueDateUtc
      }
    });

    for (const devId of capa.linkedDeviationIds) {
      addEdge({
        id: `${devId}->${capa.capaId}`,
        source: devId,
        target: capa.capaId,
        relation: 'REQUIRES_CAPA'
      });
    }

    for (const sig of capa.signatures) {
      addNode({
        id: sig.signatureId,
        type: 'CapaApprovalSignoff',
        label: `${sig.meaning} by ${sig.signerName}`,
        status: 'SIGNED',
        metadata: {
          recordHashPrefix: sig.recordHash.slice(0, 12),
          timestampUtc: sig.timestampUtc
        }
      });
      addEdge({
        id: `${capa.capaId}->${sig.signatureId}`,
        source: capa.capaId,
        target: sig.signatureId,
        relation: 'APPROVED_BY_SIGNOFF'
      });
    }
  }

  const orphanSops = dataset.sops
    .filter((sop) => sop.linkedProtocolIds.length === 0)
    .map((sop) => sop.sopId);

  const unverifiedCapas = dataset.capas
    .filter((capa) => capa.signatures.length === 0)
    .map((capa) => capa.capaId);

  if (!rootId) {
    return {
      rootId: 'ALL',
      nodes,
      edges,
      orphanSops,
      unverifiedCapas
    };
  }

  // BFS subgraph traversal from rootId (both downstream and upstream connected component)
  const adjacency = new Map<string, Set<string>>();
  for (const edge of edges) {
    if (!adjacency.has(edge.source)) adjacency.set(edge.source, new Set());
    if (!adjacency.has(edge.target)) adjacency.set(edge.target, new Set());
    adjacency.get(edge.source)!.add(edge.target);
    adjacency.get(edge.target)!.add(edge.source);
  }

  const visited = new Set<string>();
  const queue: string[] = seenNodes.has(rootId) ? [rootId] : [];
  while (queue.length > 0) {
    const current = queue.shift()!;
    if (visited.has(current)) continue;
    visited.add(current);
    for (const neighbor of adjacency.get(current) ?? []) {
      if (!visited.has(neighbor)) {
        queue.push(neighbor);
      }
    }
  }

  return {
    rootId,
    nodes: nodes.filter((n) => visited.has(n.id)),
    edges: edges.filter((e) => visited.has(e.source) && visited.has(e.target)),
    orphanSops,
    unverifiedCapas
  };
}
