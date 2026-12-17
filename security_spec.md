# Security Specification: KA-NETRA (KA-ANPR Command)

## 1. Data Invariants & Authority Matrix
1. **3-Tier Role-Based Access Control (`user_roles/{uid}`)**:
   - `CITIZEN`: Can register/update/close only their own `MISSING` vehicle reports (`ownerId == request.auth.uid`); cannot file `CRIME_ESCAPED` cases, cannot mark vehicles `SEIZED`, cannot access `hq_alerts`, and cannot view other users' records.
   - `TOLL_POLICE`: Can read active `vehicles` across Karnataka for toll-gate matching, create `hq_alerts`, and update alerts from `DISPATCHED` to `INTERCEPTED`.
   - `HQ_ADMIN`: Full authority to confirm `SEIZED` status, close cases, audit all `scan_logs`, and assign/revoke `TOLL_POLICE` or `HQ_ADMIN` roles in `user_roles`.
2. **Self-Role Escalation Block**: On `user_roles/{userId}` create, non-admins can only create `role: 'CITIZEN'` for `uid == request.auth.uid`. Non-admins cannot modify `role`, `badgeNumber`, or `assignedTollGate`.
3. **Karnataka-Only Jurisdiction on Registry**: Every `vehicles` record must match valid Karnataka RTO formatting (`KA-01` through `KA-71`).
4. **Temporal Integrity & Terminal State Locking**: `createdAt` / `updatedAt` must equal `request.time`; `CLOSED` vehicles and `SEIZED` HQ alerts are locked against non-admin mutation; `scan_logs` are append-only (`allow update: if false`).

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. Unauthenticated write to `/vehicles/veh1`.
2. Unverified email write to `/vehicles/veh1`.
3. Identity spoofing (`ownerId != request.auth.uid`).
4. Citizen self-escalating `user_roles/{uid}.role` to `HQ_ADMIN` or `TOLL_POLICE`.
5. Citizen creating a `CRIME_ESCAPED` vehicle record (only Police/HQ allowed).
6. Citizen listing `/hq_alerts` or marking an alert as `SEIZED`.
7. Toll Police attempting to mark an `hq_alerts` record as final `SEIZED` (HQ Admin only) or deleting audit logs.
8. Non-Karnataka plate injection (`MH12AB1234` / `TN-01`).
9. Shadow field injection on `vehicles`, `hq_alerts`, or `user_roles`.
10. Client-forged `createdAt` timestamp != `request.time`.
11. Reopening a terminal `SEIZED` alert or `CLOSED` vehicle as a non-admin.
12. Unscoped list query scraping `/user_roles` by a non-admin.
