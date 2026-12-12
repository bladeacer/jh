# Plan: Input validation and 400 response on user create

## Change request

Add input validation to the `python-http-server` user-create operation and
return an HTTP 400 response when the create input is invalid. The server
otherwise keeps its create, read, update, and delete operations unchanged.

## Files

- `python-http-server/plain/server.py` — edit the user-create request handler
  to validate input and emit a 400 response on failure.
- `python-http-server/plain/tests/test_create_validation.py` — add tests that
  exercise invalid create input and assert the 400 response.

## Items that complete the change

1. Define validation rules for the user-create payload (required fields,
   expected types, and basic constraints such as non-empty values).
2. Invoke validation at the start of the user-create handler before any state
   change occurs.
3. On invalid input, return HTTP status 400 with a clear error message instead
   of creating the user.
4. On valid input, preserve the existing create behavior and response.
5. Add test cases for representative invalid inputs (missing field, wrong type,
   empty value) asserting a 400 status and no created user.
6. Add a test case for valid input asserting the existing successful create
   behavior is unchanged.

## Check command

```text
uv run python3 -m pytest tests/
```
