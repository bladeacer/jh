# PLAN

The project is a Go login system with user create, read, update, and delete
operations. This version adds a logout endpoint that invalidates the session
token. New code lives in an importable package so the `tests` package can
import it. The check command is `go test ./tests/`.

## v0.1.0

### feat(auth): Add a logout endpoint that invalidates the session token

Files:
- create `internal/auth/session.go`
- create `internal/auth/logout.go`
- edit `main.go`
- create `tests/logout_test.go`

Check: go test ./tests/

#### Change H1: Track and invalidate session tokens

- [ ] Add a session store that holds issued tokens and exposes InvalidateToken
      which removes a token so later requests using it are rejected.
- [ ] Perform the invalidation in the source session store, not only in tests.

#### Change H2: Expose the logout endpoint

- [ ] Add a Logout handler that reads the session token from the request and
      calls InvalidateToken.
- [ ] Register the logout route on the router with POST /logout.

#### Change H3: Cover logout with tests

- [ ] Add `tests/logout_test.go` with `package tests` that imports the
      implementation package and uses the module path from go.mod.
- [ ] Test that a token authenticates before logout and is rejected after it.
