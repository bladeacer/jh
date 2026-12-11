# PLAN

This is a Go login CRUD service. The manifest is go.mod, domain code lives in an
importable package so tests under tests/ can use package tests, and the check
command is go test ./tests/.

## v0.2.0

### feat(auth): Add logout endpoint that invalidates the session token

Files:
- create `internal/store/session.go`
- edit `internal/store/middleware.go`
- edit `main.go`
- create `tests/logout_test.go`

Check: go test ./tests/

- [ ] Add a session token registry in `internal/store/session.go` with methods to
      issue, check, and invalidate a token, held in a mutex-guarded map.
- [ ] Implement a Logout HTTP handler that reads the bearer token from the
      request and calls the registry invalidate method to remove that token.
- [ ] Return 200 with an empty body when the token was active and was removed.
- [ ] Return 401 when the request has no token or a token that is not active.
- [ ] Make token validation in `internal/store/middleware.go` consult the registry
      so a token invalidated by logout is rejected on later protected requests.
- [ ] Register `POST /logout` on the router in `main.go`.
- [ ] Add `tests/logout_test.go` with `package tests` covering successful
      invalidation, rejection of the invalidated token on a protected route, and
      a logout request with no token.
- [ ] Verify with `go test ./tests/ -count=1` so the result is not a cached one.
