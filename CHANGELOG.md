# @dannychronos/zatura

## 0.1.2

### Patch Changes

- A local mock that verifies another header makes every scenario fail with 401. The guide now explains the fix, which belongs in the application and in development only, with a safe default and a production guard.

## 0.1.1

### Patch Changes

- 7b84dc1: Docs: the package is scoped, so the README and the integration guide now show
  `npx @dannychronos/zatura test` for a run without installation, and explain that
  `npx zatura` is only safe once the package is installed.
