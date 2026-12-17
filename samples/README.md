# Sample documents

Five short documents in English and Bahasa Indonesia, written for this exercise. No real
personal data: no names, addresses, account numbers or contact details.

Ingest this folder with:

```bash
curl -X POST http://localhost:8080/ingest -H "content-type: application/json" -d "{\"path\":\"./samples\"}"
```

| File | Language | About | Term only here |
| --- | --- | --- | --- |
| `01-sop-pengiriman.md` | Indonesian | Shipping procedure, checks before a parcel leaves | `kontainer` |
| `02-laporan-bulanan.txt` | Indonesian | Monthly sales report | `retur` |
| `03-invoice-policy.md` | English | Payment terms and late payment steps | `dunning` |
| `04-onboarding-notes.md` | English | First week for a new joiner | `runbooks` |
| `05-rapat-ringkasan.txt` | Mixed | Weekly meeting summary | `eskalasi` |

Each file is 220 to 290 characters, short enough to read a search result and check the
ranking by eye. Searching a term from the last column should return exactly one document,
which makes a live demo easy to follow. `invoice` and `pengiriman` appear in more than one
document, so they show how ranking orders several candidates.
