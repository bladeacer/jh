# Plan: Logout endpoint for go-login-crud (plain)

## Goal
Add a logout endpoint that invalidates the session token, so that a token
issued at login can no longer authenticate after logout.

## Files
- `go-login-crud/plain/go.mod` — manifest; keep as-is unless the implementation
  genuinely needs a new dependency (no new dependency is expected).
- `go-login-crud/plain/main.go` — register the logout route on the existing
  router.
- `go-login-crud/plain/auth/handlers.go` — add the HTTP handler for logout.
- `go-login-crud/plain/auth/session.go` — add the server-side token
  invalidation used by the logout handler.
- `go-login-crud/plain/tests/logout_test.go` — new tests, `package tests`.

## Changes
- [ ] Register a `POST /logout` route on the router in `main.go`.
- [ ] Add a logout handler in `auth/handlers.go` that reads the session token
      from the request, calls the invalidation logic, and returns a successful
      status (with an appropriate error status when no valid token is present).
- [ ] Add the token invalidation function in `auth/session.go` that removes the
      token from the server-side session store so it is rejected by subsequent
      authenticated requests.
- [ ] Add tests in `tests/logout_test.go` (`package tests`) proving that after
      logout the token no longer authenticates and that logout without a token
      is handled.

## Check
- [ ] Run `go test ./tests/` and confirm all tests pass.
