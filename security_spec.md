# Security Specification: LSP UNINDRA Complete Firestore & Auth Security Rules

## 1. Data Invariants
### Authentication & Master Collections (`/master_users`, `/user_email_index`, `/master_skema`, `/master_muk`, `/master_tuk`, `/master_asesor`, `/master_asesi`, `/jadwal_uji`, `/sertifikat_records`, `/app_settings`)
- **Email Verification Gate**: All PII and write operations deny access unless `request.auth != null && request.auth.token.email_verified == true`. Strictly zero-PII public catalogs (`/public_asesor_directory` active/cuti, `/master_skema` active, `/app_settings` with `isPublicConfig == true` including `public_stats` aggregate integers) are readable for public landing display while writes remain strictly Admin-gated.
- **Registered-Email Authentication Gate & `/user_email_index/{emailKey}`**:
  - Client login verifies the signed-in email exists in `/master_users` (backed by `/user_email_index/{emailKey}`) before permitting dashboard entry; unregistered emails are signed out and directed to register first.
  - Self-registration `create` on `/master_users/{userId}` and `/user_email_index/{emailKey}` by a non-admin MUST strictly enforce `role == 'asesi'` and `status == 'Aktif'`.
  - Pre-registered users added by an Admin in `/master_users` inherit their Admin-assigned role via `/user_email_index/$(request.auth.token.email)` without privilege escalation.
- **Anti-Privilege-Escalation on `/master_users/{userId}`**:
  - Self-registration `create` by a non-admin MUST satisfy `userId == request.auth.uid`, `incoming().role == 'asesi'`, `incoming().status == 'Aktif'`, and `incoming().password == ''` (never persist user passwords to Firestore).
  - Self-update on `/master_users` cannot modify `role`, `status`, `email`, `id`, `ownerUid`, or `createdAt` (only Admin can change user role/status).
  - `list` is strictly scoped to `ownerUid == request.auth.uid || email == request.auth.token.email || isBootstrappedAdmin()`.
- **PII Isolation (`/master_asesi`, `/master_asesor`, `/sertifikat_records`)**:
  - Never readable via blanket `isSignedIn()` queries. `list` & `get` strictly scope to `ownerUid == request.auth.uid`, matching user `email`, assigned `asesorEmail`, or `isAdmin()` / `isBootstrappedAdmin()`.
- **Catalog & Public Directory Collections (`/master_skema`, `/master_muk`, `/master_tuk`, `/jadwal_uji`, `/public_asesor_directory`, `/app_settings`)**:
  - `get`/`list` scoped to active/published catalog state (public non-PII read allowed for active `master_skema`, active/cuti `public_asesor_directory`, and `app_settings` with `isPublicConfig == true`) or `ownerUid` or Admin. Private `app_settings` (`isPublicConfig == false`) remain Admin-only.
  - `/public_asesor_directory` is a strict zero-PII split collection mirrored from `/master_asesor` containing only public MET directory fields (`nama`, `nomerMet`, `fotoUrl`, `kategori`, skema, status); mutations restricted to Admin (or matching verified Asesor on own record without status tamper).
  - `master_skema` & `master_tuk` mutations restricted to Admin / Admin TUK; `master_muk` & `jadwal_uji` mutations restricted to Admin / Admin TUK / Asesor role.
  - `jadwal_uji` nested `asesiList` strips PII (`phone`, `nik`, `email`) and bounds size <= 100.

### Certification Workflow Collections (`/apl01_submissions`, `/apl02_submissions`, `/ak01_agreements`, `/mapa01_plans`, `/mapa02_maps`, `/cbt_attempts`)
- **`/apl01_submissions`**: Scoped by `ownerUid`, applicant `email`, assigned `asesorEmail`, or Admin. Non-admins cannot create pre-approved (`statusVerifikasi != 'Pending'`) records or tamper with `validatedBy`/`rekomendasiAsesor`; Admin validates documents; assigned Asesor updates review fields; applicant cannot edit after `statusVerifikasi == 'Diterima'`.
- **`/apl02_submissions`**: Scoped by `ownerUid`, `asesiEmail`, `asesorEmail`, or Admin. Asesor verifies `status == 'Terverifikasi'`; Asesi edits only own submission before verification.
- **`/ak01_agreements`**: Scoped by `ownerUid`, `asesiEmail`, `asesorEmail`, or Admin. Asesi can update only consent & Asesi signature fields when matched; Asesor/Admin manages plan and Asesor signature.
- **`/mapa01_plans` & `/mapa02_maps`**: Scoped by `ownerUid`, `asesiEmail`, `asesorEmail`, or Admin; writable by owner Asesor or Admin.
- **`/cbt_attempts`**: Scoped by `asesiUid == request.auth.uid` or Admin/Asesor (`get`). Students create and finish only their own session (`asesiUid == request.auth.uid`).

### Assessment Instruments (`/ia01_observations`, `/ia02_tasks`, `/ia03_assessments`, `/ia05_*`, `/ak03_feedbacks`, `/ak02_decisions`)
- Retain strict Eight-Pillar enforcement, server-side IA.05 exam deadlines & answer-key isolation, AK.03 Asesi-to-Asesor workflow transition locks, and AK.02 Asesor-only decision authority with Asesi acknowledgment isolation.

## 2. "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated or unverified-email request to any collection.
2. Self-signup writing `role: 'admin'` or `role: 'asesor'` to `/master_users/{uid}`.
3. Asesi updating `role` or `status` on `/master_users/{uid}`.
4. Unrelated user performing blanket `list` on `/master_asesi`, `/master_asesor`, `/master_users`, `/apl01_submissions`, or `/sertifikat_records`.
5. Non-admin/non-asesor trying to mark `/apl01_submissions` as `'Diterima'` or forge `rekomendasiAsesor`.
6. Non-admin attempting to edit `/app_settings/role_permissions` or `/app_settings/lsp_profile` or `/sertifikat_records`.
7. Asesi attempting to `get` or `list` `/ia05_question_bank` or `/ia05_exam_keys`.
8. Non-owner user tampering with `/ak01_agreements`, `/mapa01_plans`, or `/mapa02_maps`.
9. Asesi forging `/ak02_decisions` `keputusan: 'Kompeten'`.
10. Modifying immutable `id`, `ownerUid`, or `createdAt` or sending non-`request.time` timestamps.
11. Injecting shadow/ghost fields (`bypassValidation: true`) bypassing `keys().hasOnly(...)` or `affectedKeys().hasOnly(...)`.
12. Oversized arrays/strings (> MAX bounds) or invalid document IDs containing `/` or special characters.
