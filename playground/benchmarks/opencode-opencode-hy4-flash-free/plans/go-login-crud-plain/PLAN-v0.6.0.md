# Plan: Add a logout endpoint that invalidates the session token

## Change request

For the `go-login-crud` subproject (a login system with user create, read,
update, and delete operations), add a logout endpoint that invalidates the
current session token so the token can no longer authenticate requests.

## Files

- Create `session.go` — add session-token revocation state and helpers
  (`Revoke(token string)` and `IsValid(token string)`) backed by an in-memory
  set of revoked tokens.
- Create `logout.go` — add the `Logout` HTTP handler that reads the session
  token from the request, revokes it via the session store, and returns a
  success response.
- Edit `main.go` — register the `POST /logout` route on the router.
- Edit `auth.go` — make the authentication middleware reject tokens that have
  been revoked, using `IsValid`.
- Create `tests/logout_test.go` — add tests with `package tests` covering the
  new behavior.
- Manifest: `go.mod` (existing; no manifest change required).

## Items that complete the change

1. Add a revoked-token store with `Revoke` and `IsValid` in `session.go`.
2. Add the `Logout` handler in `logout.go` that extracts the token and revokes
   it, returning 200 on success and 401 when the token is missing or invalid.
3. Register `POST /logout` in `main.go`.
4. Update the auth middleware in `auth.go` so CRUD endpoints reject revoked
   tokens.
5. Add tests in `tests/logout_test.go` (`package tests`) proving that logout
   succeeds, that a token is rejected after logout, and that logout without a
   valid token is rejected.

## Check command

```sh
go test ./tests/
```
