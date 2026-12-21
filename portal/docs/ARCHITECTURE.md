# SECoE Management Portal: architecture, technology choice and setup

## 1. What exists now (Stage 1)

| Item | Status |
|---|---|
| Public website kept as it was, open to everyone | Done |
| "Management Portal" button, far right of the main navigation | Done |
| Portal login page (`/portal/`) | Done |
| Separate portal application (`/portal/`) with its own code, styles and configuration | Done |
| Dashboard (13 indicators, status chart, finance summary, recent activity, deadlines, approvals, documents, alerts) | Done |
| Database schema with roles, row level security, locked budget baseline, request checks and audit log | Done and tested against PostgreSQL 16 |
| Real sign-in, user accounts and live data | **Needs the backend to be created (section 5)** |
| Administration: user accounts, roles, activation, audit log (Phase 2) | Built; needs the backend |
| Projects: list, search, records, team, themes, milestones, public release workflow (Phase 3) | Built; needs the backend. Document attachments are still to do |
| Finance, facilities, tasks, reports and document modules | Not built (Phases 4 to 6) |

Until the backend exists, the portal runs in **design preview** mode. In that mode nothing is protected, and the dashboard only shows data that is already public on the website. It is for design review, not for real work.

## 2. Why the portal needs a real backend

The public site is static files on GitHub Pages. Anything in those files, including any password check, can be read by anyone. A password written in JavaScript, or a "hidden" page, protects nothing. Financial records, personal data and approvals therefore must live in a **server-side database that checks every request against the signed-in user's role**.

## 3. Technology options compared

| Option | Security enforcement | Fit for finance and audit | Cost and upkeep | Control and data location | Main drawback |
|---|---|---|---|---|---|
| **Supabase** (managed PostgreSQL, Auth, Storage, row level security) | Strong: the database enforces rules per user and role | Excellent: relational, constraints, triggers, SQL reporting | Low. Free tier to start, paid tier for backups. Little server work | Cloud region outside Ethiopia. Open source, so it can be self-hosted later | Depends on a vendor. Free projects pause when idle and have no automated backups |
| Firebase (Google) | Good rules, but not relational | Weak for budgets, requests and reconciliation | Low | Google cloud | Hard to model and report on finance. Stronger lock-in |
| Custom backend (Node or Django, PostgreSQL on a VPS or Render/Railway) | Strong if written well | Excellent | Highest: someone must build, patch, back up and monitor it | Full control, can be hosted locally | Most work and most security responsibility |
| Self-hosted Supabase or PocketBase | Strong | Good | Needs a server and an administrator | Full control | Needs hosting and sysadmin skills in the university |
| Ready-made suites (ERPNext, Odoo) or low-code (Directus, Appsmith) | Good | Good generic finance, awkward for this approval and baseline model | Medium | Medium | Hard to match the Center's specific rules and the shared design |

**Recommendation:** Supabase for Phases 2 to 4. It gives secure server-side access control with the least operating effort, and the design is portable because the whole data model is plain PostgreSQL in `database/schema.sql`. If the university later requires local hosting, the same schema can move to a university server.

## 4. Architecture

```
Public visitors ──► GitHub Pages: public website (static)
                         │  reads only released data (public_* views), added in a later phase
Staff ──► GitHub Pages: /portal/ (static app, holds only the public anon key)
                         │  HTTPS, signed-in session (JWT)
                         ▼
            Supabase: Auth ─ PostgreSQL (row level security, triggers, audit log) ─ Storage (documents)
```

* The portal front end is plain HTML, CSS and JavaScript (no build step), so it deploys with the rest of the repository.
* The anon key in `config.js` is public by design. The service_role key must never be put in the repository.
* Every table has row level security. The database refuses any request outside the user's role, whatever the browser sends.

## 5. Making the portal live (one-time setup)

1. Create a project at supabase.com (choose a nearby region). Keep the database password somewhere safe.
2. In **SQL Editor**, run `portal/database/schema.sql`.
3. **Authentication > Providers > Email**: turn **off** "Allow new users to sign up"; require a strong password (lowercase, uppercase, digits and symbols). Under **URL configuration** set the site URL to the portal address, for example `https://tm-lol.github.io/Sustainable/portal/`.
4. **Authentication > Users > Add user**: create the first administrator (tick auto-confirm).
5. In the SQL Editor make that account an active administrator:
   `update profiles set role = 'system_admin', active = true where email = 'you@aastu.edu.et';`
6. **Project Settings > API**: copy the Project URL and the **anon** key into `portal/assets/js/config.js` and change `mode` to `"live"`. Never copy the service_role key.
7. Commit, open `/portal/`, and sign in. Add the other users in **Authentication > Users**, then activate them and choose a role in the portal under **Administration**.
7a. To load the 33 projects already shown on the website, run `portal/database/import_projects.sql` once in the SQL Editor. Records are imported as *internal only*; nothing becomes public until a reviewer approves it. Financial data is not imported.
8. Turn on backups (Supabase paid plan: daily backups). Test a restore before holding real records.

## 6. Security rules built into the schema

* New accounts are **inactive** until an administrator activates them and assigns a role.
* Roles: system administrator, director, research coordinator, finance officer, principal investigator, general staff. A principal investigator sees only their own projects.
* **Approved budgets are a locked baseline.** Once locked, lines cannot be edited or deleted. A revision is a new version that needs a recorded reason and the director's approval.
* A financial request must point to a locked budget line. It is **flagged** when it exceeds the remaining approved amount, quantity or unit cost, or when it has no budget line. A flag asks for review; it does not reject the request.
* Requests, approvals, disbursements, expenditure and liquidation are separate tables, so a request is never counted as spending.
* Equipment status changes only when an authorized person changes it, and each change records who and when.
* Every change to the main tables is written to an append-only audit log, readable by the administrator and director only.
* Records are released to the public website only when a reviewer sets them to *approved*, and only a few columns are exposed (`public_projects`, `public_activities`, `public_publications`).

## 7. Roadmap

| Phase | Scope | State |
|---|---|---|
| 1 | Public site kept, portal button, login page, separate app | Done |
| 2 | Real sign-in, users, roles, dashboard on live data | Built and tested; needs the backend (section 5) |
| 3 | Projects, research, documents | Projects built and tested (documents and the research module to follow) |
| 4 | Finance: baseline, requests, approvals, expenditure, liquidation | Not started (data model ready) |
| 5 | Facilities and assets, community engagement, tasks | Not started |
| 6 | Reports and analytics, PDF and Excel export | Not started |
| 7 | Security and access testing, backup and recovery test, production launch | Not started |

## 8. Decisions needed

1. Approve Supabase, or ask for a locally hosted option.
2. Confirm that holding university financial data in a cloud service outside Ethiopia is acceptable.
3. Name the first system administrator and the people for each role.
4. **Public financial data:** the public website currently shows budgets and expenditure from `data/grant-finances.json`, and that file is public on GitHub. The portal requirement says financial information must never be public. Once Phase 4 is live, that file and its display should be removed from the public site.
