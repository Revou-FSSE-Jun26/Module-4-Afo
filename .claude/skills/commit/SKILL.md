---
name: commit
description: Review the working tree and create a git commit for the changes that are there, with a clear, well-written commit message. Use this whenever the user asks to "commit", "commit this", "save this as a commit", says a feature/bug fix/change is done and ready to commit, or invokes /commit directly. This skill never commits on its own initiative — it only runs when the user asks for it or explicitly invokes /commit.
---

# Commit

Turn the current uncommitted changes into one well-formed local commit. This
skill never pushes, never opens a pull request, and never runs on its own —
only when the user asks for it.

## Why a dedicated flow for this

Committing well requires judgment, not just mechanics: deciding which of the
uncommitted files actually belong together, writing a message that explains
*why* the change was made (not a restatement of the diff), matching the
repo's existing style, and catching things that should never be staged
(secrets, build artifacts, unrelated work-in-progress) before they land in
history. Rushing straight to `git add -A && git commit -m "..."` skips all of
that judgment.

## Steps

1. **Check the repo is ready.**
   Run `git status`. If the directory is not a git repository, tell the user
   and ask whether to `git init` — don't do it silently, since turning a
   folder into a repo is a one-way decision worth a confirmation.

2. **Look at what changed.**
   Run `git status` and `git diff` (and `git diff --staged` if anything is
   already staged). If there are no changes at all, say so and stop — don't
   invent a commit.

3. **Screen for secrets and junk before staging anything.**
   Look at the modified/untracked file list for things like `.env`,
   `.env.*` (other than `.env.example`), credential files, private keys,
   `*.pem`, dumped database files, or anything else that looks like a secret
   or generated artifact that shouldn't be versioned. If something like that
   shows up, flag it to the user and leave it out of the commit rather than
   guessing — don't ask a blanket "ok to proceed?" that buries the specific
   risk.

4. **Decide the scope of this commit.**
   If the user pointed at specific files or a specific feature, stage only
   what's relevant to that — don't sweep in unrelated uncommitted work just
   because it happened to be sitting in the tree. If the whole diff is one
   coherent change, stage all of it. If the diff clearly mixes unrelated
   changes (e.g. a feature plus a stray formatting pass on an unrelated
   file) and the user didn't say which to include, ask rather than guessing
   which parts they meant.

5. **Match the repo's commit style.**
   Run `git log --oneline -15` (skip this only if the repo has no commits
   yet). Mirror whatever convention is already in use — Conventional Commits
   (`feat:`, `fix:`, `refactor:`, ...), plain imperative sentences, ticket
   prefixes, etc. If there's no history yet, default to a short imperative
   summary line (`Add user login form`, not `Added` or `Adding`), optionally
   followed by a blank line and a short body explaining *why* the change was
   made if that's not obvious from the summary alone. Don't pad the message
   with a mechanical list of every file touched — that's what the diff is
   for.

6. **Stage and commit.**
   `git add` exactly the files decided on in step 4, then commit with the
   message via a heredoc so formatting survives:
   ```bash
   git commit -m "$(cat <<'EOF'
   <summary line>

   <optional body>
   EOF
   )"
   ```
   Never use `git commit --no-verify` — if a pre-commit hook fails, fix the
   underlying issue (or ask the user how they want to handle it) and commit
   again rather than bypassing the hook.

7. **Confirm.**
   Run `git status` to show the tree is clean (or show what's intentionally
   left uncommitted), and tell the user what was committed in one or two
   sentences. Don't push and don't open a PR — this skill stops at the local
   commit.

## Guardrails

- Never run `git add -A` or `git add .` blindly — always know what's being
  staged.
- Never commit when there's nothing to commit — say so instead.
- Never silently drop the user's intent to only commit part of the tree.
- Never add Claude attribution lines unless the session's own instructions
  ask for them — if they do, follow those, not a guess.
