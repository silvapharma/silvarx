# Security Specification — Silva Rx

## 1. Data Invariants
1. All writes require a signed-in user with a verified email (`request.auth.token.email_verified == true`).
2. Admin privileges are granted only to the bootstrapped verified admin (`mailruhidhasan@gmail.com`) or a UID present in `/admins/{uid}`. Clients cannot write to `/admins`.
3. `rxSubmissions` records are private to the submitting MPO (`submittedByUid == request.auth.uid`) or an admin. Raw prescription photos are never stored in Firestore (only metadata and SHA-256 hash).
4. `rxHashes/{photoHash}` uses the exact 64-char lowercase hex SHA-256 digest as the document ID, is immutable after creation (`allow update: if false`), and cannot be listed (`allow list: if false`) to prevent hash scraping.
5. `doctors` and `products` require `scope == 'shared'` on both writes and `list` queries. Only admins can modify `products` and `/config/silvaRx`.
6. `users/{uid}/private/profile` and `kitChecklists/{uid}` are isolated strictly to `uid == request.auth.uid` (or admin for support).
7. Every string, array, and document ID is strictly type- and size-bounded; all `createdAt` / `updatedAt` fields must equal `request.time`.

## 2. Dirty Dozen Adversarial Payloads
1. **Unverified Admin Email Spoof**: Sign in with `mailruhidhasan@gmail.com` where `email_verified: false` -> Attempt write to `/config/silvaRx` -> `PERMISSION_DENIED`.
2. **Shadow Field Injection on Submission**: Create `/rxSubmissions/sub_1` with extra field `isApproved: true` -> Rejected by `hasOnly(...)`.
3. **Identity Spoofing on Doctor**: Create `/doctors/doc_1` with `addedByUid: "someone_else"` -> Rejected by `addedByUid == request.auth.uid`.
4. **Cross-User Submission Read**: User B executes `get /rxSubmissions/sub_of_user_A` -> `PERMISSION_DENIED`.
5. **Unbounded Product List**: Create `/rxSubmissions/sub_2` with 8 products (limit is 5) -> Rejected by `products.size() >= 1 && products.size() <= 5`.
6. **Hash Enumeration / Scraping**: Execute `list /rxHashes` -> `PERMISSION_DENIED` (`allow list: if false`).
7. **Hash Lock Overwrite**: Attempt `update` on existing `/rxHashes/<sha256>` -> `PERMISSION_DENIED` (`allow update: if false`).
8. **Invalid Document ID Poisoning**: Create `/doctors/` with a 150-char or special-char ID `bad id!` -> Rejected by `isValidId()`.
9. **Client Timestamp Tampering**: Create `/rxSubmissions/sub_3` with client `Date.now()` instead of `serverTimestamp()` -> Rejected by `createdAt == request.time`.
10. **Self-Assigned Admin Escalation**: Regular user writes `/admins/<myUid>` -> `PERMISSION_DENIED`.
11. **Non-Admin Product Mutation**: Regular MPO creates/deletes `/products/prod_1` -> `PERMISSION_DENIED`.
12. **PII Profile Leak**: User B reads `/users/<userA>/private/profile` -> `PERMISSION_DENIED`.
