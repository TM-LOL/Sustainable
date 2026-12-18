# Sustainable Energy Center of Excellence website (GitHub Pages)

A static site: no server, no database, nothing to install.

## Publish on GitHub Pages
1. Create a repository on github.com. Upload every file in this folder, including the hidden `.nojekyll` file.
2. Open **Settings > Pages**. Under **Build and deployment**, choose **Deploy from a branch**, branch `main`, folder `/ (root)`, then **Save**.
3. After about a minute the site is live at `https://YOUR-USERNAME.github.io/REPO-NAME/`.

## Update content (edit files on github.com with the pencil icon)
- **Logo:** upload the AASTU logo as `assets/logo.png`. Until then a text mark shows.
- **Documents:** upload the file into `files/`, then add an entry to `data/documents.json`:
  `{"title":"Budget template","description":"...","category":"budgeting-finance","file":"files/budget-template.xlsx","version":"1.0","date":"2026-11-18","size":"120 KB"}`
- **News, projects, people, publications:** add objects to the matching JSON file in `data/`. Fields:
  - news: `title, category, summary, date`
  - projects: `title, category (internal|external|consultancy|transfer|community), themes (e.g. ["hydrogen"]), description, pi, year, status`
  - people: `name, category (e.g. "Center Leadership"), position, interests, email`
  - publications: `title, authors, year, type, venue, doi, themes`
- Colors are the `--navy`, `--gold` and `--silver` values at the top of `assets/style.css`.

## Important: everything here is public
GitHub Pages cannot password-protect files. Never upload confidential grant applications, financial records or personal data. Only publish documents you are happy for anyone to download.

## Members: login, private documents, admin uploads (optional)
Without this, the site is fully public. To switch member login on you need a free Supabase project (database + file storage + login):
1. Create a project at supabase.com. In **SQL Editor**, run `supabase/setup.sql`.
2. **Authentication > Providers > Email**: turn OFF "Allow new users to sign up". Add members under **Authentication > Users > Add user** (tick auto-confirm).
3. Make yourself administrator by running the last (commented) line of `setup.sql` with your email.
4. **Project Settings > API**: copy the Project URL and the `anon` public key into `assets/config.js`. Never use the `service_role` key.
5. Commit. Log in at #login; administrators then see an Upload form on the Resources page.
Files are stored in a private bucket; Supabase checks permissions on its servers for every download.

## Internal research grants (Projects > Internal Research Grants)
All grants are stored in `data/internal-grants.json`, grouped by budget year. To add a project or a new year, edit that file on github.com; the page, year buttons, counts and search update automatically.
- Project fields: `ref` (grant reference, exactly as issued), `title`, `pi`, `status`, and optional `team`.
- `status` is one of `completed`, `ongoing`, `inactive` (shown as "Inactive – Deadline Passed") or `tbc` (shown as "Status to be confirmed").
- `team` is a list of groups, each with a `role` label (for example "Co-Principal Investigators" or "Research Team Members") and a list of `names`.
- A new year looks like: `{"year":2027,"projects":[ ... ]}`.

## Projects sections and facilities (all data-driven)
Each page reads a JSON file in `data/`. Add a record to the list and the page, filters and counts update. Leave out any field you do not know; nothing is shown for missing fields.
- `external-projects.json`: external projects (`label`, `topic`, `title`, `pi`, `coinv`, `institutions`, `code`, `grant_date`, `deadline`, `status`).
- `consultancy-projects.json`: consultancy (`client`, `label`, `area`, `title`, `pi`, `experts`, `grant_date`, `status`).
- `technology-transfer.json`: technology transfer projects (`category`, `year`, `title`, `pi`, `copi`, `members`).
- `community-engagement.json`: activities (`type` = Training, Seminar or Workshop; `date_text`, `year`, `venue`, `org`, `internal`, `topics`, `outcome`). Do not guess missing years.
- `infrastructure.json`: `available`, `procurement` and `planned` equipment. Move an item between stages only when the change is confirmed (planned, under_procurement, delivered, installed, commissioned, operational).
- Facility photographs go in `assets/images/facilities/` and are named `3d-printer`, `workstations`, `interactive-classroom` and `meeting-room`, with the extension `.webp` (`.jpg`, `.jpeg` or `.png` also work). Upload them with **Add file > Upload files**, not **Create new file**.
- Budgets and other financial figures are intentionally not stored in these public files.

## Management Portal (separate application)
The login-protected portal lives in `portal/` and is reached from the **Management Portal** button on the website. It has its own code, styles and configuration. See `portal/docs/ARCHITECTURE.md` for the technology comparison, the security model and the setup steps, and `portal/database/schema.sql` for the database. In its current "preview" mode nothing is protected: switch `mode` to `"live"` in `portal/assets/js/config.js` only after the Supabase backend is created. Never commit the service_role key or any password.

## Financial records: conventions used in `data/grant-finances.json`
- **Unplanned expenditure:** set `"unplanned": true` on a record that has no matching item in the approved budget. It is shown as "Unplanned Expenditure – Not Included in the Original Approved Proposal", separately from approved-budget utilization, and identified for financial review. It is not described as unauthorized.
- **Corrected budget lines:** an item keeps its source values in `source` and the corrected amount in `amount`, with a `correction` note.
- **Per diem review:** give each per diem record `person_days` and add a `per_diem_review` block (`approved_allocation`, `approved_basis`, `approved_rates`). If an official rate change is verified, record it in `per_diem_review.rate_revisions`, for example `[{"original":460,"revised":500,"from":"2025-01-01","to":"2025-12-31","period":"2025","source":"circular reference"}]`. The page then shows the original rate, the revised rate, the period, the expenditure at the revised rate and the difference attributable to the revision.
- **Final financial report:** a `final_report` block with `"summary_basis": "final_report"` makes the project summary follow that report, and the Center's ledger total is shown beside it for reconciliation.
- **Duplicates:** a possible duplicate is flagged with `review_note`, not deleted, until the transaction records confirm it.
