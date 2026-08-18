# Firestore Security Specification

## Data Invariants
1. **Matches Collection (`/matches/{matchId}`)**:
   - `team1`, `team2`, `category`, `status` must be strings and within size limits.
   - `channels` must be an array with a maximum of 10 items.
   - `startTime` must be a valid ISO string or timestamp.
   - Only users in the `/admins/{userId}` collection can write to this collection.
   - Public can read `live` or `finished` matches.

2. **Admins Collection (`/admins/{userId}`)**:
   - Only existing admins can add new admins.
   - Initial bootstrap admin is `kcaarun10@gmail.com`.

## The Dirty Dozen (Attack Payloads)
1. **Identity Spoofing**: Attempt to create a match as a non-admin.
2. **Resource Poisoning**: Create a match with a 1MB string in the `team1` field.
3. **State Shortcutting**: Update a match status directly from `scheduled` to `finished` skipping `live` (if we enforce transitions).
4. **Shadow Update**: Add a `isVerified: true` field to a user profile to gain admin access.
5. **Orphaned Write**: Create a match with a non-existent category (if strict).
6. **Array Bombing**: Add 10,000 channels to a single match.
7. **PII Leak**: Access the `admins` collection as a guest user.
8. **ID Poisoning**: Use a 1KB string as a `matchId`.
9. **Terminal State Bypass**: Edit a match after it has been marked as `finished`.
10. **Timestamp Spoofing**: Set `updatedAt` to a future date instead of `request.time`.
11. **Query Scraping**: Attempt to list all admins without a `where` clause.
12. **Self-Promotion**: Create a document in `/admins/` matching your own `uid`.

## Red Team Conflict Report

| Collection | Identity Spoofing | State Shortcutting | Value Poisoning | PII Protection |
| :--- | :--- | :--- | :--- | :--- |
| `matches` | Protected (isAdmin) | TBD (Transitions) | Protected (isValid) | N/A |
| `admins` | Protected (Hardened) | N/A | N/A | High (Admin Only) |
