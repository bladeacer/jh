# PLAN

python-http-server is an HTTP server with user create, read, update, and
delete operations. It uses the supplied uv toolchain and proves changes with
`uv run python3 -m pytest tests/`.

## v0.1.0

### feat: Validate user create input and return 400 when invalid

Files:
- create `validation.py`
- edit `server.py`
- edit `pyproject.toml`
- create `tests/test_create.py`

Check: uv run python3 -m pytest tests/

- [ ] Define the validation rules for the required user create fields.
- [ ] Add a validation helper that reports which create fields are invalid.
- [ ] Call the validator in the user create handler before changing state.
- [ ] Return a 400 response with an error body when create input is invalid.
- [ ] Declare the validation dependency in `pyproject.toml`.
- [ ] Add tests for valid input and for each invalid-input case.
