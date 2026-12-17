/**
 * Security Rule Verification Suite for KA-ANPR Command
 * Verifies the "Dirty Dozen" adversarial payloads against firestore.rules
 * when run against the Firebase Rules Unit Testing Emulator.
 */
export const DIRTY_DOZEN_CASES = [
  { id: 1, name: 'Unauthenticated write to vehicles', expected: 'PERMISSION_DENIED' },
  { id: 2, name: 'Unverified email write to vehicles', expected: 'PERMISSION_DENIED' },
  { id: 3, name: 'Identity spoofing via mismatched ownerId', expected: 'PERMISSION_DENIED' },
  { id: 4, name: 'Shadow field injection on vehicle create', expected: 'PERMISSION_DENIED' },
  { id: 5, name: 'Out-of-state plate injection (MH/TN)', expected: 'PERMISSION_DENIED' },
  { id: 6, name: 'Oversized or malformed document ID poisoning', expected: 'PERMISSION_DENIED' },
  { id: 7, name: 'Client-forged createdAt timestamp', expected: 'PERMISSION_DENIED' },
  { id: 8, name: 'Mutating immutable ownerId on update', expected: 'PERMISSION_DENIED' },
  { id: 9, name: 'Reopening SEIZED terminal hq_alerts state', expected: 'PERMISSION_DENIED' },
  { id: 10, name: 'Oversized officerNotes / invalid enum poisoning', expected: 'PERMISSION_DENIED' },
  { id: 11, name: 'Mutating immutable scan_logs audit record', expected: 'PERMISSION_DENIED' },
  { id: 12, name: 'Unscoped list query scraping across users', expected: 'PERMISSION_DENIED' },
] as const;
