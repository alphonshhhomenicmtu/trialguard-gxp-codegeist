import { createHash } from 'node:crypto';
import type {
  ElectronicSignatureRecord,
  HashChainBreak,
  HashChainVerificationResult,
  SignatureMeaning
} from '../types/gxp';

export const GENESIS_HASH = '0'.repeat(64);
export const PART_11_REGULATION_REF = 'FDA 21 CFR Part 11 §11.10(e) & §11.50';

export interface CreateSignatureInput {
  recordId: string;
  signerId: string;
  signerName: string;
  signerRole: string;
  meaning: SignatureMeaning;
  timestampUtc: string;
  payloadSnapshot: string;
}

/**
 * Computes a deterministic SHA-256 digest over canonicalized signature fields.
 * Field order is fixed so verification is reproducible across Node and browser runtimes.
 */
export function computeSignatureHash(fields: {
  sequence: number;
  signatureId: string;
  recordId: string;
  signerId: string;
  signerName: string;
  signerRole: string;
  meaning: SignatureMeaning;
  timestampUtc: string;
  payloadSnapshot: string;
  previousHash: string;
}): string {
  const canonical = JSON.stringify([
    fields.sequence,
    fields.signatureId,
    fields.recordId,
    fields.signerId,
    fields.signerName,
    fields.signerRole,
    fields.meaning,
    fields.timestampUtc,
    fields.payloadSnapshot,
    fields.previousHash
  ]);
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/**
 * Appends a new cryptographically linked electronic signature onto an existing chain.
 */
export function appendElectronicSignature(
  existingChain: readonly ElectronicSignatureRecord[],
  input: CreateSignatureInput
): ElectronicSignatureRecord {
  const sequence = existingChain.length + 1;
  const previousHash =
    existingChain.length === 0
      ? GENESIS_HASH
      : existingChain[existingChain.length - 1].recordHash;
  const signatureId = `SIG-${input.recordId}-${String(sequence).padStart(3, '0')}`;

  const recordHash = computeSignatureHash({
    sequence,
    signatureId,
    recordId: input.recordId,
    signerId: input.signerId,
    signerName: input.signerName,
    signerRole: input.signerRole,
    meaning: input.meaning,
    timestampUtc: input.timestampUtc,
    payloadSnapshot: input.payloadSnapshot,
    previousHash
  });

  return {
    sequence,
    signatureId,
    recordId: input.recordId,
    signerId: input.signerId,
    signerName: input.signerName,
    signerRole: input.signerRole,
    meaning: input.meaning,
    timestampUtc: input.timestampUtc,
    payloadSnapshot: input.payloadSnapshot,
    previousHash,
    recordHash
  };
}

/**
 * Builds a complete immutable signature chain from an ordered list of signature inputs.
 */
export function buildSignatureChain(
  inputs: readonly CreateSignatureInput[]
): ElectronicSignatureRecord[] {
  const chain: ElectronicSignatureRecord[] = [];
  for (const input of inputs) {
    chain.push(appendElectronicSignature(chain, input));
  }
  return chain;
}

/**
 * Verifies every link in a 21 CFR Part 11 electronic-signature hash chain.
 * Detects sequence gaps, broken previousHash links, and modified payload/metadata digests.
 */
export function verifyHashChain(
  recordId: string,
  chain: readonly ElectronicSignatureRecord[],
  checkedAtUtc = new Date().toISOString()
): HashChainVerificationResult {
  const breaks: HashChainBreak[] = [];
  let expectedPreviousHash = GENESIS_HASH;
  let verifiedLinks = 0;

  for (let idx = 0; idx < chain.length; idx++) {
    const link = chain[idx];
    const expectedSequence = idx + 1;
    let linkValid = true;

    // §11.70: a signature must stay linked to the record it was executed for.
    // A self-consistent chain transplanted from another record is not valid here.
    if (link.recordId !== recordId) {
      breaks.push({
        sequence: link.sequence,
        signatureId: link.signatureId,
        reason: 'RECORD_ID_MISMATCH',
        expectedHash: recordId,
        actualHash: String(link.recordId)
      });
      linkValid = false;
    }

    if (link.sequence !== expectedSequence) {
      breaks.push({
        sequence: link.sequence,
        signatureId: link.signatureId,
        reason: 'SEQUENCE_GAP',
        expectedHash: String(expectedSequence),
        actualHash: String(link.sequence)
      });
      linkValid = false;
    }

    if (link.previousHash !== expectedPreviousHash) {
      breaks.push({
        sequence: link.sequence,
        signatureId: link.signatureId,
        reason: 'PREVIOUS_HASH_MISMATCH',
        expectedHash: expectedPreviousHash,
        actualHash: link.previousHash
      });
      linkValid = false;
    }

    const recomputedHash = computeSignatureHash({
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

    if (link.recordHash !== recomputedHash) {
      breaks.push({
        sequence: link.sequence,
        signatureId: link.signatureId,
        reason: 'RECORD_HASH_MISMATCH',
        expectedHash: recomputedHash,
        actualHash: link.recordHash
      });
      linkValid = false;
    }

    if (linkValid) {
      verifiedLinks++;
    }
    expectedPreviousHash = link.recordHash;
  }

  return {
    recordId,
    valid: breaks.length === 0 && chain.length > 0,
    totalLinks: chain.length,
    verifiedLinks,
    genesisHash: GENESIS_HASH,
    headHash: chain.length > 0 ? chain[chain.length - 1].recordHash : GENESIS_HASH,
    breaks,
    checkedAtUtc,
    regulationRef: PART_11_REGULATION_REF
  };
}

/**
 * Returns a deep-cloned chain with a single field tampered at the target index
 * for live compliance demonstrations and verification testing.
 */
export function simulateChainTamper(
  chain: readonly ElectronicSignatureRecord[],
  targetIndex: number,
  tamperedPayloadSnapshot: string
): ElectronicSignatureRecord[] {
  return chain.map((item, idx) =>
    idx === targetIndex
      ? {
          ...item,
          payloadSnapshot: tamperedPayloadSnapshot
        }
      : { ...item }
  );
}
