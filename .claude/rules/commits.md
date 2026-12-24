# Commits

Commit history is the record an AI reads later to trace what was done and why.

- Commit unasked only on long autonomous tasks; otherwise wait for the user.
- Push once the user approves.
- Make one commit per feature, not per request.
- Keep secrets (`*.key`, `*.pem`, `credentials*`) out of commits.
- Let hooks run on every commit; when one fails, fix the cause and commit again.
- Record follow-up fixes as new commits; amend only when the user asks.

## Message format

Plain prose whose summary line starts with the verb:

```
<summary: imperative mood, ≤70 chars, ends without a period>

<motivation: one sentence, only when not evident from the diff>

- <change bullets: only for 2+ distinct changes>
```

Example summary: `Add retry with backoff to the API client`
