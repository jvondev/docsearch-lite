# Evidence

Real output, pasted, not described. The brief asks for the test run and example requests and
responses for each endpoint.

## Test run

```text
TODO: paste the full output of `npm test` here after it goes green
```

## POST /ingest

```bash
curl -s -X POST http://localhost:8080/ingest \
  -H 'content-type: application/json' \
  -d '{"path":"./samples"}'
```

```json
TODO: response
```

## GET /search

```bash
curl -s 'http://localhost:8080/search?q=invoice&k=3'
```

```json
TODO: response
```

## GET /documents/{id}

```bash
curl -s http://localhost:8080/documents/<id>
```

```json
TODO: response
```

## GET /health

```bash
curl -s http://localhost:8080/health
```

```json
TODO: response
```

## Error cases

TODO: empty query, unknown document id, unreadable file, folder that does not exist.
