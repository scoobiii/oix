# Firestore Security Specification — ParametrIX OIX

## 1. Data Invariants
1. Default-deny catch-all rule (`match /{document=**} { allow read, write: if false; }`) is always first.
2. Every document in `agents`, `lessonPlans`, and `oixActions` requires `request.auth != null` and `request.auth.token.email_verified == true`.
3. Every `ownerUid` must equal `request.auth.uid` on `create`, and must remain immutable (`incoming().ownerUid == existing().ownerUid`) on `update`.
4. All `createdAt` and `updatedAt` timestamps must match server `request.time`.
5. `lessonPlans` on `create` must verify parent `agents/$(incoming().agentId)` exists and belongs to `request.auth.uid` (`get(...).data.ownerUid == request.auth.uid`).
6. All IDs (`agentId`, `planId`, `actionId`) must pass `isValidId()` (`^[a-zA-Z0-9_\-]+$`, <= 128 chars).
7. Every string has strict `.size()` upper bounds, and `hasOnly` / `affectedKeys().hasOnly(...)` blocks shadow fields.
8. PII (`googleEmail`) is readable only by the document `ownerUid` or verified admin (`isAdmin()`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated `get` / `list` / `create` on `/agents/dra-clara` -> DENIED.
2. Unverified email (`email_verified == false`) attempting `create` on `/agents/dra-clara` -> DENIED.
3. Spoofed `ownerUid` (`ownerUid: "victim_uid"`) during `create` on `/agents/dra-clara` -> DENIED.
4. Ghost/shadow field (`isAdmin: true` or `extraSecret: 1`) on `create` or `update` -> DENIED.
5. Client-forged timestamp (`createdAt != request.time`) on `create` -> DENIED.
6. Non-owner reading `/agents/other_user_agent` (PII leak attempt) -> DENIED.
7. Blanket `list` without matching `resource.data.ownerUid == request.auth.uid` -> DENIED.
8. Oversized ID poisoning (`agentId` > 128 chars or containing `/`) -> DENIED.
9. Orphaned `lessonPlans` creation referencing non-existent `agentId` -> DENIED.
10. Cross-tenant `lessonPlans` creation referencing another user's `agentId` -> DENIED.
11. Modifying immutable `ownerUid` or `createdAt` during `update` -> DENIED.
12. Terminal state bypass: updating an `oixActions` doc after `status == "executed"` by a non-admin -> DENIED.
