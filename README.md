# TrialGuard GxP: Regulatory CAPA and 21 CFR Part 11 Studio

**GxP CAPA studio for clinical and device QA: Part 11 hash chains, ICH Q9 FMEA, and Forge Rovo/MCP.**

Compliance math stays in a deterministic TypeScript engine. Rovo, the Forge MCP bridge, and the in-app regulatory lineage model call that engine. This repo does not send CAPA text to a paid external LLM.

## Live Demo & Judge Resources

- **Interactive Custom UI preview (GitHub Pages):** [https://alphonshhhomenicmtu.github.io/trialguard-gxp-codegeist/](https://alphonshhhomenicmtu.github.io/trialguard-gxp-codegeist/) (HTTP 200 on 2026-11-27)
- **8-slide architecture deck (PDF):** [https://alphonshhhomenicmtu.github.io/trialguard-gxp-codegeist/trialguard-deck.pdf](https://alphonshhhomenicmtu.github.io/trialguard-gxp-codegeist/trialguard-deck.pdf) (HTTP 200 on 2026-11-27; local [`docs/trialguard-deck.pdf`](./docs/trialguard-deck.pdf), 998,563 bytes)
- **Narrated demo:** [`docs/demo-narrated-1080p.mp4`](./docs/demo-narrated-1080p.mp4). H.264 + AAC stereo, 68.0 s, 5,797,022 bytes, probed 2026-11-27. Public YouTube: https://www.youtube.com/watch?v=EorGWLyyMWY. The same filename on GitHub Pages returns HTTP 404. An earlier local cut, `docs/demo-1080p.mp4` (66.4 s, 5,622,207 bytes), is gitignored and is not the upload.
- **MCP and agent tool contract:** [`skill.md`](./skill.md)
- **Atlassian Cloud deployment:** [`DEPLOY_CHECKLIST.md`](./DEPLOY_CHECKLIST.md)

![TrialGuard GxP Interactive Studio Preview](./docs/screenshot-preview.png)

## Key Capabilities

1. **Tamper-Evident 21 CFR Part 11 Electronic-Signature Hash Chain (`src/compliance/hashChain.ts`)**
   - Cryptographically chains every `Author`, `Clinical_Lead_Approval`, and `QA_Review` electronic signature using deterministic SHA-256 digests (`FDA 21 CFR Part 11 §11.10(e) & §11.50`).
   - The Custom UI **Simulate Tamper** toggle flips a payload, a `previousHash` link, or a sequence gap, and the chain check fails on the next render. **Restore Authentic Chain** puts the fixture hashes back.

2. **Deterministic ICH Q9 FMEA & SOP Compliance Engine (`src/compliance/capaEngine.ts`)**
   - Computes `RPN = Severity × Occurrence × Detection`, assigns `Minor` (72h SLA), `Major` (24h SLA), or `Critical` (4h SLA) containment bands, and enforces patient-safety / batch-quarantine escalation rules.
   - Scans the in-app controlled SOP list for upcoming expirations, overdue periodic reviews, and operator training-gap exposure. It does not read Confluence.

3. **In-app regulatory lineage (`src/graph/regulatoryGraph.ts`)**
   - Maps `ClinicalProtocol -> ControlledSOP -> QualityDeviation -> CapaApprovalSignoff` on the clinical demo dataset and flags orphan SOPs or unsigned CAPAs. This is not a Teamwork Graph API read. The manifest does not declare a graph scope.

4. **Rovo QA Officer + 4 Typed MCP Tools (`src/rovo/regulatoryActions.ts`, `src/mcp/gxpTools.ts`)**
   - Exposes `classifyDeviationSeverity`, `verifyAuditHashChain`, `auditSopExpirationRisk`, and `generate21CFRPart11Report` (producing both **Markdown** and **Atlassian Document Format (ADF)** inspection packs).
   - Exposes 4 schema-validated MCP tools whose manifest keys are `evaluate-fmea-risk`, `verify-cfr-chain`, `scan-sop-compliance`, and `export-inspection-dossier`, documented in [skill.md](./skill.md). The Rovo action keys above stay camelCase. They are not aliases of the MCP keys.

## Architecture

```
manifest.yml (nodejs24.x)
 ├── jira:issuePanel & confluence:contentBylineItem  ──▶ static/panel/ (Vite + TS Custom UI)
 ├── rovo:agent ("TrialGuard QA Officer")            ──▶ src/rovo/regulatoryActions.ts
 ├── rovo:mcp ("TrialGuard GxP MCP Server")          ──▶ src/mcp/gxpTools.ts
 └── In-app lineage & compliance core                ──▶ src/compliance/ & src/graph/
```

## Quick Start (Local Build & Verification)

```bash
npm install
npm --prefix static/panel install
npm test    # Vitest. Verified 2026-12-06: 6 files, 45 passed, 45 total (Vitest 2.1.9)
npm run build
```

Security notes: the manifest declares no product or storage scopes because every module computes over the bundled dataset; Forge action handlers drop the platform-injected `payload.context` before strict schema validation; chain verification rejects signatures transplanted from another record (§11.70); and SOP records with malformed dates or training counts are reported as `INVALID_RECORD` and block `INSPECTION_READY`.

The long case in `tests/mcp-and-manifest.test.ts` runs `@forge/manifest` full validation and expects 0 errors and 0 warnings. A clean tree needs the extra `static/panel` install. ContextBridge and ClausePulse build the panel from the root `package.json` and do not.

To preview the Custom UI standalone in any browser without an Atlassian tenant:

```bash
npm --prefix static/panel run dev
```

For 3-minute Atlassian Cloud deployment steps, see [DEPLOY_CHECKLIST.md](./DEPLOY_CHECKLIST.md).

## License

MIT. See [LICENSE](./LICENSE).
