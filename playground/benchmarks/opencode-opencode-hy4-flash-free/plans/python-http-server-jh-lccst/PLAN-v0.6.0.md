# PLAN

This subproject is a small HTTP server with user create, read, update, and delete
operations. This version adds input validation to the user-create endpoint and
returns HTTP 400 when the create input is invalid. Valid input still creates the
user. Tests live under `tests/` and run with `uv run python3 -m pytest tests/`.

## v0.1.0

### feat: Validate user-create input and return 400 when invalid

Files:
- create `pyproject.toml`
- create `server.py`
- create `tests/test_create_user.py`

Check: uv run python3 -m pytest tests/

#### Fix H1: Define create-input validation

- [ ] Add a validation helper in `server.py` that checks the parsed create body.
- [ ] Require `name` and `email` to be present and non-empty strings.
- [ ] Match `email` against `^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$`.
- [ ] Return no error when every field is valid.

#### Change H2: Apply validation in the create handler

- [ ] Parse the request body as JSON in the create handler.
- [ ] Call the validation helper before creating a user.
- [ ] Return HTTP 400 with a JSON error message when validation fails.
- [ ] Return HTTP 201 and store the user when validation passes.

#### Change H3: Cover the behaviour with HTTP tests

- [ ] Add a `server_url` fixture that binds the server to port `0` and returns its URL.
- [ ] Run server and tests in one process and clear `users` before each test.
- [ ] Add a docstring to the validation helper describing its inputs and errors.
- [ ] Test that valid create input returns HTTP 201 and stores the user.
- [ ] Test that missing, empty, wrong-type, and malformed-email input return HTTP 400.
