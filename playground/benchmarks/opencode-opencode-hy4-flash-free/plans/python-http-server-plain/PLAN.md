# Plan: Validate user-create input and return HTTP 400 on invalid input

Subproject: `python-http-server`
Variant: `plain`

## Goal

The server supports user create, read, update, and delete. Today the create
operation does not reject malformed input. Add input validation to the create
path so that invalid user-create input is answered with an HTTP 400 response
(and a short error body) instead of being accepted or crashing the handler.
Valid create requests must keep working, and read/update/delete are unchanged.

## Files

- `python-http-server/plain/src/app.py` (edit) — add input validation to the
  user-create request handler and emit a 400 response for invalid input.
- `python-http-server/plain/tests/test_app.py` (create or edit) — add tests for
  invalid create input returning 400 and for valid input still succeeding.
- `python-http-server/plain/pyproject.toml` (reference, unchanged) — manifest
  that defines the project and its test setup.

## Items

1. Define the validation rules for user-create input: required fields present,
   correct value types, and non-empty values for fields that must not be blank.
2. Apply those rules at the start of the user-create handler, before any state
   change, and return an HTTP 400 response with a descriptive error message
   when validation fails.
3. Leave the valid-input create path and the read, update, and delete operations
   behaving exactly as before.
4. Add a test that sends each class of invalid input and asserts a 400 status
   and error body.
5. Add a test that sends valid input and asserts the existing successful create
   behavior is preserved.

## Check

Run from the variant directory:

```
cd python-http-server/plain && uv run python3 -m pytest tests/
```

The change is complete when all tests pass, including the new invalid-input
400 cases and the valid-input success case.
