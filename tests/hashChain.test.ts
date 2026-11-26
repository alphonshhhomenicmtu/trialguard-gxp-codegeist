import { describe, expect, it } from 'vitest';
import {
  appendElectronicSignature,
  buildSignatureChain,
  GENESIS_HASH,
  PART_11_REGULATION_REF,
  simulateChainTamper,
  verifyHashChain
} from '../src/compliance/hashChain.js';

describe('FDA 21 CFR Part 11 SHA-256 electronic-signature hash chain', () => {
  const sampleInputs = [
    {
      recordId: 'CAPA-TEST-001',
      signerId: 'u1',
      signerName: 'Alice Mercer',
      signerRole: 'QA Specialist',
      meaning: 'Author' as const,
      timestampUtc: '2026-11-20T10:00:00.000Z',
      payloadSnapshot: 'Lot=A100|Quarantine=true'
    },
    {
      recordId: 'CAPA-TEST-001',
      signerId: 'u2',
      signerName: 'Dr. Ben Sato',
      signerRole: 'Qualified Person',
      meaning: 'QA_Review' as const,
      timestampUtc: '2026-11-20T14:30:00.000Z',
      payloadSnapshot: 'Lot=A100|StabilityCheck=PASS'
    }
  ];

  it('builds a valid genesis-linked chain and verifies every link', () => {
    const chain = buildSignatureChain(sampleInputs);
    expect(chain).toHaveLength(2);
    expect(chain[0].previousHash).toBe(GENESIS_HASH);
    expect(chain[1].previousHash).toBe(chain[0].recordHash);

    const result = verifyHashChain('CAPA-TEST-001', chain, '2026-11-27T00:00:00.000Z');
    expect(result.valid).toBe(true);
    expect(result.verifiedLinks).toBe(2);
    expect(result.breaks).toHaveLength(0);
    expect(result.regulationRef).toBe(PART_11_REGULATION_REF);
  });

  it('appends a new signature onto an existing chain without breaking prior links', () => {
    const initial = buildSignatureChain(sampleInputs);
    const appended = appendElectronicSignature(initial, {
      recordId: 'CAPA-TEST-001',
      signerId: 'u3',
      signerName: 'Claire Moreau',
      signerRole: 'Clinical Lead',
      meaning: 'Clinical_Lead_Approval',
      timestampUtc: '2026-11-21T09:00:00.000Z',
      payloadSnapshot: 'Lot=A100|FinalDisposition=RELEASED'
    });

    const fullChain = [...initial, appended];
    const result = verifyHashChain('CAPA-TEST-001', fullChain);
    expect(result.valid).toBe(true);
    expect(result.totalLinks).toBe(3);
    expect(result.headHash).toBe(appended.recordHash);
  });

  it('immediately detects payload tampering via simulateChainTamper', () => {
    const chain = buildSignatureChain(sampleInputs);
    const tampered = simulateChainTamper(chain, 0, 'Lot=A100|Quarantine=false');
    const result = verifyHashChain('CAPA-TEST-001', tampered);

    expect(result.valid).toBe(false);
    expect(result.breaks.some((b) => b.reason === 'RECORD_HASH_MISMATCH' && b.sequence === 1)).toBe(
      true
    );
  });

  it('detects broken previousHash links between signatures', () => {
    const chain = buildSignatureChain(sampleInputs);
    const brokenPrev = chain.map((link, idx) =>
      idx === 1 ? { ...link, previousHash: 'f'.repeat(64) } : link
    );
    const result = verifyHashChain('CAPA-TEST-001', brokenPrev);

    expect(result.valid).toBe(false);
    expect(
      result.breaks.some((b) => b.reason === 'PREVIOUS_HASH_MISMATCH' && b.sequence === 2)
    ).toBe(true);
  });

  it('detects sequence gaps and empty chains as invalid', () => {
    const emptyResult = verifyHashChain('CAPA-EMPTY', []);
    expect(emptyResult.valid).toBe(false);
    expect(emptyResult.totalLinks).toBe(0);

    const chain = buildSignatureChain(sampleInputs);
    const gapped = [chain[0], { ...chain[1], sequence: 5 }];
    const gapResult = verifyHashChain('CAPA-TEST-001', gapped);
    expect(gapResult.valid).toBe(false);
    expect(gapResult.breaks.some((b) => b.reason === 'SEQUENCE_GAP')).toBe(true);
  });
});
