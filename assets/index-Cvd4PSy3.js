(function(){const n=document.createElement("link").relList;if(n&&n.supports&&n.supports("modulepreload"))return;for(const t of document.querySelectorAll('link[rel="modulepreload"]'))r(t);new MutationObserver(t=>{for(const i of t)if(i.type==="childList")for(const u of i.addedNodes)u.tagName==="LINK"&&u.rel==="modulepreload"&&r(u)}).observe(document,{childList:!0,subtree:!0});function s(t){const i={};return t.integrity&&(i.integrity=t.integrity),t.referrerPolicy&&(i.referrerPolicy=t.referrerPolicy),t.crossOrigin==="use-credentials"?i.credentials="include":t.crossOrigin==="anonymous"?i.credentials="omit":i.credentials="same-origin",i}function r(t){if(t.ep)return;t.ep=!0;const i=s(t);fetch(t.href,i)}})();const $="0".repeat(64),R=[{id:"TG-ONC-304",label:"TG-ONC-304 — Phase III Oncology Biologic Study"},{id:"ISO-PUMP-200",label:"ISO-PUMP-200 — SmartFlow Class II Infusion Pump"}],p=[{deviationId:"DEV-2026-041",jiraIssueKey:"GXP-104",protocolId:"TG-ONC-304",linkedSopId:"SOP-COLD-012",linkedCapaId:"CAPA-2026-014",title:"Site-07 Biologic Refrigerator Excursion (+9.8C for 42 min)",severity:8,occurrence:5,detection:6,patientSafetyImpact:!1,batchQuarantineRequired:!0,status:"CAPA_IN_PROGRESS"},{deviationId:"DEV-2026-044",jiraIssueKey:"GXP-112",protocolId:"ISO-PUMP-200",linkedSopId:"SOP-DEV-019",linkedCapaId:"CAPA-2026-019",title:"False-Negative Occlusion Alarm on Firmware v2.3.9",severity:9,occurrence:4,detection:7,patientSafetyImpact:!0,batchQuarantineRequired:!0,status:"CONTAINED"},{deviationId:"DEV-2026-047",jiraIssueKey:"GXP-118",protocolId:"TG-ONC-304",linkedSopId:"SOP-CAPA-003",linkedCapaId:"CAPA-2026-014",title:"Missing Secondary Witness Initials on Paper Backup Log",severity:3,occurrence:3,detection:4,patientSafetyImpact:!1,batchQuarantineRequired:!1,status:"OPEN"}],m=[{sopId:"SOP-COLD-012",title:"Investigational Product Cold-Chain Excursion & Quarantine",version:"4.2",status:"EXPIRING_SOON",daysUntilExpiration:13,trainingCoveragePct:100,protocolIds:["TG-ONC-304"]},{sopId:"SOP-CAPA-003",title:"Deviation Triage, ICH Q9 FMEA Scoring & CAPA Closure",version:"3.1",status:"COMPLIANT",daysUntilExpiration:108,trainingCoveragePct:100,protocolIds:["TG-ONC-304","ISO-PUMP-200"]},{sopId:"SOP-DEV-019",title:"Medical Device Firmware Verification & Occlusion Alarm Testing",version:"2.0",status:"EXPIRED",daysUntilExpiration:-57,trainingCoveragePct:79,protocolIds:["ISO-PUMP-200"]}],b=[{recordId:"CAPA-2026-014",signerId:"usr-qa-01",signerName:"Dr. Elena Vance",signerRole:"Lead Clinical QA Specialist",meaning:"Author",timestampUtc:"2026-11-24T09:15:00.000Z",payloadSnapshot:"CAPA-2026-014|RootCause=Cold-chain telemetry probe drift +2.4C on Site-07|Containment=Quarantine Lot ONC-304-B7"},{recordId:"CAPA-2026-014",signerId:"usr-clin-02",signerName:"Marcus Chen, MD",signerRole:"Principal Clinical Safety Officer",meaning:"Clinical_Lead_Approval",timestampUtc:"2026-11-24T13:40:00.000Z",payloadSnapshot:"CAPA-2026-014|MedicalImpact=No subjects dosed from quarantined Lot ONC-304-B7|Approved=true"},{recordId:"CAPA-2026-014",signerId:"usr-qp-03",signerName:"Claire Moreau, PharmD",signerRole:"Qualified Person (QP)",meaning:"QA_Review",timestampUtc:"2026-11-25T11:05:00.000Z",payloadSnapshot:"CAPA-2026-014|SOP-COLD-012 recalibration verified across 14 clinical depots|Status=VERIFICATION"}];async function D(o){const n=new TextEncoder().encode(o),s=await crypto.subtle.digest("SHA-256",n);return Array.from(new Uint8Array(s)).map(r=>r.toString(16).padStart(2,"0")).join("")}async function E(o){const n=JSON.stringify([o.sequence,o.signatureId,o.recordId,o.signerId,o.signerName,o.signerRole,o.meaning,o.timestampUtc,o.payloadSnapshot,o.previousHash]);return D(n)}async function N(){const o=[];for(let n=0;n<b.length;n++){const s=b[n],r=n+1,t=n===0?$:o[n-1].recordHash,i=`SIG-${s.recordId}-${String(r).padStart(3,"0")}`,u={...s,sequence:r,signatureId:i,previousHash:t},g=await E(u);o.push({...u,recordHash:g})}return o}async function L(o){const n=new Set;let s=$;for(let r=0;r<o.length;r++){const t=o[r],i=await E({sequence:t.sequence,signatureId:t.signatureId,recordId:t.recordId,signerId:t.signerId,signerName:t.signerName,signerRole:t.signerRole,meaning:t.meaning,timestampUtc:t.timestampUtc,payloadSnapshot:t.payloadSnapshot,previousHash:t.previousHash});(t.previousHash!==s||t.recordHash!==i)&&n.add(t.sequence),s=t.recordHash}return{valid:n.size===0,brokenSequences:n}}function O(o,n,s,r,t){const i=o*n*s;return r||o>=9||i>=200?{rpn:i,band:"Critical",slaHours:4,badge:"danger"}:t||i>=80?{rpn:i,band:"Major",slaHours:24,badge:"warn"}:{rpn:i,band:"Minor",slaHours:72,badge:"ok"}}function d(o){return o.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;")}const a={selectedProtocol:"TG-ONC-304",selectedDeviationId:"DEV-2026-041",severity:8,occurrence:5,detection:6,tampered:!1,baseChain:[],rovoOutput:"Select a Rovo QA Officer action above to run deterministic GxP verification."};function T(o){const n=a.selectedProtocol,s=p.filter(i=>i.protocolId===n),r=m.filter(i=>i.protocolIds.includes(n)),t=O(a.severity,a.occurrence,a.detection,!1,!0);return[`# FDA / EMA Inspection Readiness Dossier — ${n}`,"",`- **Generated (UTC)**: ${new Date().toISOString()}`,`- **21 CFR Part 11 Chain Status**: ${o?"VERIFIED (0 breaks)":"TAMPER_DETECTED"}`,`- **Active FMEA Simulation**: ${t.band} (RPN ${t.rpn}, Containment SLA ${t.slaHours}h)`,"","## Deviations",...s.map(i=>`- ${i.deviationId} (${i.jiraIssueKey}): ${i.title} [${i.status}]`),"","## Controlled SOPs",...r.map(i=>`- ${i.sopId} v${i.version}: ${i.title} [${i.status}, ${i.trainingCoveragePct}% trained]`)].join(`
`)}async function v(){var I,f,P,S,y,C,A;const o=document.getElementById("app");if(!o)return;const n=a.baseChain.map((e,c)=>a.tampered&&c===0?{...e,payloadSnapshot:`${e.payloadSnapshot}|TAMPERED_LOT=UNVERIFIED_RELEASE`}:e),s=await L(n),r=p.find(e=>e.deviationId===a.selectedDeviationId)??p[0],t=O(a.severity,a.occurrence,a.detection,r.patientSafetyImpact,r.batchQuarantineRequired),i=m.filter(e=>e.protocolIds.includes(a.selectedProtocol)),u=p.filter(e=>e.protocolId===a.selectedProtocol),g=T(s.valid);o.innerHTML=`
    <div class="shell">
      <header class="topbar">
        <div class="brand">
          <h1>TrialGuard GxP — Regulatory CAPA &amp; 21 CFR Part 11 Studio</h1>
          <p>Atlassian Forge + Rovo QA Officer + MCP + Teamwork Graph (Zero Paid LLM Usage)</p>
        </div>
        <div class="controls">
          <select id="protocol-select" aria-label="Clinical Protocol">
            ${R.map(e=>`<option value="${e.id}" ${e.id===a.selectedProtocol?"selected":""}>${d(e.label)}</option>`).join("")}
          </select>
          <button id="export-dossier-btn" class="primary">Export Inspection Dossier (.md)</button>
        </div>
      </header>

      <section class="kpi-grid">
        <div class="kpi">
          <div class="label">21 CFR Part 11 Chain</div>
          <div class="value">
            <span class="badge ${s.valid?"ok":"danger"}">
              ${s.valid?"CRYPTOGRAPHICALLY VERIFIED":"TAMPER DETECTED"}
            </span>
          </div>
        </div>
        <div class="kpi">
          <div class="label">Active FMEA Risk Score</div>
          <div class="value">RPN ${t.rpn} <span class="badge ${t.badge}">${t.band} (${t.slaHours}h SLA)</span></div>
        </div>
        <div class="kpi">
          <div class="label">Controlled SOPs</div>
          <div class="value">${i.length} Governed</div>
        </div>
        <div class="kpi">
          <div class="label">Open / Contained Deviations</div>
          <div class="value">${u.length} Tracked</div>
        </div>
      </section>

      <div class="grid-2">
        <section class="card">
          <div class="card-head">
            <h2>1. 21 CFR Part 11 Electronic-Signature Hash Chain</h2>
            <div class="controls">
              <button id="tamper-btn" class="${a.tampered?"ok":"danger"}">
                ${a.tampered?"Restore Authentic Chain":"Simulate Tamper"}
              </button>
            </div>
          </div>
          <div class="chain-list">
            ${n.map(e=>{const c=s.brokenSequences.has(e.sequence);return`
                  <div class="chain-link ${c?"broken":""}">
                    <div class="chain-meta">
                      <span>#${e.sequence} ${d(e.meaning)} — ${d(e.signerName)}</span>
                      <span class="badge ${c?"danger":"ok"}">${c?"HASH MISMATCH":"VALID"}</span>
                    </div>
                    <div class="mono">Payload: ${d(e.payloadSnapshot)}</div>
                    <div class="mono">Prev: ${e.previousHash.slice(0,20)}... | Hash: ${e.recordHash.slice(0,20)}...</div>
                  </div>
                `}).join("")}
          </div>
        </section>

        <section class="card">
          <div class="card-head">
            <h2>2. ICH Q9 FMEA Risk Matrix &amp; Containment Calculator</h2>
            <select id="dev-select" aria-label="Deviation">
              ${p.map(e=>`<option value="${e.deviationId}" ${e.deviationId===a.selectedDeviationId?"selected":""}>${e.deviationId} (${e.jiraIssueKey})</option>`).join("")}
            </select>
          </div>
          <div class="slider-row">
            <label for="sev-range">Severity (S)</label>
            <input id="sev-range" type="range" min="1" max="10" value="${a.severity}" />
            <strong>${a.severity}</strong>
          </div>
          <div class="slider-row">
            <label for="occ-range">Occurrence (O)</label>
            <input id="occ-range" type="range" min="1" max="10" value="${a.occurrence}" />
            <strong>${a.occurrence}</strong>
          </div>
          <div class="slider-row">
            <label for="det-range">Detection (D)</label>
            <input id="det-range" type="range" min="1" max="10" value="${a.detection}" />
            <strong>${a.detection}</strong>
          </div>
          <div class="heatmap" aria-label="FMEA Risk Matrix">
            ${[2,4,6,8,10].map(e=>{const c=e*a.occurrence*a.detection,l=c>=200?"heat-high":c>=80?"heat-med":"heat-low",h=Math.abs(a.severity-e)<=1?"heat-active":"";return`<div class="heat-cell ${l} ${h}">S~${e}<br/>RPN ${c}</div>`}).join("")}
          </div>
          <p class="mono">Selected Deviation: ${d(r.title)} | Containment SLA: ${t.slaHours}h</p>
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
              <div class="node-chip"><strong>${d(a.selectedProtocol)}</strong>Governs SOPs</div>
            </div>
            <div class="lineage-col">
              <h3>Controlled SOPs</h3>
              ${i.map(e=>`<div class="node-chip"><strong>${d(e.sopId)} v${e.version}</strong>${d(e.status)}</div>`).join("")}
            </div>
            <div class="lineage-col">
              <h3>Quality Deviations</h3>
              ${u.map(e=>`<div class="node-chip"><strong>${d(e.deviationId)}</strong>${d(e.jiraIssueKey)} (${e.status})</div>`).join("")}
            </div>
            <div class="lineage-col">
              <h3>CAPA Signoffs</h3>
              <div class="node-chip"><strong>CAPA-2026-014</strong>${n.length} Part 11 Signatures</div>
            </div>
          </div>
          <table class="sop-table" style="margin-top: 14px;">
            <thead>
              <tr><th>SOP ID</th><th>Status</th><th>Expiry (Days)</th><th>Training</th></tr>
            </thead>
            <tbody>
              ${m.map(e=>`
                  <tr>
                    <td><strong>${d(e.sopId)}</strong> v${e.version}</td>
                    <td><span class="badge ${e.status==="COMPLIANT"?"ok":e.status==="EXPIRING_SOON"?"warn":"danger"}">${e.status}</span></td>
                    <td>${e.daysUntilExpiration}d</td>
                    <td>${e.trainingCoveragePct}%</td>
                  </tr>
                `).join("")}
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
          <pre>${d(a.rovoOutput)}</pre>
          <h3 style="font-size: 0.85rem; margin: 12px 0 6px;">Inspection Dossier Preview (Markdown)</h3>
          <pre class="dossier-preview">${d(g)}</pre>
        </section>
      </div>
    </div>
  `,(I=document.getElementById("protocol-select"))==null||I.addEventListener("change",e=>{a.selectedProtocol=e.target.value,v()}),(f=document.getElementById("dev-select"))==null||f.addEventListener("change",e=>{const c=e.target.value;a.selectedDeviationId=c;const l=p.find(h=>h.deviationId===c);l&&(a.severity=l.severity,a.occurrence=l.occurrence,a.detection=l.detection),v()}),(P=document.getElementById("sev-range"))==null||P.addEventListener("input",e=>{a.severity=Number(e.target.value),v()}),(S=document.getElementById("occ-range"))==null||S.addEventListener("input",e=>{a.occurrence=Number(e.target.value),v()}),(y=document.getElementById("det-range"))==null||y.addEventListener("input",e=>{a.detection=Number(e.target.value),v()}),(C=document.getElementById("tamper-btn"))==null||C.addEventListener("click",()=>{a.tampered=!a.tampered,v()}),(A=document.getElementById("export-dossier-btn"))==null||A.addEventListener("click",()=>{const e=new Blob([g],{type:"text/markdown;charset=utf-8"}),c=URL.createObjectURL(e),l=document.createElement("a");l.href=c,l.download=`TrialGuard-${a.selectedProtocol}-Inspection-Dossier.md`,l.click(),URL.revokeObjectURL(c)}),document.querySelectorAll("button[data-rovo]").forEach(e=>{e.addEventListener("click",()=>{const c=e.dataset.rovo;c==="classify"?a.rovoOutput=JSON.stringify({action:"classifyDeviationSeverity",deviationId:r.deviationId,...t},null,2):c==="verify"?a.rovoOutput=JSON.stringify({action:"verifyAuditHashChain",recordId:"CAPA-2026-014",valid:s.valid,brokenSequences:Array.from(s.brokenSequences),regulationRef:"FDA 21 CFR Part 11 §11.10(e)"},null,2):c==="sop"?a.rovoOutput=JSON.stringify({action:"auditSopExpirationRisk",atRiskSops:m.filter(l=>l.status!=="COMPLIANT")},null,2):a.rovoOutput=g,v()})})}async function M(){a.baseChain=await N(),await v()}M();
