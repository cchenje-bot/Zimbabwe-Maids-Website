# Zimbabwe Maids Centre — Security Specification

## 1. Data Invariants
1. **Strict PII Isolation**: Public employee listings (`employees/{id}`) MUST NEVER store phone numbers, WhatsApp numbers, residential street addresses, national ID numbers, or uploaded document references. Those reside exclusively in `employeeContacts/{id}`.
2. **Subscription-Gated Contact Access**: Reading `employeeContacts/{id}` is denied to anonymous users, expired employers, and unrelated users. Only the record owner, verified administrators, or an authenticated employer whose `/users/{uid}` document has `employerSubStatus == 'active'` AND `employerSubExpiresAt > request.time` may read it.
3. **No Self-Assigned Privileges**: Users cannot assign themselves `super_admin`, `recruitment_admin`, or `finance_admin` on registration, nor can they alter `role`, `verified`, `employerSubStatus`, `employerSubExpiresAt`, `employeeFeaturedStatus`, or `employeeFeaturedExpiresAt` on update.
4. **Admin Bootstrap**: `cchenje@gmail.com` with `email_verified == true` is bootstrapped as Super Admin. Additional admins must be recorded in `/admins/{uid}` by a Super Admin.
5. **Financial Integrity**: Users can only create `pending` payment/transaction records referencing their own UID. Only Finance Admin or Super Admin may set status to `paid` or `refunded` and activate subscriptions.
6. **Immutable Audit Trail**: `auditLogs` entries can only be created by Admins and cannot be updated or deleted by any client.

## 2. The "Dirty Dozen" Attack Payloads
1. Anonymous read of `employeeContacts/emp_001` -> **DENIED**
2. Signed-in employer with `employerSubStatus: 'expired'` reading `employeeContacts/emp_001` -> **DENIED**
3. Signed-in employer with `employerSubStatus: 'none'` listing `employeeContacts` -> **DENIED**
4. Regular user creating `/users/{uid}` with `role: 'super_admin'` -> **DENIED**
5. Regular user updating `/users/{uid}` to set `employerSubStatus: 'active'` -> **DENIED**
6. Regular user creating `/admins/{uid}` -> **DENIED**
7. Shadow update adding `isFeatured: true` or `verificationStatus: 'Fully Verified'` on own `employees/{id}` -> **DENIED**
8. Spoofing `ownerUid` to another user's UID when creating `jobs/{id}` -> **DENIED**
9. Creating a transaction directly with `status: 'paid'` as a non-admin -> **DENIED**
10. Injecting a 2,000-character string into an ID or path field -> **DENIED**
11. Modifying `settings/pricing` as a non-admin -> **DENIED**
12. Deleting or modifying an entry in `auditLogs` -> **DENIED**
