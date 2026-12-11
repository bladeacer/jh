# PLAN

Project root: go-login-crud/jh (go.mod is the manifest). Go 1.27 with nodwarf5.
Source files sit at the root; tests live under tests/ with package tests. Check
with `go test ./tests/`. This change adds a logout endpoint that invalidates a
session token so the token can no longer authenticate later requests.

## v0.1.0

### feat: Add logout endpoint that invalidates the session token

Files:
- edit `main.go`
- edit `auth.go`
- edit `session.go`
- create `tests/logout_test.go`

Check: go test ./tests/

- [ ] Add a session store method that removes one token from the active session set.
- [ ] Add a logout handler that reads the session token, invalidates it, and returns success.
- [ ] Register the logout route in the router so clients can reach the handler.
- [ ] Add tests that log out, then confirm the invalidated token is rejected on a later call.
- [ ] Run `go test ./tests/` and confirm the suite passes.
