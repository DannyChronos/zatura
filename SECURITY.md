# Security policy

## Supported versions

`0.1.x` is the current line. It is not published to npm yet; the source on
`main` is the reference.

## Reporting a vulnerability

Open a **private security advisory** on GitHub: *Security* → *Report a
vulnerability*. Do not open a public issue.

Please include:

- what an attacker could do (double credit, forged signature accepted, data
  leak through the probe, remote target reached without `--allow-remote`),
- the smallest reproduction you have,
- the version or commit you tested.

Expect an answer within a week. There is no bug bounty.

## What zatura is, security-wise

zatura is a **testing tool**: it sends deliberately hostile webhook traffic.
Two consequences:

- Running it against a system you do not own is abuse, not a vulnerability.
  Reports about zatura being used against third parties are out of scope.
- The tool itself holds secrets at runtime. It reads the webhook secret from an
  environment variable, never writes it to a file, and never prints it. If you
  find a path where a secret appears in output, a report, a log or a JSON
  payload, that is a vulnerability worth reporting.

## Built-in safeguards

- The target must be `localhost`, `127.0.0.0/8` or `::1`; anything else needs
  `--allow-remote`, which cannot be set from `zatura.config.json`.
- Redirects are never followed, and every request has a timeout.
- The probe route is documented as development-only and must answer `404` when
  `NODE_ENV` is `production`. The reference implementation enforces it.
- No telemetry, no network call other than the target, the probe and the
  provider confirmation your example server chooses to make.

## Handling secrets

- Use the provider's **test** keys. zatura is not built to touch live money.
- Keep the secret in an environment variable (`ZATURA_SECRET` or the name given
  by `secretEnv`), never in `zatura.config.json`.
- If a test key leaks, rotate it in the provider dashboard. A leaked test key
  cannot move money, but it can forge webhooks against your test server.
