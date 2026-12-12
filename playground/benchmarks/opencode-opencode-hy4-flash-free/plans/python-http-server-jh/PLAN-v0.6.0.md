# PLAN

This is a small Python HTTP server with user create, read, update, and delete
operations. The manifest is `pyproject.toml`, and the check command is
`uv run python3 -m pytest tests/`. This plan adds validation for user create
input and an HTTP 400 response when that input is invalid.

## v0.1.0

### feat(users): Validate create input and return 400

Files:
- edit `python-http-server/jh/server.py`
- create `python-http-server/jh/validation.py`
- create `python-http-server/jh/tests/test_create_validation.py`

Check: uv run python3 -m pytest tests/

- [ ] Define validation rules for user create input in the validation helper.
- [ ] Call validation from the user create handler and return HTTP 400 with an
      error message when the input is invalid.
- [ ] Add tests that send invalid create input and assert an HTTP 400 response.
