# PLAN

## v1.1.0

### Add a logout endpoint that invalidates the session token

Scope: a login system with user create, read, update, and delete operations.
Add logout so a client can end its session and the token can no longer authenticate.
Keep the change isolated to session state and the HTTP route. Leave the CRUD
handlers, the manifest, and the data model unchanged.

Conventions
- Target path: go-login-crud/lccst/PLAN.md inside the current workspace.
- Manifest: go.mod; no new dependency is expected.
- Toolchain: Python 3.13.11 with uv 0.4+, Go 1.27 with nodwarf5,
  Node.js 20+ with pnpm 9+ (guide.md). Go is the relevant tool here.
- Conventions: guide.md plus the lccst /init and /tooling intent. No Makefile,
  mise, just, Taskfile, or manifest file exists in the clean room, so the
  tooling ladder falls to go.mod. The check command is fixed by guide.md.

Files
- go.mod (reference): manifest; confirm no new module is required. No edit planned.
- auth/session.go (edit): add exported InvalidateToken(token string) error that
  deletes the token from the active session store and returns a typed
  ErrInvalidToken when the token is absent.
- auth/handlers.go (edit): add exported LogoutHandler(w http.ResponseWriter,
  r *http.Request) that reads the session token, calls InvalidateToken, and
  replies 200 on success, 401 when the token is missing or unknown.
- routes.go (edit): register POST /logout to LogoutHandler in the existing router.
- tests/logout_test.go (create, package tests): table-driven tests that call the
  exported handlers and session API.

Items
- [ ] Add a typed ErrInvalidToken error and InvalidateToken to the session module.
- [ ] Make InvalidateToken remove the token so later authentication fails.
- [ ] Add the exported LogoutHandler with token extraction and status responses.
- [ ] Register the POST /logout route in the router.
- [ ] Add Go doc comments to the new exported identifiers.
- [ ] Add tests: logout succeeds, token is rejected after logout, missing token
      returns 401, unknown token returns 401.
- [ ] Run go test ./tests/ and confirm a clean pass.

Check command
- go test ./tests/
