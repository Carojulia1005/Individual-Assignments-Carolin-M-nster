# Public-repository audit: Momentum Exercise

Audit updated after publication fixes.

## Scope and method

Reviewed the extension source, manifest, README, planning document, ignore rules, bundled assets, and enclosing repository status and ignore behavior. Checked common credential patterns and obvious personal-data markers without displaying values. Static review only: no project code or tests were run, and this re-check created no commits or pushes. This audit is not proof that the project is safe.

## Findings and fixes

- The root `.gitignore` now excludes virtual environments, Python caches, `.env` files, OS files, and common generated outputs. The personal-photo-specific rule was removed from this project's `.gitignore`.
- The root README is now a UTF-8 project index, a root MIT `LICENSE` was added, and the contributor reference was removed from `PM-Doc.md`. The user selected the generic copyright notice “Project contributors”.
- The extension manifest no longer requests `unlimitedStorage`; the manifest parses and requests only `storage` plus its narrowly scoped Google News host access. Behavior under normal browser storage quotas has not been tested.
- The README covers purpose, data sources, local persistence, interaction, setup, learning, limitations, and assistance. The extension stores name, tasks, custom background, and cached headlines locally.
- The bundled nature JPEG is a replacement sourced from [Joel Vodell's Unsplash photo page](https://unsplash.com/photos/2-person-on-boat-at-lake-during-daytime-TApAkERW5pQ). The official Unsplash listing identifies the photo as a free (non-Unsplash+) image; both READMEs credit the photographer and link to the Unsplash License. This does not constitute legal advice.
- The local working-directory name still contains a personal identifier, but it is not part of tracked repository content. Use a neutral remote repository name if desired.
- Shared Git history includes author-email metadata. A non-disclosing check found some entries do not use no-reply addresses; whether those identify a person was not assessed. Review the history metadata before publishing it.

## Remaining limitations

At the audit snapshot before the current documentation/image edits, the working tree was clean on `main`, tracking `origin/main`. Ignored local environments and secrets remain excluded. No extension load, browser test, news request, or timer test was performed. Full historical file contents, remote URL/visibility, and GitHub settings were not audited; third-party assets remain subject to their own terms.
