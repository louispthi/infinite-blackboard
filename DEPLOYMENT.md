# Publishing the blackboard

[Deploy blackboard](https://github.com/louispthi/infinite-blackboard/actions/workflows/deploy.yml) runs on pull requests into `main`, pushes to `main`, and manual runs. Only the latest commit on `main` can publish. Pull requests run checks without the deployment job.

Before the first analytics release, follow the [PlanetHoster and privacy checklist](analytics/README.md#planethoster-launch-checklist). The **Analytics review** job runs a disposable demo without production access. Download the PR’s **blackboard-review** artifact for screenshots and a local copy. Merging to main triggers automatic publication.

## Production access

Use the GitHub `production` environment with **Selected branches and tags** limited to the branch `main`. Store both secrets in that environment. Remove any repository-level copies so other jobs cannot use them.

- `PH_USER` holds the N0C SSH username.
- `PH_DEPLOY_KEY` holds a dedicated OpenSSH private key including the BEGIN and END lines. Only the public half belongs in N0C under **Files → SSH keys**.

The server’s public host key is pinned in the workflow. Verify any replacement through the authenticated PlanetHoster panel. The account needs the N0C Python 3.12 runtime at `/opt/alt/python312/bin/python3`, and a writable home directory on the same filesystem as `public_html`.

The key grants hosting account access. Restrict write access, protect `main` against deletion and force pushes, and require pull requests and the **Blackboard tests** and **Analytics review** checks. Review workflow and deployment script changes before merging. For a solo project, a pull request rule can require checks without requiring a second reviewer.

To rotate the key, add the new public key in N0C, update the environment secret, run the workflow and then revoke the old key in N0C. Revoke compromised keys immediately.

## What gets published

The runner packages tracked root HTML, CSS, JS and PDF files plus approved files under `assets/` and the single entry point `insights.php`. The private PHP configuration, database migration, cleanup script and demo stay outside the package. Keep private material out of this public repository. The runner sends a ZIP over SSH on port 5022. No archive is placed in the public directory.

The server locks the deployment, checks the archive digest, stages files outside the document root and backs up changed files. It replaces files individually with mode `644`, putting the homepage last. This avoids partial file writes, although a visitor could see a mix of versions during the switch. The last confirmed manifest lives in `~/.blackboard-deploy/files.json`.

Files removed from Git are removed from the site only if recorded in the previous manifest and unchanged on the server. A manually modified obsolete file stops the release for review. Other untracked files and `.well-known` are left alone. The first managed release establishes the manifest.

## Verify or recover

The server checks every published file against the staged content. GitHub then checks static files and the homepage over HTTPS and verifies PHP executes by checking its expected GET refusal. A successful check does not validate the private database configuration. A failed verification, timeout waiting for confirmation or ordinary disconnect triggers restoration of the files changed in that run.

Check the Actions log after a failure. Resolve the cause and select **Run workflow** on `main` to retry. For a regression after a successful deployment, revert the offending change in a pull request and merge it. Do not rerun a stale commit. A server crash or hard kill can interrupt restoration. Check the live files and redeploy the last known good content through `main` if needed.
