# Public-repository audit: Book Scraper

Audit updated after publication fixes.

## Scope and method

Reviewed the scraper, Streamlit app, Supabase helper/schema, tests, requirements, README, ignore rules, and enclosing repository status and ignore behavior. Checked common credential patterns and obvious personal-data markers without displaying values. Static review only: no project code or tests were run, and no commits or pushes were made. This audit is not proof that the project is safe.

## Findings and fixes

- The root `.gitignore` excludes virtual environments, Python caches, `.env` files, OS files, and common generated outputs. `Book Scraper/.gitignore` now excludes generated JSON/CSV snapshots. Ignore checks confirmed that the local `.env`, root `.venv/`, and sample JSON are ignored.
- The root README is now a UTF-8 project index, a root MIT `LICENSE` was added, and all three project READMEs refer to it. The user selected the generic copyright notice “Project contributors”.
- The project's `.env` contents were not opened or validated. The earlier audit found the file ignored, untracked, and absent by path from the checked local history; never publish its contents. Supabase service-role credentials must remain server-side.
- `requirements.txt` and setup instructions are present. The README documents scraping, exports, Supabase setup, Streamlit interaction, learning, limitations, and assistance.
- A prior username-like match at `tests/test_database.py:129` was a false positive in the word “surfaces”; no local account identifier was confirmed there.
- Static review noted `unsafe_allow_html` in generated charts. Preserve the existing numeric input and currency constraints; do not interpolate untrusted strings into HTML templates.

## Remaining limitations

The project files are staged locally for review but have not been committed or pushed. The staged diff passes `git diff --cached --check`; the local `.env`, virtual environments, caches, and generated data remain ignored. Tests, scraping, database access, and Open Library requests were not run. The `.env` values, full Git history, remotes, and GitHub settings were not audited. External service/data licensing terms were not independently verified.
