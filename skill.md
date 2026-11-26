---
name: trialguard-gxp-mcp
description: >
  Use TrialGuard GxP's 4 deterministic regulatory compliance MCP tools to score
  deviations via ICH Q9 FMEA, verify FDA 21 CFR Part 11 SHA-256 signature chains,
  audit controlled SOP expiration/training risks, and export FDA/EMA inspection dossiers.
---

# TrialGuard GxP — MCP Agent Skill

## Available MCP Tools (`rovo:mcp` / `trialguard-mcp-server`)

### 1. `evaluate_fmea_risk`
Computes deterministic ICH Q9 FMEA Risk Priority Number (`Severity × Occurrence × Detection`), assigns `Minor` / `Major` / `Critical`, and returns mandatory containment SLA hours.

**Required arguments**:
- `deviationId` (string)
- `title` (string)
- `severity` (integer `1..10`)
- `occurrence` (integer `1..10`)
- `detection` (integer `1..10`)

**Optional arguments**:
- `patientSafetyImpact` (boolean)
- `batchQuarantineRequired` (boolean)

### 2. `verify_part11_chain`
Recomputes and verifies every SHA-256 link in a CAPA or deviation electronic-signature audit trail under FDA 21 CFR Part 11 §11.10(e).

**Required arguments**:
- `recordId` (string, e.g., `CAPA-2026-014`)

### 3. `scan_sop_compliance`
Scans controlled SOPs for overdue periodic reviews, upcoming expiration windows, and operator training-gap exposure.

**Optional arguments**:
- `withinDays` (integer `1..365`, default `30`)

### 4. `export_inspection_dossier`
Generates an inspection-ready FDA/EMA dossier in both Markdown and Atlassian Document Format (ADF) for a clinical protocol or medical device family.

**Required arguments**:
- `protocolId` (string, e.g., `TG-ONC-304`)
