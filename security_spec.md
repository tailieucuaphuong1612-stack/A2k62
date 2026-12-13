# Security Specification — A2K62 Thanh Xuân Của Chúng Ta

## 1. Data Invariants
1. **Role Isolation & No Self-Promotion**: Users registering in `/users/{uid}` may only create documents with `role` in `['member', 'guest']`. Only verified admins (bootstrapped admin email `tailieucuaphuong1612@gmail.com` with `email_verified == true` or users in `/admins/{uid}`) may grant admin privileges or edit `/settings/site`.
2. **PII Split Collection**: Phone number, email, and home address are strictly stored in `/members/{memberId}/private/contact`. Non-owners and unauthenticated guests cannot read private contact docs unless `shareWithMembers == true` AND viewer is a verified class member.
3. **Time-Capsule Envelope Enforcement**: Sealed letter content lives in `/futureLetters/{letterId}/body/content`. Reading the body is strictly denied by Firestore rules until `request.time >= parent.openAt` (even for members), and private letters are restricted solely to `authorUid == request.auth.uid || isAdmin()`.
4. **Master Gate on Subcollections**: Every comment subcollection (`/posts/{postId}/comments`, `/photos/{photoId}/comments`, `/videos/{videoId}/comments`, `/timelineEvents/{eventId}/comments`) verifies the parent document exists via `exists()` / `get()` before granting access.
5. **Immutable Identity & Server Timestamps**: `createdAt` and `authorUid` / `createdBy` / `uploadedBy` are strictly validated against `request.time` and `request.auth.uid` on create and locked immutable on update.
6. **Strict Schema & No Shadow Fields**: Every write calls an `isValid[Entity]` helper enforcing `keys().hasAll(...)` and `keys().hasOnly(...)`, type checks, string `.size()` ceilings, and bounded list sizes.
7. **Secure List Queries**: No blanket `allow list: if isSignedIn();` on private collections. Every `allow list` validates `resource.data` (`isPublic == true`, `authorUid == request.auth.uid`, `visibility == 'class'`, or verified class membership).

## 2. The "Dirty Dozen" Adversarial Payloads (Must Return PERMISSION_DENIED)
1. **Self-Admin Escalation**: `PUT /users/attackerUid` with `{ role: "admin", ... }`.
2. **Shadow Field Injection on Post**: `POST /posts/p1` with valid fields plus `{ isVerifiedAdmin: true }`.
3. **Email Spoofing (Unverified Email)**: Authenticated token with `email: "tailieucuaphuong1612@gmail.com"` and `email_verified: false` writing `/settings/site`.
4. **PII Blanket Read**: Guest or non-owner member reading `/members/m1/private/contact` when `shareWithMembers == false`.
5. **Premature Time-Capsule Opening**: Member reading `/futureLetters/l1/body/content` when `openAt > request.time`.
6. **Private Letter Eavesdropping**: Member reading `/futureLetters/l2` where `visibility == "private"` and `authorUid != request.auth.uid`.
7. **ID Poisoning**: Creating `/posts/<200-char-junk-id-with-spaces>` violating `isValidId()`.
8. **Author Spoofing**: Creating `/posts/p2` with `authorUid: "victimUid"` when `request.auth.uid == "attackerUid"`.
9. **Timestamp Forgery**: Creating `/posts/p3` with backdated client `createdAt` not matching `request.time`.
10. **Immutable Field Tampering**: Updating `/posts/p1` to mutate `authorUid` or `createdAt`.
11. **Value Poisoning on Update**: Updating `/posts/p1` `reactionCounts` with a 500KB string or arbitrary keys instead of bounded integer map.
12. **Unauthorized Site Cover Hijack**: Regular `'member'` attempting to overwrite `/settings/site`.
