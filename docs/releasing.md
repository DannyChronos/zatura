# Releasing

`0.1.0` is the first release: FedaPay, Paystack, fifteen scenarios, the probe and
the demo. It is not published yet. `0.2.0` will carry CinetPay, or refunds,
whichever lands first.

## One-time setup

1. Create an account on [npmjs.com](https://www.npmjs.com/signup) and enable
   two-factor authentication.
2. Publish `0.1.0` **once** from your machine, because npm only lets you
   configure trusted publishing on a package that already exists:

   ```bash
   npm login
   npm publish --access public
   ```

   `prepublishOnly` runs `npm run check` first, so a broken build cannot be
   published.
3. On npmjs.com, open the package → **Settings → Trusted publishing** and add:

   | Field | Value |
   | --- | --- |
   | Publisher | GitHub Actions |
   | Repository | `DannyChronos/zatura` |
   | Workflow | `release.yml` |
   | Environment | *(empty)* |

   From this point, no token is needed: the workflow authenticates with OIDC.

## Releasing a new version

```bash
# 1. describe the change; changesets updates package.json and CHANGELOG.md
npx changeset
npm run release:version   # changeset version, then syncs src/version.ts

# 2. verify, commit, tag
npm run check
git add -A
git commit -m "chore: release 0.2.0"
git tag v0.2.0
git push origin develop --tags
```

Pushing the tag starts `.github/workflows/release.yml`, which runs the full check
and then `npm publish --provenance`. The package page then shows *Built and
signed on GitHub Actions*, and users can verify the tarball came from this
repository.

## If the workflow fails

- **`404 Not Found` on `PUT` right after "Provenance statement published"** — npm
  hides an authentication failure behind a 404. Either the npm in the runner is
  older than 11.5.1 (the workflow upgrades it for that reason), or the trusted
  publisher on npmjs.com does not match exactly: owner `DannyChronos`,
  repository `zatura`, workflow `release.yml`, environment empty.
- **`403 Forbidden`** — trusted publishing is not configured for this repository
  and workflow, or the package does not exist yet. Publish once manually, then
  configure it.
- **`E422` / version already exists** — the tag and `package.json` disagree. Bump
  the version, commit, and push a new tag; never re-tag the same commit.
- **`provenance` errors** — the job is missing `id-token: write` in
  `permissions`, or the repository is private.

## What not to do

Do not publish from a laptop once trusted publishing is configured: the package
would lose its provenance, and the tarball would no longer be traceable to a
commit. The manual path above exists only for the very first publication.
