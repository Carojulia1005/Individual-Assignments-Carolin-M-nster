# Public-repository audit: Book Scraper

Audit updated after publication fixes.

## Scope and method

Reviewed the scraper, Streamlit app, Supabase helper/schema, tests, requirements, README, ignore rules, and enclosing repository status and ignore behavior. Checked common credential patterns and obvious personal-data markers without displaying values. Static review only: no project code or tests were run, and this re-check created no commits or pushes. This audit is not proof that the project is safe.

## Findings and fixes

- The root `.gitignore` excludes virtual environments, Python caches, `.env` files, OS files, and common generated outputs. `Book Scraper/.gitignore` now excludes generated JSON/CSV snapshots. Ignore checks confirmed that the local `.env`, root `.venv/`, and sample JSON are ignored.
- The root README is now a UTF-8 project index, a root MIT `LICENSE` was added, and all three project READMEs refer to it. The user selected the generic copyright notice “Project contributors”.
- The local `.env` contents were not opened or validated. It is ignored and untracked in this checkout; never publish its contents. Supabase service-role credentials must remain server-side.
- Shared Git history includes author-email metadata. A non-disclosing check found some entries do not use no-reply addresses; whether those identify a person was not assessed. Review the history metadata before publishing it.
- `requirements.txt` and setup instructions are present. The README documents scraping, exports, Supabase setup, Streamlit interaction, learning, limitations, and assistance.
- A prior username-like match at `tests/test_database.py:129` was a false positive in the word “surfaces”; no local account identifier was confirmed there.
- Static review noted `unsafe_allow_html` in generated charts. Preserve the existing numeric input and currency constraints; do not interpolate untrusted strings into HTML templates.

## Remaining limitations

At the audit snapshot before the current documentation edits, the working tree was clean on `main`, tracking `origin/main`. The local `.env`, virtual environments, caches, and generated data remain ignored. Tests, scraping, database access, and Open Library requests were not run. The `.env` values, full historical file contents, remote URL/visibility, and GitHub settings were not audited. External service/data licensing terms were not independently verified.
