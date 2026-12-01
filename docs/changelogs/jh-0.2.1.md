### jh 0.2.1

Date: _2026-12-01_

Release 0.2.1 fixes the CI install. The GitHub Actions workflow uses pnpm
11.3.0, which stops a frozen install when a dependency build script has no
decision.

## Correctness

### Fix the frozen install in CI

pnpm 11 replaced `onlyBuiltDependencies` with `allowBuilds`, and no longer
reads the `pnpm` field in `package.json`. `pnpm-workspace.yaml` now approves
the `esbuild` postinstall script:

```yaml
allowBuilds:
  esbuild: true
```

`pnpm install --frozen-lockfile` exits 0 with pnpm 11.3.0, and the esbuild
postinstall runs.

## Version

This release is version 0.2.1.

## Version Policy

This is a patch release. It corrects the install configuration and changes no
plan format or command.
