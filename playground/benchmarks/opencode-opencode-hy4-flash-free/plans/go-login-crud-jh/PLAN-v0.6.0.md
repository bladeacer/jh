# PLAN

This Go login system supports user create, read, update, and delete with token
based sessions. This version adds a logout endpoint that invalidates the active
session token. The manifest is go.mod and tests live under tests/ with
package tests.

## v0.1.0

### feat(auth): Add logout endpoint that invalidates session token

Files:
- edit `main.go`
- edit `handlers.go`
- edit `session.go`
- create `tests/logout_test.go`

Check: go test ./tests/

- [ ] Register a POST /logout route on the server in main.go.
- [ ] Add a logout handler in handlers.go that reads the session token from the
      request.
- [ ] Add an invalidation function in session.go that removes the token from the
      session store so it can no longer authenticate.
- [ ] Have the logout handler invalidate the token and return a success response.
- [ ] Add tests in tests/logout_test.go using package tests that cover a
      successful logout and the rejection of a request using the invalidated
      token.
