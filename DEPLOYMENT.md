# Publishing the blackboard

[Deploy blackboard](https://github.com/louispthi/infinite-blackboard/actions/workflows/deploy.yml) runs on pull requests into `main`, pushes to `main`, and manual runs. Only the latest commit on `main` can publish. Pull requests run checks without the deployment job.

Before the first analytics release, follow the [PlanetHoster and privacy checklist](analytics/README.md#planethoster-launch-checklist). The **Analytics review** job runs a disposable demo without production access. Download the PR’s **blackboard-review** artifact for screenshots and a local copy. Merging to main triggers automatic publication.

## Production access

Use the GitHub `production` environment with **Selected branches and tags** limited to the branch `main`. Store both secrets in that environment. Remove any repository-level copies so other jobs cannot use them.

- `PH_USER` holds the N0C SSH username.
- `PH_DEPLOY_KEY` holds a dedicated OpenSSH private key including the BEGIN and END lines. Only the public half belongs in N0C under **Files → SSH keys**.

The server’s public host key is pinned in the workflow. Verify any replacement through the authenticated PlanetHoster panel. The account needs the N0C Python 3.12 runtime at `/opt/alt/python312/bin/python3`, and a writable home directory on the same filesystem as `public_html`.

The key grants hosting account access. Restrict write access, protect `main` against deletion and force pushes, and require pull requests and the aggregate **Blackboard tests** check. See [security controls](SECURITY.md). Review workflow and deployment script changes before merging. For a solo project, a pull request rule can require checks without requiring a second reviewer.

To rotate the key, add the new public key in N0C, update the environment secret, run the workflow and then revoke the old key in N0C. Revoke compromised keys immediately.

## What gets published

The runner packages only tracked files listed in [public-files.txt](scripts/public-files.txt). Update it when adding or removing public resources. Only one PHP endpoint is permitted, `insights.php`. The private PHP configuration, database migration, cleanup script and demo stay outside the package. Keep private material out of this public repository. The runner sends a ZIP over SSH on port 5022. No archive is placed in the public directory.

The server locks the deployment, checks the archive digest, stages files outside the document root and backs up changed files. It replaces files individually with mode `644`, putting the homepage last among site files. This avoids partial file writes, although a visitor could see a mix of versions during the switch. The last confirmed manifest lives in `~/.blackboard-deploy/files.json`.

Files removed from Git are removed from the site only if recorded in the previous manifest and unchanged on the server. A manually modified obsolete file stops the release for review. Apart from the cache block below, untracked files and `.well-known` are left alone. The first managed release establishes the manifest.

## Browser caching

On the next page load, HTML and CVs must revalidate with the server (`no-cache`). A browser can reuse an unchanged response after validation. Scripts and styles can stay fresh for one hour, fonts and images for 30 days. The site never applies these rules to the private analytics API.

The release builder adds `?v=` and the first 16 hex digits of each asset’s SHA-256 digest. Keep references as literal relative paths in quotes or CSS `url(...)`. Do not add version strings by hand. The builder processes image, font and PDF references inside scripts and styles before hashing those files for the two HTML pages. For instance, replacing a font changes its URL and the stylesheet URL. This happens in the release package, leaving the source tree unchanged.

On PlanetHoster the installer maintains only the block between `# BEGIN blackboard cache` and `# END blackboard cache` in `public_html/.htaccess`. Keep N0C rules outside these markers. The rules match only exact released URL paths, including the homepage. The installer applies the cache block last and restores it first on rollback. A single homepage check runs before parallel checks, without retries, to minimize disruption if the host rejects a directive. The installer rejects symlinks and ambiguous markers. It backs up the file outside the web root and restores it on verification failure. The ZIP cannot supply an arbitrary `.htaccess`.

Publication requires Apache-compatible `<If>` expressions on `REQUEST_URI` and `Header` overrides. The runner checks the actual versioned URLs, response bytes and Cache-Control directives over HTTPS before confirming. If the hosting layer overrides them, review the failed URL and ask PlanetHoster about header overrides before retrying.

After the first rollout, use Chrome DevTools → Network with **Disable cache** unchecked. Load the homepage, navigate away and return via the address bar. Inspect the HTML response for `no-cache` and the script requests for `?v=` and `max-age=3600`. Already open tabs and previously cached responses cannot be invalidated remotely. Old version strings do not preserve historical file contents.

## Browser security headers

The same managed block applies response headers to the exact static paths. The board allows same-origin framing for the atlas, data images for the generated chalk cursors, and only same-origin scripts and styles. The dashboard disallows embedding and permits its inline chart styling. Both pages block native form submission (dashboard actions use same-origin fetch). The private JSON endpoint keeps its own restrictive PHP headers. Fonts use `ForceType font/woff2` and the verifier checks MIME types before accepting a release with `nosniff`.

**HSTS is host-wide.** The initial HTTPS policy lasts five minutes and excludes subdomains and preload. A successful HTTPS response can refresh that duration. Restoring files does not undo a browser's remembered policy. Before extending it, verify the certificate renewal process, canonical redirects, fonts, drawing tools, dashboard login and atlas on the live origin. After a successful observation period, raise `HSTS_SECONDS` in `scripts/release.py` and its rollout assertion in `tests/test_release.py` through separate reviewed changes. Suggested stages are 86400 seconds, 2592000 seconds and finally 31536000 seconds. No increase is automatic. To withdraw the policy, serve `max-age=0` over working HTTPS, which takes effect when a browser receives it.

## Verify or recover

The server checks every published file against the staged content. GitHub then checks static files and the homepage over HTTPS and verifies PHP executes by checking its expected GET refusal. A successful check does not validate the private database configuration. A failed verification, timeout waiting for confirmation or ordinary disconnect triggers restoration of the files changed in that run.

Check the Actions log after a failure. Resolve the cause and select **Run workflow** on `main` to retry. For a regression after publication, submit a corrective PR that preserves the current release validator and required checks. Do not rerun a stale commit. A server crash or hard kill can interrupt restoration. Check the live files and redeploy the last known good content through `main` if needed.

## Retiring analytics safely

A single revert to the original static release tooling can fail because that validator rejects `insights.php` in the previous manifest. For an emergency, first disable new enrollment and tracking on the server while preserving inspection, withdrawal, cleanup and a contact route. Verify collection has stopped. Obtain approval for any production intervention.

1. Keep the current release validator and security gates. Prepare a PR removing analytics from the public manifest and public source files when deletion requests and retention are handled. Update the corresponding release assertions and retire the analytics browser suite in favor of a static-only regression test that confirms no collection. Keep the required aggregate status active.
2. After approval and deployment, verify the endpoint is gone, the static site works, and the confirmed server manifest no longer lists the PHP file. If the server file was modified manually, reconcile it before deployment. The installer refuses to remove locally modified files.
3. Only then consider reverting the PHP allowance in the validator. Database disposal, owner session revocation, private files and backups require separate handling. Do not restore erased records.
