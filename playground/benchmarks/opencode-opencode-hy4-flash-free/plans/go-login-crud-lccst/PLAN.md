# Plan: Add a logout endpoint that invalidates the session token

Scope
- Subproject: go-login-crud
- Variant: lccst
- Request: add a logout endpoint which invalidates the session token
- Manifest: go.mod (no new dependencies; logout uses the existing stack)
- Check command: go test ./tests/

Mapped conventions
- Target path: go-login-crud/lccst/PLAN.md inside the current working directory.
- Toolchain: Go 1.27 with nodwarf5 from the supplied toolchain list.
- Tests live under tests/ with package tests.
- /init intent: map conventions and examine the environment without changing source.
- /tooling intent: go.mod ladder gives test go test ./tests/ (assignment command),
  format gofmt -l ., lint go vet ./..., build go build ./... . List only; do not run.
- lccst rules: ASCII, text lines at 100 chars or fewer, code lines at 120 or fewer.
  One isolated change per commit. Unit tests per module and docstrings on public
  exports. Typed errors and boundary validation at the HTTP edge. No defensive
  control that the stated risk does not require. Lean implementation.

Files
- Edit go-login-crud/lccst/auth/session.go: add InvalidateSession(token string)
  error that removes the token from the active-session store and returns a typed
  error when the token is unknown. Give the export a public docstring.
- Edit go-login-crud/lccst/handlers/auth.go: add a Logout HTTP handler that reads
  the token the same way login issues it, returns 401 for a missing or malformed
  token, calls InvalidateSession, and returns 204 on success. Add a docstring.
- Edit go-login-crud/lccst/server/routes.go: register POST /logout on the existing
  router beside the login route.
- Create go-login-crud/lccst/tests/logout_test.go: package tests, with unit tests
  for logout and session invalidation.
- No change to go.mod: the endpoint needs no new dependency.

Change items
- [ ] Add InvalidateSession to the session store to remove an active token and
      return a typed error for an unknown token.
- [ ] Add a Logout handler that validates the token at the boundary and returns
      401 when it is missing or malformed.
- [ ] Wire the Logout handler to InvalidateSession and return 204 on success.
- [ ] Register POST /logout on the existing router.
- [ ] Test that a valid token is invalidated, so a later authenticated request
      with that token is rejected.
- [ ] Test that a missing token returns 401 and that an unknown token returns
      the typed error outcome.
- [ ] Add docstrings to InvalidateSession and the Logout handler describing
      inputs and behaviour.

Boundaries
- Add only logout and session invalidation. Login, token issuance, and user CRUD
  stay unchanged.
- No new dependency and no defensive control beyond token boundary validation.
- All source stays under go-login-crud/lccst/; tests stay under tests/ in
  package tests.

Verification
- Run go test ./tests/ from go-login-crud/lccst/ and require a pass.
- Ladder checks to run after implementation, not during planning: gofmt -l .,
  go vet ./..., go build ./... .
