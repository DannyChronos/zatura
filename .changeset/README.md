# Changesets

This folder holds the release notes for zatura, managed with
[Changesets](https://github.com/changesets/changesets).

## Adding a changeset

Every pull request that changes published code must include one:

```bash
npx changeset
```

Pick the bump type (`patch` for a fix, `minor` for a feature, `major` only for a
breaking change) and write one sentence that a user can understand.

`0.1.0` is the baseline and has no changeset: it predates the first release.

## Releasing

```bash
npx changeset version    # bumps package.json and writes CHANGELOG.md
npm run check
npm publish --provenance
```

Publication is meant to run from CI on `main`, with `NPM_TOKEN` configured as a
repository secret. Do not publish from a laptop: provenance only comes from the
CI identity.
