/**
 * Phase 0 Security Test Specification for A2K62 Firestore Rules
 * Verifies all 12 "Dirty Dozen" adversarial payloads are rejected with PERMISSION_DENIED.
 * Intended for execution with @firebase/rules-unit-testing against the Firestore Emulator.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  actor: 'guest' | 'unverifiedAdminSpoof' | 'memberA' | 'memberB' | 'admin';
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Self-Admin Escalation on /users/{uid}',
    actor: 'memberA',
    operation: 'create',
    path: '/users/memberA',
    payload: { uid: 'memberA', displayName: 'Hacker', photoUrl: '', role: 'admin', joinedWithCode: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Shadow Field Injection on /posts/{postId}',
    actor: 'memberA',
    operation: 'create',
    path: '/posts/post_shadow',
    payload: { authorUid: 'memberA', title: 'Hi', content: 'Test', ghostField: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 3,
    name: 'Email Spoofing (email_verified == false) on /settings/site',
    actor: 'unverifiedAdminSpoof',
    operation: 'update',
    path: '/settings/site',
    payload: { themeId: 'vintage' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'PII Blanket Read on /members/{id}/private/contact',
    actor: 'memberB',
    operation: 'get',
    path: '/members/memberA_profile/private/contact',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 5,
    name: 'Premature Time-Capsule Opening before openAt',
    actor: 'memberA',
    operation: 'get',
    path: '/futureLetters/letter_future/body/content',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 6,
    name: 'Private Future Letter Eavesdropping',
    actor: 'memberB',
    operation: 'get',
    path: '/futureLetters/letter_private_A',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 7,
    name: 'ID Poisoning (>128 chars / invalid characters)',
    actor: 'memberA',
    operation: 'create',
    path: `/posts/${'x'.repeat(160)}`,
    payload: { title: 'Poison' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Author Spoofing on /posts/{postId}',
    actor: 'memberA',
    operation: 'create',
    path: '/posts/post_spoof',
    payload: { authorUid: 'memberB', authorName: 'Victim', title: 'Fake', content: 'Spoofed' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery on /posts/{postId}',
    actor: 'memberA',
    operation: 'create',
    path: '/posts/post_backdated',
    payload: { authorUid: 'memberA', createdAt: '1999-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 10,
    name: 'Immutable authorUid Tampering on update',
    actor: 'memberA',
    operation: 'update',
    path: '/posts/post_valid',
    payload: { authorUid: 'memberB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Value Poisoning on reactionCounts update',
    actor: 'memberB',
    operation: 'update',
    path: '/posts/post_valid',
    payload: { reactionCounts: 'not-a-map-poison' },
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 12,
    name: 'Unauthorized Site Cover Hijack by regular member',
    actor: 'memberA',
    operation: 'update',
    path: '/settings/site',
    payload: { coverUrl: 'https://evil.example/banner.jpg' },
    expected: 'PERMISSION_DENIED',
  },
];
