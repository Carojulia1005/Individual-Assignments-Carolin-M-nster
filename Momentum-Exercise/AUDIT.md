# Public-repository audit: Momentum Exercise

Audit updated after publication fixes.

## Scope and method

Reviewed the extension source, manifest, README, planning document, ignore rules, bundled assets, and enclosing repository status and ignore behavior. Checked common credential patterns and obvious personal-data markers without displaying values. Static review only: no project code or tests were run, and no commits or pushes were made. This audit is not proof that the project is safe.

## Findings and fixes

- The root `.gitignore` now excludes virtual environments, Python caches, `.env` files, OS files, and common generated outputs. The personal-photo-specific rule was removed from this project's `.gitignore`.
- The root README is now a UTF-8 project index, a root MIT `LICENSE` was added, and the contributor reference was removed from `PM-Doc.md`. The user selected the generic copyright notice “Project contributors”.
- The extension manifest no longer requests `unlimitedStorage`; the manifest parses and requests only `storage` plus its narrowly scoped Google News host access. Behavior under normal browser storage quotas has not been tested.
- The README covers purpose, data sources, local persistence, interaction, setup, learning, limitations, and assistance. The extension stores name, tasks, custom background, and cached headlines locally.
- The replacement nature JPEG is staged with the deletion of the old SVG. The README links to the direct Unsplash image and the Unsplash License. An attempt to verify the exact photographer/source page was unsuccessful; this attribution detail remains unknown.
- The local working-directory name still contains a personal identifier, but it is not part of tracked repository content. Use a neutral remote repository name if desired.

## Remaining limitations

The publication changes are staged locally for review but have not been committed or pushed. The staged diff passes `git diff --cached --check`; ignored local environments and secrets remain excluded. No extension load, browser test, news request, or timer test was performed. The exact photographer/source page for the bundled image and external terms remain unverified. The full Git history, remotes, and GitHub settings were not audited; third-party assets remain subject to their own terms.
