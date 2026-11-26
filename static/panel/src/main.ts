/**
 * TrialGuard GxP Custom UI Panel
 * Runs seamlessly inside Atlassian Forge Custom UI AND standalone in any browser.
 */

interface SignatureLink {
  sequence: number;
  signatureId: string;
  recordId: string;
  signerId: string;
  signerName: string;
  signerRole: string;
  meaning: string;
  timestampUtc: string;
  payloadSnapshot: string;
  previousHash: string;
  recordHash: string;
}

interface DeviationItem {
  deviationId: string;
  jiraIssueKey: string;
  protocolId: string;
  linkedSopId: string;
  linkedCapaId: string;
  title: string;
  severity: number;
  occurrence: number;
  detection: number;
  patientSafetyImpact: boolean;
  batchQuarantineRequired: boolean;
  status: string;
}

interface SopItem {
  sopId: string;
  title: string;
  version: string;
  status: 'COMPLIANT' | 'EXPIRING_SOON' | 'EXPIRED' | 'TRAINING_GAP';
  daysUntilExpiration: number;
  trainingCoveragePct: number;
  protocolIds: string[];
}

const GENESIS_HASH = '0'.repeat(64);

const PROTOCOLS = [
  { id: 'TG-ONC-304', label: 'TG-ONC-304 — Phase III Oncology Biologic Study' },
  { id: 'ISO-PUMP-200', label: 'ISO-PUMP-200 — SmartFlow Class II Infusion Pump' }
];

const DEVIATIONS: DeviationItem[] = [
  {
    deviationId: 'DEV-2026-041',
    jiraIssueKey: 'GXP-104',
    protocolId: 'TG-ONC-304',
    linkedSopId: 'SOP-COLD-012',
    linkedCapaId: 'CAPA-2026-014',
    title: 'Site-07 Biologic Refrigerator Excursion (+9.8C for 42 min)',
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
    severity: 3,
    occurrence: 3,
    detection: 4,
    patientSafetyImpact: false,
    batchQuarantineRequired: false,
    status: 'OPEN'
  }
];

const SOPS: SopItem[] = [
  {
    sopId: 'SOP-COLD-012',
    title: 'Investigational Product Cold-Chain Excursion & Quarantine',
    version: '4.2',
    status: 'EXPIRING_SOON',
    daysUntilExpiration: 13,
    trainingCoveragePct: 100,
    protocolIds: ['TG-ONC-304']
  },
  {
    sopId: 'SOP-CAPA-003',
    title: 'Deviation Triage, ICH Q9 FMEA Scoring & CAPA Closure',
    version: '3.1',
    status: 'COMPLIANT',
    daysUntilExpiration: 108,
    trainingCoveragePct: 100,
    protocolIds: ['TG-ONC-304', 'ISO-PUMP-200']
  },
  {
    sopId: 'SOP-DEV-019',
    title: 'Medical Device Firmware Verification & Occlusion Alarm Testing',
    version: '2.0',
    status: 'EXPIRED',
    daysUntilExpiration: -57,
    trainingCoveragePct: 79,
    protocolIds: ['ISO-PUMP-200']
  }
];

const SEED_SIGNATURES: Array<Omit<SignatureLink, 'sequence' | 'signatureId' | 'previousHash' | 'recordHash'>> = [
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
];

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

async function computeLinkHash(
  link: Omit<SignatureLink, 'recordHash'>
): Promise<string> {
  const canonical = JSON.stringify([
    link.sequence,
    link.signatureId,
    link.recordId,
    link.signerId,
    link.signerName,
    link.signerRole,
    link.meaning,
    link.timestampUtc,
    link.payloadSnapshot,
    link.previousHash
  ]);
  return sha256Hex(canonical);
}

async function buildInitialChain(): Promise<SignatureLink[]> {
  const chain: SignatureLink[] = [];
  for (let i = 0; i < SEED_SIGNATURES.length; i++) {
    const item = SEED_SIGNATURES[i];
    const sequence = i + 1;
    const previousHash = i === 0 ? GENESIS_HASH : chain[i - 1].recordHash;
    const signatureId = `SIG-${item.recordId}-${String(sequence).padStart(3, '0')}`;
    const unsigned = { ...item, sequence, signatureId, previousHash };
    const recordHash = await computeLinkHash(unsigned);
    chain.push({ ...unsigned, recordHash });
  }
  return chain;
}

async function verifyChain(chain: SignatureLink[]) {
  const brokenSequences = new Set<number>();
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < chain.length; i++) {
    const link = chain[i];
    const recomputed = await computeLinkHash({
      sequence: link.sequence,
      signatureId: link.signatureId,
      recordId: link.recordId,
      signerId: link.signerId,
      signerName: link.signerName,
      signerRole: link.signerRole,
      meaning: link.meaning,
      timestampUtc: link.timestampUtc,
      payloadSnapshot: link.payloadSnapshot,
      previousHash: link.previousHash
    });
    if (link.previousHash !== expectedPrev || link.recordHash !== recomputed) {
      brokenSequences.add(link.sequence);
    }
    expectedPrev = link.recordHash;
  }
  return {
    valid: brokenSequences.size === 0,
    brokenSequences
  };
}

function classifyFmea(s: number, o: number, d: number, patientSafety: boolean, quarantine: boolean) {
  const rpn = s * o * d;
  if (patientSafety || s >= 9 || rpn >= 200) {
    return { rpn, band: 'Critical', slaHours: 4, badge: 'danger' };
  }
  if (quarantine || rpn >= 80) {
    return { rpn, band: 'Major', slaHours: 24, badge: 'warn' };
  }
  return { rpn, band: 'Minor', slaHours: 72, badge: 'ok' };
}

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

interface AppState {
  selectedProtocol: string;
  selectedDeviationId: string;
  severity: number;
  occurrence: number;
  detection: number;
  tampered: boolean;
  baseChain: SignatureLink[];
  rovoOutput: string;
}

const state: AppState = {
  selectedProtocol: 'TG-ONC-304',
  selectedDeviationId: 'DEV-2026-041',
  severity: 8,
  occurrence: 5,
  detection: 6,
  tampered: false,
  baseChain: [],
  rovoOutput: 'Select a Rovo QA Officer action above to run deterministic GxP verification.'
};

function buildDossierMarkdown(chainValid: boolean): string {
  const protocol = state.selectedProtocol;
  const devs = DEVIATIONS.filter((d) => d.protocolId === protocol);
  const sops = SOPS.filter((s) => s.protocolIds.includes(protocol));
  const fmea = classifyFmea(state.severity, state.occurrence, state.detection, false, true);

  return [
    `# FDA / EMA Inspection Readiness Dossier — ${protocol}`,
    '',
    `- **Generated (UTC)**: ${new Date().toISOString()}`,
    `- **21 CFR Part 11 Chain Status**: ${chainValid ? 'VERIFIED (0 breaks)' : 'TAMPER_DETECTED'}`,
    `- **Active FMEA Simulation**: ${fmea.band} (RPN ${fmea.rpn}, Containment SLA ${fmea.slaHours}h)`,
    '',
    '## Deviations',
    ...devs.map((d) => `- ${d.deviationId} (${d.jiraIssueKey}): ${d.title} [${d.status}]`),
    '',
    '## Controlled SOPs',
    ...sops.map((s) => `- ${s.sopId} v${s.version}: ${s.title} [${s.status}, ${s.trainingCoveragePct}% trained]`)
  ].join('\n');
}

async function render(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;

  const activeChain = state.baseChain.map((link, idx) =>
    state.tampered && idx === 0
      ? { ...link, payloadSnapshot: `${link.payloadSnapshot}|TAMPERED_LOT=UNVERIFIED_RELEASE` }
      : link
  );

  const verification = await verifyChain(activeChain);
  const activeDev = DEVIATIONS.find((d) => d.deviationId === state.selectedDeviationId) ?? DEVIATIONS[0];
  const fmea = classifyFmea(
    state.severity,
    state.occurrence,
    state.detection,
    activeDev.patientSafetyImpact,
    activeDev.batchQuarantineRequired
  );

  const protocolSops = SOPS.filter((s) => s.protocolIds.includes(state.selectedProtocol));
  const protocolDevs = DEVIATIONS.filter((d) => d.protocolId === state.selectedProtocol);
  const dossierMd = buildDossierMarkdown(verification.valid);

  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <h1>TrialGuard GxP — Regulatory CAPA &amp; 21 CFR Part 11 Studio</h1>
          <p>Atlassian Forge + Rovo QA Officer + MCP + Teamwork Graph (Zero Paid LLM Usage)</p>
        </div>
        <div class="controls">
          <select id="protocol-select" aria-label="Clinical Protocol">
            ${PROTOCOLS.map(
              (p) =>
                `<option value="${p.id}" ${p.id === state.selectedProtocol ? 'selected' : ''}>${escapeHtml(p.label)}</option>`
            ).join('')}
          </select>
          <button id="export-dossier-btn" class="primary">Export Inspection Dossier (.md)</button>
        </div>
      </header>

      <section class="kpi-grid">
        <div class="kpi">
          <div class="label">21 CFR Part 11 Chain</div>
          <div class="value">
            <span class="badge ${verification.valid ? 'ok' : 'danger'}">
              ${verification.valid ? 'CRYPTOGRAPHICALLY VERIFIED' : 'TAMPER DETECTED'}
            </span>
          </div>
        </div>
        <div class="kpi">
          <div class="label">Active FMEA Risk Score</div>
          <div class="value">RPN ${fmea.rpn} <span class="badge ${fmea.badge}">${fmea.band} (${fmea.slaHours}h SLA)</span></div>
        </div>
        <div class="kpi">
          <div class="label">Controlled SOPs</div>
          <div class="value">${protocolSops.length} Governed</div>
        </div>
        <div class="kpi">
          <div class="label">Open / Contained Deviations</div>
          <div class="value">${protocolDevs.length} Tracked</div>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2>1. 21 CFR Part 11 Electronic-Signature Hash Chain</h2>
            <div class="controls">
              <button id="tamper-btn" class="${state.tampered ? 'ok' : 'danger'}">
                ${state.tampered ? 'Restore Authentic Chain' : 'Simulate Tamper'}
              </button>
            </div>
          </div>
          <div class="chain-list">
            ${activeChain
              .map((link) => {
                const isBroken = verification.brokenSequences.has(link.sequence);
                return `
                  <div class="chain-link ${isBroken ? 'broken' : ''}">
                    <div class="chain-meta">
                      <span>#${link.sequence} ${escapeHtml(link.meaning)} — ${escapeHtml(link.signerName)}</span>
                      <span class="badge ${isBroken ? 'danger' : 'ok'}">${isBroken ? 'HASH MISMATCH' : 'VALID'}</span>
                    </div>
                    <div class="mono">Payload: ${escapeHtml(link.payloadSnapshot)}</div>
                    <div class="mono">Prev: ${link.previousHash.slice(0, 20)}... | Hash: ${link.recordHash.slice(0, 20)}...</div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <h2>2. ICH Q9 FMEA Risk Matrix &amp; Containment Calculator</h2>
            <select id="dev-select" aria-label="Deviation">
              ${DEVIATIONS.map(
                (d) =>
                  `<option value="${d.deviationId}" ${d.deviationId === state.selectedDeviationId ? 'selected' : ''}>${d.deviationId} (${d.jiraIssueKey})</option>`
              ).join('')}
            </select>
          </div>
          <div class="slider-row">
            <label for="sev-range">Severity (S)</label>
            <input id="sev-range" type="range" min="1" max="10" value="${state.severity}" />
            <strong>${state.severity}</strong>
          </div>
          <div class="slider-row">
            <label for="occ-range">Occurrence (O)</label>
            <input id="occ-range" type="range" min="1" max="10" value="${state.occurrence}" />
            <strong>${state.occurrence}</strong>
          </div>
          <div class="slider-row">
            <label for="det-range">Detection (D)</label>
            <input id="det-range" type="range" min="1" max="10" value="${state.detection}" />
            <strong>${state.detection}</strong>
          </div>
          <div class="heatmap" aria-label="FMEA Risk Matrix">
            ${[2, 4, 6, 8, 10]
              .map((sevBand) => {
                const cellScore = sevBand * state.occurrence * state.detection;
                const cls = cellScore >= 200 ? 'heat-high' : cellScore >= 80 ? 'heat-med' : 'heat-low';
                const active = Math.abs(state.severity - sevBand) <= 1 ? 'heat-active' : '';
                return `<div class="heat-cell ${cls} ${active}">S~${sevBand}<br/>RPN ${cellScore}</div>`;
              })
              .join('')}
          </div>
          <p class="mono">Selected Deviation: ${escapeHtml(activeDev.title)} | Containment SLA: ${fmea.slaHours}h</p>
        </section>
      </div>

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2>3. Teamwork Graph — Controlled SOP &amp; CAPA Lineage</h2>
          </div>
          <div class="lineage-flow">
            <div class="lineage-col">
              <h3>Clinical Protocol</h3>
              <div class="node-chip"><strong>${escapeHtml(state.selectedProtocol)}</strong>Governs SOPs</div>
            </div>
            <div class="lineage-col">
              <h3>Controlled SOPs</h3>
              ${protocolSops
                .map(
                  (s) =>
                    `<div class="node-chip"><strong>${escapeHtml(s.sopId)} v${s.version}</strong>${escapeHtml(s.status)}</div>`
                )
                .join('')}
            </div>
            <div class="lineage-col">
              <h3>Quality Deviations</h3>
              ${protocolDevs
                .map(
                  (d) =>
                    `<div class="node-chip"><strong>${escapeHtml(d.deviationId)}</strong>${escapeHtml(d.jiraIssueKey)} (${d.status})</div>`
                )
                .join('')}
            </div>
            <div class="lineage-col">
              <h3>CAPA Signoffs</h3>
              <div class="node-chip"><strong>CAPA-2026-014</strong>${activeChain.length} Part 11 Signatures</div>
            </div>
          </div>
          <table class="sop-table" style="margin-top: 14px;">
            <thead>
              <tr><th>SOP ID</th><th>Status</th><th>Expiry (Days)</th><th>Training</th></tr>
            </thead>
            <tbody>
              ${SOPS.map(
                (s) => `
                  <tr>
                    <td><strong>${escapeHtml(s.sopId)}</strong> v${s.version}</td>
                    <td><span class="badge ${s.status === 'COMPLIANT' ? 'ok' : s.status === 'EXPIRING_SOON' ? 'warn' : 'danger'}">${s.status}</span></td>
                    <td>${s.daysUntilExpiration}d</td>
                    <td>${s.trainingCoveragePct}%</td>
                  </tr>
                `
              ).join('')}
            </tbody>
          </table>
        </section>

        <section class="card copilot-box">
          <div class="card-head">
            <h2>4. Rovo QA Officer &amp; MCP Tool Simulator</h2>
            <div class="controls">
              <button data-rovo="classify">classifyDeviationSeverity</button>
              <button data-rovo="verify">verifyAuditHashChain</button>
              <button data-rovo="sop">auditSopExpirationRisk</button>
              <button data-rovo="dossier">generate21CFRPart11Report</button>
            </div>
          </div>
          <pre>${escapeHtml(state.rovoOutput)}</pre>
          <h3 style="font-size: 0.85rem; margin: 12px 0 6px;">Inspection Dossier Preview (Markdown)</h3>
          <pre class="dossier-preview">${escapeHtml(dossierMd)}</pre>
        </section>
      </div>
    </div>
  `;

  document.getElementById('protocol-select')?.addEventListener('change', (e) => {
    state.selectedProtocol = (e.target as HTMLSelectElement).value;
    void render();
  });

  document.getElementById('dev-select')?.addEventListener('change', (e) => {
    const devId = (e.target as HTMLSelectElement).value;
    state.selectedDeviationId = devId;
    const found = DEVIATIONS.find((d) => d.deviationId === devId);
    if (found) {
      state.severity = found.severity;
      state.occurrence = found.occurrence;
      state.detection = found.detection;
    }
    void render();
  });

  document.getElementById('sev-range')?.addEventListener('input', (e) => {
    state.severity = Number((e.target as HTMLInputElement).value);
    void render();
  });
  document.getElementById('occ-range')?.addEventListener('input', (e) => {
    state.occurrence = Number((e.target as HTMLInputElement).value);
    void render();
  });
  document.getElementById('det-range')?.addEventListener('input', (e) => {
    state.detection = Number((e.target as HTMLInputElement).value);
    void render();
  });

  document.getElementById('tamper-btn')?.addEventListener('click', () => {
    state.tampered = !state.tampered;
    void render();
  });

  document.getElementById('export-dossier-btn')?.addEventListener('click', () => {
    const blob = new Blob([dossierMd], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `TrialGuard-${state.selectedProtocol}-Inspection-Dossier.md`;
    a.click();
    URL.revokeObjectURL(url);
  });

  document.querySelectorAll<HTMLButtonElement>('button[data-rovo]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const action = btn.dataset.rovo;
      if (action === 'classify') {
        state.rovoOutput = JSON.stringify(
          {
            action: 'classifyDeviationSeverity',
            deviationId: activeDev.deviationId,
            ...fmea
          },
          null,
          2
        );
      } else if (action === 'verify') {
        state.rovoOutput = JSON.stringify(
          {
            action: 'verifyAuditHashChain',
            recordId: 'CAPA-2026-014',
            valid: verification.valid,
            brokenSequences: Array.from(verification.brokenSequences),
            regulationRef: 'FDA 21 CFR Part 11 §11.10(e)'
          },
          null,
          2
        );
      } else if (action === 'sop') {
        state.rovoOutput = JSON.stringify(
          {
            action: 'auditSopExpirationRisk',
            atRiskSops: SOPS.filter((s) => s.status !== 'COMPLIANT')
          },
          null,
          2
        );
      } else {
        state.rovoOutput = dossierMd;
      }
      void render();
    });
  });
}

async function bootstrap(): Promise<void> {
  state.baseChain = await buildInitialChain();
  await render();
}

void bootstrap();
