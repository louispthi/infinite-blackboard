# Keeping credentials private

## Before the first commit from each checkout

This repository is public. Never put a production credential, owner key, database export or live configuration anywhere in the checkout. Edit the real configuration directly in the hosting account outside the web root. The demo login and database password are disposable fixtures. Use a password manager for production values.

Git does not activate hooks on clone. Review the hook and installer first. On macOS or x86-64 Linux with Python 3, run these commands in a trusted clone. No Docker is needed for this check. If `git config --get core.hooksPath` already returns another path, integrate the pre-commit command into that hook instead of replacing it.

```sh
sh scripts/install-gitleaks.sh
export PATH="$HOME/.local/bin:$PATH"
git config --local core.hooksPath .githooks
.githooks/pre-commit
```

Keep that directory in your shell PATH. The installer checks the Gitleaks 8.30.1 archive against a pinned SHA-256. On other platforms install a compatible Gitleaks v8 release. If a tool is unavailable, the hook fails closed. The hook scans all staged files from Git blobs, including partial staging, and rejects credential-like filenames even if force-added. Do not bypass it. Browser edits, unconfigured clones and some Git clients can miss local hooks.

## GitHub settings and CI

- In [repository security settings](https://github.com/louispthi/infinite-blackboard/settings/security_analysis), enable **Secret scanning** and **Push protection**, and review alerts. They cover supported patterns. CI runs after a push and cannot undo disclosure.
- Keep **Protect main** active with pull requests and the existing **Blackboard tests** required status. This aggregate runs even when a dependency fails or is skipped. It requires all three jobs to pass. Keep the production environment restricted to main. Never expose production secrets to tests or use a privileged PR workflow for untrusted code.
- **Security checks** fetches full history, runs Gitleaks on all fetched refs, the checkout index and the unpacked release ZIP, and exercises a synthetic detection control. Semgrep applies the local rules in `scripts/security-rules.yml` to catch selected unsafe PHP, JavaScript and Python patterns. Metrics are disabled. The rules are targeted checks, not comprehensive security analysis.
- **Board and release tests** checks the explicit public manifest, tests recovery and opens the unpacked site in Chrome. **Analytics review** exercises owner access, expiration, separation of visitor records, sign-out, privacy and erasure using an isolated database. Only the demo and tracked source are included in the review artifact. Anyone able to access the artifact can read its contents.
- Review changes to hooks, workflow permissions, scanners, dependencies, public file lists, test fixtures and publishing scripts carefully. A contributor able to change the checks can weaken them. Require trusted review before merging. Keep GitHub account two-factor authentication enabled.

To repeat the scans locally after fetching all branches and tags, run `python3 scripts/security.py ci` in a full checkout. The synthetic control in `python3 tests/security_checks.py` deliberately produces one scanner finding, then verifies a clean file. Scanners can miss arbitrary passwords, binaries and encoded values. Keep private material entirely outside this repository.

## If a credential may have been published

Revoke or rotate it immediately, invalidate related sessions and inspect provider activity. Disable affected releases. Check branches, history, artifacts, logs, forks, caches and backups. Restrict or remove exposed copies and notify the responsible operator privately. Avoid putting a value or an unredacted log into an issue or PR. Removing a file from the latest commit is insufficient. Coordinate any history cleanup separately with the owner. A real historical finding will keep CI blocked until resolved.
