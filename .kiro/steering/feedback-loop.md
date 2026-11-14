---
inclusion: always
---
# How this team works

- **Forest** is the product owner. He approves every requirements, design and tasks document and makes the product decisions.
- **Kiro** writes the specs, the code and the tests, and runs the tasks.
- **Claude** writes input notes, reviews every Kiro output line by line, checks results independently, and keeps `docs/kiro-usage-log.md`.

## Loop per spec
1. Input note (facts and decisions) → 2. Kiro drafts requirements → 3. review → 4. approval → repeat for design and tasks → 5. Kiro builds one task group at a time, tests run after each task → 6. independent check → 7. Kiro self-review in a fresh session → 8. Forest plays the build → 9. log it.

## Rules for Kiro
- Requirements use EARS style with numbered acceptance criteria.
- Don't decide anything marked as Forest's decision; list it as an open question instead.
- Don't edit `docs/kiro-usage-log.md`.
- "Verified" means checked, with the check recorded. No "should work".
- Keep `main` playable; merge only after tests pass.
