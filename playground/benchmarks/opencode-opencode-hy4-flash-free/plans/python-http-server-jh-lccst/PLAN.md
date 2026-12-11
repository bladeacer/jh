# PLAN

python-http-server is a small HTTP server with user create, read, update, and
delete operations. It uses pyproject.toml with uv and checks each version with
`uv run python3 -m pytest tests/`.

## v0.1.0

### feat(validation): Reject invalid user create input with 400

Files:
- edit `server.py`
- create `tests/test_validation.py`

Check: uv run python3 -m pytest tests/

- [ ] Validate that create input contains every required field with a
      non-empty value.
- [ ] Validate field types and formats, such as a standard email expression,
      on create input.
- [ ] Raise a typed validation error in the create handler when input is
      invalid.
- [ ] Return HTTP 400 with a short error body that names the invalid field
      when validation fails.
- [ ] Keep valid create requests and all read, update, and delete responses
      unchanged.
- [ ] Add tests for missing, empty, and malformed fields and for a valid
      create.
