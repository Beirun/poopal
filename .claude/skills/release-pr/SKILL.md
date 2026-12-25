---
name: release-pr
description: Create or update the release pull request for Poopal, with the release title convention and the release PR description format (a table of user stories and tasks, Stories / Improvements / Tasks / Bugs sections, and a "How this branch was built" section covering migrations, what is left out, and the checks that ran). Computes the next version from git tags, cuts or fast-forwards the release branch from staging, and opens the PR to main. Use whenever the user asks to create a release PR, cut a release, refresh or update the release branch, or prepare a release. There is no Jira in this project, so tasks come from tasks.md and the pull requests merged to staging.
---

# Release PR

Write the release PR title and description for the release branch, then create or update the
pull request into `main`. The flow comes from the constitution: feature branch, then
`staging`, then a release branch, then `main`. Hotfixes are a separate path (see the end).

## Non-negotiables

- No Claude or AI attribution anywhere: no `Co-Authored-By`, no "Generated with Claude".
- Never force-push. Merge the release PR only when the user asks, and then with squash and merge.
- The release branch gets no new features (constitution, Branching rule 2). Bring it level
  with `staging` only when what is new on `staging` is fixes, tests, docs, or tooling. If a
  new feature landed on `staging` after the release was cut, stop and ask the user.
- Describe only what the diff contains. Report only checks that actually ran, with their
  real exit codes.
- Push and call `gh` with the Beirun login. In every Bash call that needs it, export the token
  first: `export GH_TOKEN="$(gh auth token --user Beirun)"`. Push with
  `git -c credential.helper= -c credential.helper='!gh auth git-credential' push ...`.
  A plain `git push` fails with 403.
- Apply the `humanizer` skill to the title and the description before sending them. The
  template's emoji headings and the one em dash in the heading are format, so they stay.

## Step 1: Find the state

```bash
git fetch origin
git tag --sort=-v:refname | head -1
gh pr list --state all --base main --json number,title,headRefName,state
```

- The newest tag is the previous release `vA.B.C`. With no tag yet, this is the first
  release and the version is `v1.0.0`.
- A new release raises the second number and resets the third (`1.2.0` to `1.3.0`). A
  hotfix raises the third (`1.2.0` to `1.2.1`). If the user names a version, use it.
- The release branch is named after the version it ships: `release/vX.Y.Z` (constitution,
  Branching). It needs no task in `tasks.md`.
- If an open PR from `release/vX.Y.Z` to `main` exists, update it (Step 3). Otherwise create
  the branch and the PR (Step 2).
- Release branches are never deleted, before or after the merge. Do not pass `--delete-branch`
  when merging a release PR.

State the previous and new version and the branch name before creating anything.

## Step 2: Create or refresh the branch

New branch, cut from `staging`:

```bash
git switch staging && git pull --ff-only
git switch -c release/vX.Y.Z
git -c credential.helper= -c credential.helper='!gh auth git-credential' push -u origin release/vX.Y.Z
```

Refresh an existing branch (bring it level with `staging`):

```bash
git merge-base --is-ancestor origin/release/vX.Y.Z origin/staging && echo fast-forward
git log --oneline origin/release/vX.Y.Z..origin/staging
git diff --stat origin/release/vX.Y.Z origin/staging
```

- If the branch is an ancestor of `staging`, fast-forward it. Show the user the commits
  that will be added and check that none is a feature. Then push the staging tip to the
  release branch without force:

  ```bash
  git -c credential.helper= -c credential.helper='!gh auth git-credential' push origin origin/staging:refs/heads/release/vX.Y.Z
  ```

- If it is not an ancestor (the release branch has commits of its own), stop and ask. Do not
  rebase or reset it on your own.

## Step 3: Write the title

```
Release (vX.Y.Z): <short summary of the headline changes>
```

- One phrase in sentence case that names what the release is about, such as
  `Poop tracker and toilet finder with all nine user stories`. A patch release names the
  fix.
- The version matches the description heading.
- There is no ticket list in the parentheses, because the project has no ticket numbers.

## Step 4: Gather the entries

Take the changes from the repo, not from commit subjects alone:

```bash
git log --oneline <previous-tag-or-main>..origin/release/vX.Y.Z
git diff --stat <previous-tag-or-main>...origin/release/vX.Y.Z
gh pr list --state merged --base staging --json number,title,mergedAt,headRefName
```

- Task numbers and user stories come from `specs/*/tasks.md` (phase headings give the story,
  task lines give the range) and `spec.md` (the story's one-line goal).
- Branch names (`feature/task-123`) and PR titles give the task id and the commit type.
- Commit types decide the section: `Feature` to Stories (or Improvements when it changes
  something that already shipped), `Fix` to Bugs, everything else to Tasks.
- Write each entry from the spec and the diff. Do not paste a commit subject.

## Step 5: Write the description

Leave out any section with no entries.

```markdown
# vX.Y.Z — <the same short summary as the title>

**Released:** YYYY-MM-DD (planned) · **Changes since:** vA.B.C (or "none (first release, no earlier tag)")

| Story | Type | Area | Summary | Tasks |
|---|---|---|---|---|
| US1 | Story | Tracking | Short phrase | T044-T052 |

## ✨ Stories
- **US1 — [Area] Short title:** What users or admins can now do, in one or two sentences.

## ⬆️ Improvements
- **T### — [Area] Short title:** What changed.

## 🛠️ Tasks
- **T### — [Area] Short title:** What changed. No user-facing change.

## 🐛 Bugs
- **T### — [Area] Short title:** What no longer goes wrong.

## How this branch was built
`release/vX.Y.Z` is cut from `staging` at `<short sha>`, and `main` is an ancestor of it. ...

- **Migrations shipping (N):** each new migration with the tables or columns it changes, or `none`.
- **Skipped:** work that is not in the release, and why.
- **Not in this release:** pull requests merged to `staging` after the branch was cut.
- **Check:** how many changed files are identical to `staging`.
- **Verified locally:** the checks that ran, with counts.
- ⚠️ Anything a reviewer should know before merging.
```

- `Released` is today's date, with `(planned)` until the release is deployed.
- The Story column holds the user story id (US1) or `Setup` or `Fixes`. The Tasks column
  holds the task range from `tasks.md`.
- Bullets say what users can now do, in the present tense, with any limit that matters (a
  maximum count, a time limit, who is allowed). No owner names and no `@` handles: GitHub
  notifies whoever holds the handle.
- Migrations: list the files under `apps/api/drizzle/` and
  `apps/mobile/src/lib/local-db/migrations/` that are new since the last release.
- Check: count files that differ from `staging`:

  ```bash
  git diff --name-only --diff-filter=AM <base> origin/release/vX.Y.Z | while read f; do
    [ "$(git rev-parse -q --verify origin/release/vX.Y.Z:"$f")" = "$(git rev-parse -q --verify origin/staging:"$f")" ] || echo "differ $f"
  done
  ```

- Verified locally: CI's three jobs (lint, type check and unit tests; API integration tests;
  end-to-end tests) on the branch tip, taken from `gh pr checks` or `gh run list`. Add local
  counts only if they were run on this tip. Say plainly what could not run.
- Always add ⚠️ lines for: no tags yet (first version assumed), the merge-back step, and any
  open launch decision or unverified native build.

Never add "Test plan" or "Summary" sections.

## Step 6: Create or update the PR

```bash
export GH_TOKEN="$(gh auth token --user Beirun)"
gh pr create --repo Beirun/poopal --base main --head release/vX.Y.Z --title "<title>" --body-file /tmp/release-body.md
gh pr edit <number> --repo Beirun/poopal --title "<title>" --body-file /tmp/release-body.md
```

Write the body to `/tmp/release-body.md` first. Add no labels, reviewers or assignees unless
asked. After a refresh, wait for CI on the new tip (`gh pr checks <number>`, about 12 minutes)
and report the real result.

## Step 7: Report

Give the PR title and URL, the release branch and its tip, the version change, the CI result,
and anything skipped or not verified. The user merges the PR, or asks you to. Steps 8 and 9
follow the merge.

## Step 8: Merge, tag

When the user asks you to merge, squash-merge with a `Release:` subject and pin the head, so a
late push cannot slip in:

```bash
export GH_TOKEN="$(gh auth token --user Beirun)"
gh pr merge <number> --repo Beirun/poopal --squash --match-head-commit "$(git rev-parse origin/release/vX.Y.Z)" \
  --subject "Release: Ship vX.Y.Z with <summary>" --body ""
```

Then tag the squash commit on `main` with an annotated tag and push it. The next release reads
its version from this tag (Step 1):

```bash
git fetch origin
git tag -a vX.Y.Z <squash-sha> -m "vX.Y.Z: <summary>"
git -c credential.helper= -c credential.helper='!gh auth git-credential' push origin vX.Y.Z
```

The merge starts a `push` run on `main`. Check that it passes.

## Step 9: Merge `main` back into `staging`

Constitution, Branching rule 4. The release commit's tree equals `staging`'s, so a squash has
nothing to carry. Use a merge commit on its own branch:

```bash
git switch -c chore/merge-back-vX.Y.Z origin/staging
git merge --no-ff origin/main -m "Chore: Merge main back into staging after vX.Y.Z"
git diff --stat origin/staging HEAD   # expect no output
git -c credential.helper= -c credential.helper='!gh auth git-credential' push -u origin chore/merge-back-vX.Y.Z
gh pr create --repo Beirun/poopal --base staging --head chore/merge-back-vX.Y.Z --title "Chore: Merge main back into staging after vX.Y.Z" --body "..."
```

- Do not open the PR with `main` as its head. Its head commit would be `main`'s tip, so the
  `push` run on `main` and the PR's own run would both show on it as duplicate checks.
- When CI passes, fast-forward `staging` to the merge commit. GitHub then marks the PR merged:

  ```bash
  git merge-base --is-ancestor origin/staging origin/chore/merge-back-vX.Y.Z && \
    git -c credential.helper= -c credential.helper='!gh auth git-credential' push origin origin/chore/merge-back-vX.Y.Z:refs/heads/staging
  ```

- Then delete the merge-back branch, on GitHub and locally. It is a task branch, and the
  constitution deletes those once they merge into `staging`:

  ```bash
  git -c credential.helper= -c credential.helper='!gh auth git-credential' push origin --delete chore/merge-back-vX.Y.Z
  git branch -D chore/merge-back-vX.Y.Z
  ```

- Check `git merge-base --is-ancestor origin/main origin/staging`.

## Hotfixes

A hotfix is cut from `main`, not `staging`: `hotfix/task-NNN` (hotfixes keep task ids), a patch version, and a PR
straight to `main` with the same title format (`Release (v1.2.1): <the fix>`) and a short
description (one Bugs entry, the checks, the merge-back note). Its fix is merged back into
`staging` afterwards, with squash and merge, and then the hotfix branch is deleted.
