# ResumeIQ Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **Strict Single-Tenant Isolation**: Every document under `/users/{userId}` and its subcollections (`resumes`, `analyses`, `jobMatches`, `roadmaps`, `reports`) belongs exclusively to `userId == request.auth.uid`. Cross-user reads, lists, writes, or deletes are unconditionally denied.
2. **Verified Identity Gate**: Every write operation requires `request.auth != null && request.auth.token.email_verified == true`.
3. **Master Gate & Referential Integrity**: Subcollection writes require that the parent `/users/{userId}` document exists. Analyses, job matches, roadmaps, and reports must reference an existing `resumeId` inside the same user's `/resumes` subcollection (except standalone email confirmation logs where `resumeId == "confirmation"`).
4. **Immutable Ownership & Temporal Integrity**: `userId` and `createdAt` are immutable after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
5. **Strict Schema & Volumetric Bounds**: All document IDs match `^[a-zA-Z0-9_\-]+$` (<= 128 chars), every string has explicit `.size()` limits, every allowed/required key set is validated with `hasAll` + `hasOnly` (no shadow fields), and updates whitelist exact mutable keys via `affectedKeys().hasOnly(...)`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Cross-Tenant Profile Read**: User B attempts `get(/users/userA)` -> DENIED.
2. **Cross-Tenant Subcollection List**: User B attempts `list(/users/userA/resumes)` -> DENIED.
3. **Unverified Email Write**: Authenticated user with `email_verified: false` attempts to create `/users/{uid}/resumes/{id}` -> DENIED.
4. **Identity Spoofing on Create**: User A writes `/users/userA/resumes/res1` with `{ userId: "userB", ... }` -> DENIED.
5. **Shadow Field Injection**: User A creates `/users/userA` with extra ghost key `{ isAdmin: true }` -> DENIED (`hasOnly`).
6. **ID Poisoning**: User A writes `/users/userA/resumes/bad$id..with..1500chars` -> DENIED (`isValidId`).
7. **Timestamp Forgery**: User A creates a resume with client-forged `createdAt: "2020-01-01T00:00:00Z"` instead of `serverTimestamp()` -> DENIED (`incoming().createdAt == request.time`).
8. **Immutable Ownership Tampering**: User A updates `/users/userA/resumes/res1` attempting to mutate `userId` or `createdAt` -> DENIED.
9. **Orphaned Analysis Creation**: User A creates `/users/userA/analyses/an1` pointing to non-existent `resumeId: "missing_id"` -> DENIED (`exists(...)`).
10. **Oversized Raw Text DoW Attack**: User A creates a resume with `rawText` > 50,000 characters or `fileSize > 5242880` -> DENIED.
11. **Value Poisoning on Update**: User A updates `/users/userA/roadmaps/rm1` setting `result` to a boolean or string instead of a map -> DENIED (`isValidRoadmap`).
12. **Global Catch-All Escape**: Any user attempts read/write on undeclared collection `/adminLogs/1` or `/test/connection` -> DENIED.
