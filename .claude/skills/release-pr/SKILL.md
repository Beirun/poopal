---
name: release-pr
description: Create or update the release pull request for Poopal, with the release title convention and the release PR description format (a table of user stories and tasks, Stories / Improvements / Tasks / Bugs sections, and a "How this branch was built" section covering migrations, what is left out, and the checks that ran). Computes the next version from git tags, cuts the release branch from main and cherry-picks the chosen staging commits onto it, and opens the PR to main. Use whenever the user asks to create a release PR, cut a release, refresh or update the release branch, or prepare a release. There is no Jira in this project, so tasks come from tasks.md and the pull requests merged to staging.
---

# Release PR

Write the release PR title and description for the release branch, then create or update the
pull request into `main`. The flow comes from the constitution: feature branch, then
`staging`, then a release branch, then `main`. `main` always holds the latest release, so a
release branch is cut from `main` and takes the chosen `staging` commits as cherry-picks.
`main` is never merged back into `staging`. Hotfixes are a separate path (see the end).

## Non-negotiables

- No Claude or AI attribution anywhere: no `Co-Authored-By`, no "Generated with Claude".
- Never force-push. Merge the release PR only when the user asks, and then with squash and merge.
- `main` and `staging` are protected: a PR merges only when its three checks pass and its branch is up to
  date with the target. If `main` moved after the release branch was cut, rebase the branch onto
  `origin/main` and wait for CI again before merging.
- The release branch takes only commits already on `staging` (constitution, Branching rule
  2). The only changes made on it are cherry-pick conflict resolutions. Never write new code
  there, and never pull in a commit the user did not choose just to make a pick apply without
  asking first.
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
git fetch origin --tags
git tag --sort=-v:refname | head -1
gh pr list --repo Beirun/poopal --state all --base main --json number,title,headRefName,state,body
gh pr list --repo Beirun/poopal --state merged --base staging --limit 100 --json number,title,headRefName,mergedAt,mergeCommit
```

- The newest tag is the previous release `vA.B.C`, and it marks `main`'s tip. With no tag yet,
  this is the first release and the version is `v1.0.0`.
- A new release raises the second number and resets the third (`1.2.0` to `1.3.0`). A
  hotfix raises the third (`1.2.0` to `1.2.1`). If the user names a version, use it.
- The release branch is named after the version it ships: `release/vX.Y.Z` (constitution,
  Branching). It needs no task in `tasks.md`.
- If an open PR from `release/vX.Y.Z` to `main` exists, update it (Step 3). Otherwise create
  the branch and the PR (Step 2).
- Release branches are never deleted, before or after the merge. Do not pass `--delete-branch`
  when merging a release PR.

### Which `staging` commits are not released yet

Each task lands on `staging` as one squash commit, the `mergeCommit` of its PR. A squash on
`main` hides the individual commits, so `git cherry` cannot tell what shipped. Use the record
instead:

- Up to v1.0.1, releases were cut from `staging` itself, so every commit on `staging` up to and
  including `4ab6e72` (the v1.0.1 merge-back) is on `main` already.
- From then on, each merged release PR lists the `staging` PRs it cherry-picked in its "How this
  branch was built" section. A `staging` PR named there is released.
- Everything else merged into `staging` after `4ab6e72` is a candidate.

Show the user the candidates (PR number, title, type) and ask which go in, unless they already
said ("everything", or a list). State the previous and new version, the branch name, and the PRs
to cherry-pick before creating anything.

## Step 2: Create or refresh the branch

New branch, cut from `main` (the latest release):

```bash
git switch -c release/vX.Y.Z origin/main
git cherry-pick <mergeCommit of the first chosen PR> <next> ...   # in the order they merged into staging
git -c credential.helper= -c credential.helper='!gh auth git-credential' push -u origin release/vX.Y.Z
```

- Pick the PRs' squash commits in merge order. If a commit on `staging` is a true merge commit
  (it has two parents), use `git cherry-pick -m 1 <sha>`.
- When a pick conflicts because it builds on a `staging` commit that is not in this release,
  keep `main`'s side and add only the picked PR's own change. If that is not possible, stop and
  ask whether to add the missing PR too. Record each resolution for the "How this branch was
  built" section.
- Do not change anything else on the branch.

Refresh an existing release branch (the user adds a PR to the release, or `main` moved):

- To add a PR, cherry-pick its squash commit onto the branch and push normally.
- If `main` gained a hotfix after the branch was cut, rebase the branch onto `origin/main`
  (constitution, Merging) and push with `--force-with-lease` only after telling the user why.
  Otherwise never force-push.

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
git log --oneline origin/main..origin/release/vX.Y.Z
git diff --stat origin/main...origin/release/vX.Y.Z
```

- Task numbers and user stories come from `specs/*/tasks.md` (phase headings give the story,
  task lines give the range) and `spec.md` (the story's one-line goal).
- The cherry-picked PRs' branch names (`feature/task-123`) and titles give the task id and the
  commit type.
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
`release/vX.Y.Z` is cut from `main` at vA.B.C (`<short sha>`), with these `staging` PRs
cherry-picked in the order they merged: #101, #102, #105. `main` is not merged back into
`staging` afterwards.

- **Migrations shipping (N):** each new migration with the tables or columns it changes, or `none`.
- **Skipped:** `staging` PRs not in this release, and why.
- **Conflict resolution:** what was kept or dropped in each conflicting pick, or `none`.
- **Check:** how many changed files are identical to `staging`, and what the rest are.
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
- The cherry-pick list is the record the next release reads (Step 1), so it MUST name every
  picked PR by number.
- Check: count files that differ from `staging`. Skipped PRs and conflict resolutions are the
  expected reasons:

  ```bash
  git diff --name-only --diff-filter=AM origin/main origin/release/vX.Y.Z | while read f; do
    [ "$(git rev-parse -q --verify origin/release/vX.Y.Z:"$f")" = "$(git rev-parse -q --verify origin/staging:"$f")" ] || echo "differ $f"
  done
  ```

- Verified locally: CI's three jobs (lint, type check and unit tests; API integration tests;
  end-to-end tests) on the branch tip, taken from `gh pr checks` or `gh run list`. Add local
  counts only if they were run on this tip. Say plainly what could not run.
- Always add ⚠️ lines for: no tags yet (first version assumed), hand-resolved conflicts, and
  any open launch decision or unverified native build.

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
and anything skipped or not verified. The user merges the PR, or asks you to. Step 8 follows
the merge.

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

There is no merge-back: `main` is not merged into `staging` (constitution, Branching rule 4).
The release branch stays on GitHub.

## Hotfixes

A hotfix is cut from `main`, not `staging`: `hotfix/task-NNN` (hotfixes keep task ids), a patch
version, and a PR straight to `main` with the same title format (`Release (v1.2.1): <the fix>`)
and a short description (one Bugs entry and the checks). Tag it like a release. Then bring the
fix to `staging`: cherry-pick the hotfix commit onto a `fix/task-NNN` branch from `staging`,
open a PR to `staging`, and squash-merge it with `--delete-branch`. Delete the hotfix branch
after that.
