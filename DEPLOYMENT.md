# Publishing the blackboard

Push to `main` to publish to https://louispthibault.com/. Check the
[deployment log](https://github.com/louispthi/infinite-blackboard/actions/workflows/deploy.yml)
for the result. To retry after fixing access, select **Run workflow** on
`main`. To roll back, revert the offending commit and push the revert to
`main`. Older workflow runs cannot deploy over newer commits.

The workflow checks JavaScript syntax and packages root HTML, CSS, JS and
PDF files and the contents of `assets/`. Keep private material out of this
public repository. Add other public file types to the packaging step when
needed. Uploads overwrite matching files in `~/public_html` with mode
`644`. Files removed or renamed in Git remain online until removed in N0C.
The workflow leaves `.well-known` alone. It checks the live homepage against
the commit after upload.

## SSH access

Use a dedicated Ed25519 key pair without a passphrase. In PlanetHoster
N0C, add the **public** key under **Files → SSH keys**. Set two GitHub
[repository Actions secrets](https://github.com/louispthi/infinite-blackboard/settings/secrets/actions):

- `PH_USER` holds the N0C SSH username.
- `PH_DEPLOY_KEY` holds the entire OpenSSH private key including the
  BEGIN and END lines.

The server's public host key is pinned in the workflow. If the host changes,
confirm the new hostname and key through the authenticated PlanetHoster
panel before updating the workflow. Never disable host verification.

The deployment key grants hosting account access. Limit repository write
access and review workflow changes before merging. To rotate keys, add the
new public key in N0C, update the secret, run the workflow, then revoke the
old key in N0C. Revoke a compromised key immediately.
