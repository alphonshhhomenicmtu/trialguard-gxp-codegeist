# TrialGuard GxP: Atlassian Forge deployment checklist

## Prerequisites
- Node.js `22.x` or `24.x` (`node -v`)
- Atlassian Forge CLI (`npm install -g @forge/cli`)
- Authenticated Atlassian Developer account (`forge login`)
- Target Jira + Confluence Cloud developer site

## Deployment Steps

1. **Install & Verify Locally (60s)**
   ```bash
   npm install
   npm --prefix static/panel install
   npm test    # expect 36 passed, 36 total
   npm run build
   ```

2. **Register App ID & Validate Manifest (45s)**
   ```bash
   forge register
   forge lint
   ```

3. **Deploy & Install on Jira + Confluence (75s)**
   ```bash
   forge deploy
   forge install --product jira
   forge install --product confluence
   ```

4. **Smoke-Test After Install**
   - Open any Jira issue and open the issue panel registered as `trialguard-capa-panel` (the `title` field in `manifest.yml`).
   - Click **Simulate Tamper** to confirm instant SHA-256 hash-chain break detection, then **Restore Authentic Chain**.
   - Open **Atlassian Rovo Chat**, select **TrialGuard Regulatory QA Officer**, and run:
     - `Verify the 21 CFR Part 11 electronic-signature hash chain for CAPA-2026-014.`
     - `Generate an FDA/EMA inspection readiness dossier for protocol TG-ONC-304.`
