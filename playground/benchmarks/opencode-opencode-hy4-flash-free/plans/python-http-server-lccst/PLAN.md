# PLAN: python-http-server - validate user create input

## Scope

Add boundary validation to the user create operation. Invalid create input must
produce an HTTP 400 response and must not create a user. Read, update, and delete
behaviour is unchanged. No rate throttling, caching, or extra defensive control
is added because no such risk is stated.

## Files

- `python-http-server/lccst/pyproject.toml` (create): manifest declaring project
  metadata and the pytest test dependency for the supplied `uv` environment.
- `python-http-server/lccst/server.py` (create): HTTP server exposing user
  create, read, update, and delete routes; holds the create validation logic.
- `python-http-server/lccst/tests/test_create_validation.py` (create): tests for
  the validation and 400 response behaviour.

## Changes

1. Define the valid create payload: a JSON object with the required `name` and
   `email` fields present as non-empty strings, with `email` containing a single
   `@`. Any other shape is invalid.
2. In the create handler in `server.py`, parse and validate the request body
   before any user is stored.
3. On invalid input, respond with HTTP 400 and a structured error body that
   names the failing field; do not insert a user.
4. On valid input, keep the existing successful create response unchanged.
5. Add docstrings to the public exports in `server.py` describing their inputs
   and behaviour.
6. Add tests covering: missing field, empty field, malformed email, and
   non-object body each returning 400 with no user created, plus one valid
   create that still succeeds.

## Check

Run the declared test command from the variant directory:

    uv run python3 -m pytest tests/
