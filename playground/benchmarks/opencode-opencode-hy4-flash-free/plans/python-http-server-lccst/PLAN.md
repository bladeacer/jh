# Plan: Validate user-create input and return 400 on invalid input

## Goal
Add input validation to the user-create endpoint of the HTTP server. When a
create request body is invalid, return HTTP 400 instead of creating a user or
raising an error. Leave the read, update, and delete operations unchanged.

## Scope and boundaries
- Only the user-create request path changes.
- Validation is boundary validation performed in the create handler. No rate
  limiting, caching, authentication, or new runtime dependencies.
- Treat a body as invalid when it is not valid JSON, not a JSON object, missing
  a required field (`name`, `email`), or a field is empty or the wrong type.
- The response for valid input and all non-create endpoints stay unchanged.

## Files
- `python-http-server/lccst/pyproject.toml` - manifest; declare the test
  dependency and keep the declared test command. (create or update)
- `python-http-server/lccst/server.py` - HTTP server module holding the user
  create/read/update/delete handlers; add validation and the 400 path to the
  create handler. (edit)
- `python-http-server/lccst/tests/test_validation.py` - unit tests for valid
  and invalid create input. (create)

## Changes
- [ ] Add a validation helper in `server.py` that checks create input and
      returns a short reason when the body is non-JSON, not an object, missing
      `name` or `email`, or has an empty or non-string value. Give the helper a
      docstring describing its input and return value.
- [ ] Call the helper in the create-user handler before any user is created.
      On failure, return HTTP 400 with a small JSON error body naming the
      reason and create no user.
- [ ] Keep the existing success path intact: valid input still creates the
      user and returns the same response as before.
- [ ] Add or update docstrings on the public create handler and helper.
- [ ] Add tests in `tests/test_validation.py` covering: valid input succeeds;
      missing `name`; missing `email`; empty value; non-string value; and
      malformed or non-object body. Each invalid case asserts HTTP 400 and
      that no user was created.

## Check
- `uv run python3 -m pytest tests/`
  This selects the supplied Python 3.13.11 environment; the system `python3`
  resolves to 3.14.10 here, so the plain interpreter is not used.
