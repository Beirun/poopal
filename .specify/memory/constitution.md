<!--
SYNC IMPACT REPORT (temporary review scratch; remove before committing this file)

Version change: (template, unversioned) -> 1.0.0 -> 1.1.0 -> 1.2.0 -> 1.3.0 -> 1.4.0 -> 1.4.1 -> 1.5.0
Bump rationale: 1.0.0 was the first adoption; every placeholder was unfilled.
  1.1.0 materially expands the Commits section with the full commit-format rules.
  1.2.0 materially expands Branching: main is production, staging is staging, and work flows
  feature branch -> staging -> release branch -> main.
  1.3.0 adds a separate hotfix path: hotfix branch -> main, then merged back into staging.
  1.4.0 adds a Development environment subsection: Docker for supporting services.
  1.4.1 fills the toolchain from the first plan (resolves TODO(TOOLCHAIN)). Wording only,
  no principle changes.
  1.5.0 adds a Merging subsection: squash and merge for task branches into staging and for
  release and hotfix branches into main, and always rebase onto the target before merging.

Modified principles: none (all new)
  I.   Code Quality
  II.  Test-First (NON-NEGOTIABLE)
  III. Test Integrity
  IV.  Maintainability and Simplicity
  V.   Small, Traceable Changes

Added sections: Quality Gates and Constraints; Development Workflow; Governance (filled)
Removed sections: none

Deviation from the request:
  - Branch format was requested as `<type>: <task-###>`. Git forbids ":" and spaces in ref
    names, so the constitution uses `<type>/<task-###>` (for example `feature/task-042`).
    Change the separator in Development Workflow if a different valid form is preferred.

Deferred items: none.

Templates checked, not modified (read at runtime): plan-template.md, spec-template.md,
tasks-template.md. The plan template's Constitution Check gate picks up the principles below.
-->
# Poopal Constitution

## Core Principles

### I. Code Quality

- Every change MUST pass the project's formatter, linter, and type checker (where the language
  has one) with no new warnings. A suppression MUST carry an inline comment that gives the reason.
- Names MUST describe intent. A function does one job, and a module has one reason to change.
- Dead code, commented-out code, and TODO comments without a task id MUST NOT be merged.
- Errors MUST be handled or passed up the call chain on purpose. Catching an error and
  discarding it silently is prohibited.

Rationale: code is read far more often than it is written. Automated checks settle style
arguments so reviews can spend their time on design and correctness.

### II. Test-First (NON-NEGOTIABLE)

- Tests MUST be written before the code they cover. The order is: write the test, watch it fail
  for the expected reason, write the minimum code to pass, then refactor with the tests green.
- A bug fix MUST start with a failing test that reproduces the bug.
- Throwaway spikes are allowed to skip tests, but the spike MUST be deleted or rewritten
  test-first before anything is merged.

Rationale: a test that has never failed has not shown it can catch anything. Writing it first
also forces the interface to be thought through before the implementation exists.

### III. Test Integrity

- Unit tests MUST cover business logic. Integration tests MUST cover module boundaries,
  persistence, external service contracts, and shared schemas. End-to-end tests MUST cover the
  main user journeys named in each spec.
- Every acceptance scenario in a feature's `spec.md` MUST map to at least one automated test.
- Tests MUST be deterministic. Network access, the system clock, and randomness MUST be
  controlled or faked. A flaky test MUST be fixed or quarantined under a tracked task, and it
  MUST NOT be silently retried until it passes.
- A test MUST NOT be weakened, skipped, or deleted to get a build green. If the expected
  behavior changed, update the test and say so in the pull request.
- The full suite MUST run in CI on every pull request, and a failure MUST block the merge.

Rationale: a suite people do not trust gets ignored, and an ignored suite stops protecting
anything.

### IV. Maintainability and Simplicity

- Start with the simplest design that satisfies the spec. Add an abstraction only when at least
  two existing callers need it.
- Each new dependency MUST be justified in the pull request: what it replaces, whether it is
  actively maintained, and what its license allows.
- Comments MUST explain why the code does something. Anything a reader can learn from a good
  name or a type does not need a comment.
- A decision that affects more than one module MUST be recorded with its reason in the feature's
  `plan.md` or in the project docs.
- Any departure from these principles for the sake of complexity MUST be recorded in the plan's
  Complexity Tracking section, with the simpler alternative and why it fell short.

Rationale: most of a codebase's cost comes after the first release. Every speculative layer or
dependency is one more thing to read, upgrade, and debug.

### V. Small, Traceable Changes

- Every change MUST trace to a task id, through its branch name and its pull request.
- One commit carries one intent. A refactor and a behavior change MUST go in separate commits.
- A pull request MUST stay small enough for a reviewer to hold in their head. When a task is
  larger, split it into more tasks before opening the pull request.

Rationale: small, labeled changes are easy to review, to revert, and to find again with
`git log` or `git blame` months later.

## Quality Gates and Constraints

A pull request MAY merge only when all of the following hold:

1. Format, lint, and type checks pass.
2. The full test suite passes in CI.
3. New or changed behavior has tests that were written first (Principle II).
4. Review comments are resolved, and the reviewer has checked the change against this
   constitution.
5. The plan's Constitution Check passes, or each violation is justified in Complexity Tracking.

Toolchain, chosen in the plan for feature 001 (`specs/001-poop-tracker-toilet-finder/plan.md`):

- Languages: TypeScript in strict mode for the app, the API, and shared code. Rust for the
  Tauri shell.
- Formatters: Prettier for TypeScript, Vue, CSS, and JSON. `cargo fmt` for Rust.
- Linters: ESLint with `eslint-plugin-vue` and `typescript-eslint`. `cargo clippy` for Rust.
- Type checkers: `vue-tsc` and `tsc`. The Rust compiler.
- Test runners: Vitest for unit, component, and API integration tests. Playwright for
  end-to-end tests. `cargo test` for Rust.

CI MUST run all of these on every pull request. Changing a tool in this list needs a PATCH
amendment that names the replacement.

### Development environment

Local development uses Docker for every supporting service, such as the shared database and
any backend services.

- A developer MUST be able to start, stop, and reset the environment with one command each,
  with no manual installs of those services.
- The environment MUST start with the database set up and loaded with sample data, so the
  features can be tried straight away.
- The commands and setup steps MUST be documented in the project's README.
- The native app shell and mobile toolchains run on the developer's machine, not in a
  container. Docker covers local development only.
- CI SHOULD start its services from the same container definitions, so tests run against the
  same services that developers use.

Rationale: a one-command setup keeps new contributors productive on day one and removes
"works on my machine" differences in service versions and configuration.

## Development Workflow

### Branching

The repository has two long-lived branches:

- `main` is production.
- `staging` is the staging environment.

Both change only through pull requests. Work moves in one direction:

```
feature branch -> staging -> release branch -> main
```

1. A new feature, fix, or other task MUST branch out from `staging` and merge back into
   `staging` through a pull request.
2. When `staging` holds what is ready to ship, a release branch is cut from `staging`. The
   release branch MUST NOT receive new features. It merges into `main` through a pull request.
3. Only release branches and hotfix branches merge into `main`. A feature branch MUST NOT
   target `main`.
4. Any change made on a release branch or hotfix branch MUST also be merged back into
   `staging`, so the two branches do not drift apart.

Hotfixes follow a separate path that skips `staging`:

```
hotfix branch -> main (then merged back into staging)
```

A hotfix branch is cut from `main` and merges straight into `main` through a pull request. It
is reserved for urgent production fixes. Everything else follows the main flow above.

Branch names use the format `<type>/<task-###>`, for example `feature/task-042`.

- `<type>` is one of `feature`, `fix`, `hotfix`, `refactor`, `style`, `test`, `docs`, `build`,
  `ci`, `chore`, or `release`. These match the commit types.
- `<task-###>` is the literal word `task`, a hyphen, and the task number padded to three digits.
  A release branch uses the id of its release task, for example `release/task-100`.
- One branch serves one task. Branches are deleted after merge.

### Merging

How a pull request lands depends on where it goes:

- A task branch (any type except `release` and `hotfix`) merges into `staging` with **squash and
  merge**, so each task becomes one commit on `staging`.
- A release branch merges into `main` with **squash and merge**, so each release becomes one commit
  on `main`.
- A hotfix branch merges into `main` with **squash and merge**, so each hotfix becomes one commit on
  `main`. Its fix is then merged back into `staging` (see Branching), also with squash and merge.
- Before any pull request is merged, its branch MUST be rebased onto its target branch, so the
  branch is up to date, the checks run against what will actually land, and the squash applies
  cleanly. A merge MUST NOT happen while the branch is behind its target.
- The squash commit message follows the `commit-format` skill. Its type is the branch's intent, and
  it MUST NOT carry a ticket or task number in the subject.
- The branch history is where test-first work is visible (Principle II): the failing test commit
  comes before the code. The reviewer checks that order on the branch before it is squashed, since
  the squash removes it from `staging`.

Rationale: one commit per task, release, and hotfix keeps `staging` and `main` easy to read,
bisect, and revert. Rebasing first keeps those commits applying to the code that is really there.

### Commits

Every commit message MUST follow the `commit-format` skill (`/commit-format`). This section
restates the skill's rules. If the skill and this section disagree, the skill wins and this
section MUST be corrected.

The subject line has this shape:

```
<Type>: <Description>
```

- `<Type>` is capitalized and is one of `Feature`, `Fix`, `Hotfix`, `Refactor`, `Style`,
  `Test`, `Docs`, `Build`, `CI`, `Chore`, or `Release`.
- `<Description>` is imperative ("Add feature", not "Added feature" or "Adds feature"), so it
  reads as "This commit will ...".
- The description starts with a capital letter and has no period at the end.
- The subject SHOULD stay under 50 characters.
- The subject MUST NOT contain a ticket or task number. The branch and pull request carry it.
- The type is chosen by intent, and each commit has one intent.

Good:

```
Feature: Add course enrollment form
Fix: Resolve login timeout issue
Refactor: Extract database connection logic
Test: Add unit tests for user service
Docs: Update API documentation
Style: Fix indentation in user controller
```

Bad: `fix: fixed the login bug`, `Feature: adds new course form`, `updated stuff`,
`Fix: Login timeout issue.`, `WIP`, `oops`.

Body and trailers:

- Add a body only when the subject cannot carry the reason for the change.
- A commit MUST NOT include a `Co-Authored-By: Claude` line, a `Generated with ...` line, or
  any other AI attribution.

The skill covers commit messages only. Branch names, pull request titles, and what to stage
are governed by the rest of this constitution.

### Review

Every change reaches `staging` through a pull request from its feature branch, and reaches
`main` only through a pull request from a release branch or a hotfix branch. The reviewer
checks each pull request against this constitution. A hotfix pull request goes through the
same quality gates as any other. Every pull request is rebased onto its target and merged by the
method in the Merging section. While the project has a single contributor, the author performs the
review and records the result in the pull request description.

## Governance

This constitution supersedes other practices and informal habits in this repository.

- Amendments: propose an amendment in a pull request that edits this file, states the reason,
  and, for any removed or redefined principle, describes how existing code and tasks will be
  brought into line. The pull request follows the branching and commit rules above.
- Versioning: the constitution uses semantic versioning. MAJOR is for removing or redefining a
  principle in a backward-incompatible way. MINOR is for adding a principle or section, or
  materially expanding guidance. PATCH is for clarifications, wording, and typo fixes.
- Compliance: every pull request review MUST verify compliance with these principles. A
  justified exception is recorded in the plan's Complexity Tracking section. An unrecorded
  violation is a defect and MUST be fixed or recorded before merge.
- Runtime guidance: agent and contributor guidance files MUST NOT contradict this file. When
  they do, this file wins.

**Version**: 1.5.0 | **Ratified**: 2026-12-23 | **Last Amended**: 2026-12-24
