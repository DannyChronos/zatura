# Contributing

## Setup

```bash
npm install
npm run check
```

`npm run check` runs lint, typecheck, tests and build. It is what CI runs on
Node 20 and 22, and no pull request is merged without it.

## How the code is organised

Hexagonal, dependencies point inwards:

```
cli ──> application ──> domain
             │             ▲
             └── ports <───┴── adapters (providers, http, clock, config, reporters)
```

- `src/domain/` is pure: it imports nothing outside itself. ESLint enforces
  this. If you need `node:fs` or `node:crypto` there, you actually need a port.
- `src/application/` orchestrates scenarios; it depends on ports, never on
  implementations.
- `src/scenarios/` describes one dangerous situation each. No I/O of its own.
- `src/providers/`, `src/infrastructure/`, `src/reporters/` hold the adapters.
- `src/cli/` assembles everything by hand. There is no DI container on purpose.

## Adding a scenario

1. Create `src/scenarios/<id>.ts` exporting a `Scenario`.
2. Use the helpers in `src/scenarios/support.ts`: `makeEvent`, `build`,
   `deliver`, `probeState`, `is2xx`, `is4xx`. Do not duplicate them.
3. Return `passed`, `failed` or `unverified` with a reason a human can act on.
   A scenario should not throw on an expected outcome; `runScenario` only
   catches genuine crashes.
4. Add `tests/unit/scenarios/<id>.test.ts` with **two** cases: a correct server
   and a faulty one. Use `FakeClock`, `FakeSender`, `FakeProbe` and
   `fakeContext()`.
5. Register it in `src/cli/assemble.ts`.

Rules of thumb:

- Unit tests never touch the network and never wait. Use `FakeClock.sleep`.
- "Nothing was verified" is `unverified`, not `passed`. A missing probe must
  never produce a green report.
- An assertion that a forged signature is rejected must also assert the order
  was not credited: a 401 with a side effect is still a bug.

## Adding a provider

See `docs/adding-a-provider.md`. Capture a real sandbox notification first.

## Tests

| Level | Location | What it covers |
| --- | --- | --- |
| Unit | `tests/unit/` | scenarios, domain, config, ports, reporters |
| Contract | `tests/contract/` | signature accepted by the provider's official SDK |
| End to end | `tests/e2e/` | the real CLI against the example servers |

The end-to-end suite asserts both directions: the fixed server passes all eight
scenarios, the vulnerable one fails at least four. If you change a scenario,
that ratio is the thing to watch.

## Formatting

Prettier owns the layout; ESLint only reports what Prettier does not cover.
CI runs `npm run format:check`, so run the same command before pushing:

```bash
npm run format:check   # what CI runs
npm run format         # rewrites the files
```

Markdown is excluded on purpose: prose is reviewed, not machine-wrapped.

## Commits and branches

Conventional commits, one commit per roadmap step:

```
feat(domain): add payment event, ports and scenario contracts
feat(cli): add send and list commands with guarded config
test(examples): add vulnerable and fixed Express targets
```

Work happens on `develop`; `main` only receives pull requests. CI runs on every
pull request, plus pushes to `main`.

## Security

zatura sends adversarial traffic. Never point it at a system you do not own, and
never commit a real webhook secret: the config file only names the environment
variable (`secretEnv`), and `--allow-remote` cannot be set from the file.
