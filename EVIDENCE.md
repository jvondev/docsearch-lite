# Evidence

Everything below is copied from a real session, not written by hand. Machine: Windows 11,
Node v22.23.1, npm 10.9.8, PowerShell 7 with `curl.exe`. Date: 19 December 2026. The two
error messages that echo the server's ingest root show `<repo>` in place of the local
checkout path.

## Tests

```console
$ npm test
```

```text
# Subtest: DocSearch Lite API end to end
    # Subtest: health starts empty
    ok 1 - health starts empty
    # Subtest: ingest indexes the folder
    ok 2 - ingest indexes the folder
    # Subtest: search finds the right document
    ok 3 - search finds the right document
    # Subtest: search works for English and Indonesian queries
    ok 4 - search works for English and Indonesian queries
    # Subtest: search rejects an empty query
    ok 5 - search rejects an empty query
    # Subtest: document lookup returns text, unknown id returns 404
    ok 6 - document lookup returns text, unknown id returns 404
    # Subtest: ingest rejects a folder that does not exist
    ok 7 - ingest rejects a folder that does not exist
    # Subtest: ingest rejects malformed JSON with 400
    ok 8 - ingest rejects malformed JSON with 400
    # Subtest: document lookup rejects malformed percent-encoding with 400
    ok 9 - document lookup rejects malformed percent-encoding with 400
    # Subtest: ingest refuses a path outside the ingest root
    ok 10 - ingest refuses a path outside the ingest root
ok 1 - DocSearch Lite API end to end
# Subtest: tokenize lowercases and strips punctuation
ok 2 - tokenize lowercases and strips punctuation
# Subtest: a chunk holding the query term outranks one that does not
ok 3 - a chunk holding the query term outranks one that does not
# Subtest: rare terms score higher than terms present in every chunk
ok 4 - rare terms score higher than terms present in every chunk
# Subtest: matching more query terms raises the score
ok 5 - matching more query terms raises the score
# Subtest: never returns more than k results
ok 6 - never returns more than k results
# Subtest: hits carry the chunk offsets and a usable snippet
ok 7 - hits carry the chunk offsets and a usable snippet
# Subtest: tokenize handles Indonesian reduplication and mixed case punctuation
ok 8 - tokenize handles Indonesian reduplication and mixed case punctuation
# Subtest: ranks Indonesian, English and mixed-language queries against the right chunks
ok 9 - ranks Indonesian, English and mixed-language queries against the right chunks
# Subtest: a truncated snippet starts and ends on a whole word
ok 10 - a truncated snippet starts and ends on a whole word
# Subtest: covers the document from the first character to the last
ok 11 - covers the document from the first character to the last
# Subtest: no chunk exceeds the size limit and offsets slice back to the text
ok 12 - no chunk exceeds the size limit and offsets slice back to the text
# Subtest: a short document becomes exactly one chunk
ok 13 - a short document becomes exactly one chunk
# Subtest: keeps newlines and mixed languages intact
ok 14 - keeps newlines and mixed languages intact
# Subtest: empty text produces no chunks
ok 15 - empty text produces no chunks
# Subtest: no character is lost, even when the text has no place to break
ok 16 - no character is lost, even when the text has no place to break
# Subtest: a whitespace run at a chunk edge does not drop the overlap
ok 17 - a whitespace run at a chunk edge does not drop the overlap
# Subtest: an overlap of zero still leaves neighbours overlapping
ok 18 - an overlap of zero still leaves neighbours overlapping
# Subtest: documentId turns a file name into a stable id
ok 19 - documentId turns a file name into a stable id
# Subtest: re-ingesting a folder replaces the previous documents
ok 20 - re-ingesting a folder replaces the previous documents
# Subtest: ingest refuses a path that is not a folder
ok 21 - ingest refuses a path that is not a folder
# Subtest: a document over the size limit is refused by name
ok 22 - a document over the size limit is refused by name
# Subtest: an unreadable file is refused by name and leaves the index alone
ok 23 - an unreadable file is refused by name and leaves the index alone
# tests 33
# suites 0
# pass 33
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 805.3724
```

## Server session

Started with `npm start` in the repository root, so `INGEST_ROOT` defaults to the project
folder.

### Health before ingest

```console
$ curl -s http://localhost:8080/health
{"status":"ok","documents":0,"chunks":0}
```

### Ingest the sample folder

```console
$ curl -s -X POST http://localhost:8080/ingest -H "content-type: application/json" -d '{"path":"./samples"}'
{"documents":5,"chunks":5}
```

Five short files, each smaller than the 600 character chunk size, so one chunk each.

### Search, one term that appears in a single document

```console
$ curl -s "http://localhost:8080/search?q=kontainer&k=3"
{"query":"kontainer","k":3,"results":[{"docId":"01-sop-pengiriman","fileName":"01-sop-pengiriman.md","snippet":"...Pengiriman Barang Setiap pesanan diperiksa dua kali sebelum masuk kontainer. Tim gudang mencetak surat jalan, menempelkan label alamat, lalu menyerahkan paket ke kurir sebelum pukul 15.00. Jika kemasan rusak, foto barangnya dan laporkan ke supervisor...","score":1.37399,"start":0,"end":279}]}
```

The snippet opens and closes on whole words: both edges of the window move to a word boundary,
so the front does not start on a fragment like `iman Barang` cut out of `Pengiriman Barang`. The
`start` and `end` offsets are untouched by that, they still point at the chunk itself.

### Search, English term

```console
$ curl -s "http://localhost:8080/search?q=invoice&k=3"
{"query":"invoice","k":3,"results":[{"docId":"03-invoice-policy","fileName":"03-invoice-policy.md","snippet":"# Invoice Policy Invoices are issued on the first business day of the month and are due within 30 days. A late payment receives one reminder after seven days, then a final dunning notice on day 45. Disputed lines must be raised in writing before...","score":1.288235,"start":0,"end":261}]}
```

### Search, a term that appears in two documents

```console
$ curl -s "http://localhost:8080/search?q=pengiriman&k=3"
{"query":"pengiriman","k":3,"results":[{"docId":"02-laporan-bulanan","fileName":"02-laporan-bulanan.txt","snippet":"Laporan Bulanan Penjualan Penjualan naik dua puluh persen dibanding bulan lalu. Retur turun karena kemasan baru lebih kuat. Margin masih tipis di wilayah timur, jadi tim akan meninjau ulang biaya pengiriman minggu depan.","score":0.952214,"start":0,"end":222},{"docId":"01-sop-pengiriman","fileName":"01-sop-pengiriman.md","snippet":"# SOP Pengiriman Barang Setiap pesanan diperiksa dua kali sebelum masuk kontainer. Tim gudang mencetak surat jalan, menempelkan label alamat, lalu menyerahkan paket ke kurir sebelum pukul 15.00. Jika kemasan rusak, foto barangnya dan laporkan...","score":0.867698,"start":0,"end":279}]}
```

The shorter chunk wins, which is BM25 length normalisation doing its job: both files mention
pengiriman once, and the report leans on that word more than the procedure does.

### Search, two Indonesian terms

```console
$ curl -s "http://localhost:8080/search?q=penjualan+naik&k=2"
{"query":"penjualan naik","k":2,"results":[{"docId":"02-laporan-bulanan","fileName":"02-laporan-bulanan.txt","snippet":"Laporan Bulanan Penjualan Penjualan naik dua puluh persen dibanding bulan lalu. Retur turun karena kemasan baru lebih kuat. Margin masih tipis di wilayah timur, jadi tim akan meninjau ulang biaya pengiriman minggu depan.","score":3.609217,"start":0,"end":222}]}
```

### Document lookup

```console
$ curl -s http://localhost:8080/documents/03-invoice-policy
{"id":"03-invoice-policy","fileName":"03-invoice-policy.md","size":261,"text":"# Invoice Policy\n\nInvoices are issued on the first business day of the month and are due within 30 days. A late payment receives one reminder after seven days, then a final dunning notice on day 45. Disputed lines must be raised in writing before the due date.\n"}
```

### Bilingual and mixed-language queries

```console
$ curl -s "http://localhost:8080/search?q=eskalasi&k=3"
{"query":"eskalasi","k":3,"results":[{"docId":"05-rapat-ringkasan","fileName":"05-rapat-ringkasan.txt","snippet":"Ringkasan Rapat Mingguan Tim sepakat menunda fitur ekspor sampai backlog berkurang. Deadline migrasi database tetap Jumat. Eskalasi akan dikirim jika vendor belum membalas. Next step: review the draft spec together on Monday.","score":1.526405,"start":0,"end":227}]}

$ curl -s "http://localhost:8080/search?q=Monday&k=3"
{"query":"Monday","k":3,"results":[{"docId":"05-rapat-ringkasan","fileName":"05-rapat-ringkasan.txt","snippet":"Ringkasan Rapat Mingguan Tim sepakat menunda fitur ekspor sampai backlog berkurang. Deadline migrasi database tetap Jumat. Eskalasi akan dikirim jika vendor belum membalas. Next step: review the draft spec together on Monday.","score":1.526405,"start":0,"end":227}]}

$ curl -s "http://localhost:8080/search?q=review+draft&k=3"
{"query":"review draft","k":3,"results":[{"docId":"05-rapat-ringkasan","fileName":"05-rapat-ringkasan.txt","snippet":"Ringkasan Rapat Mingguan Tim sepakat menunda fitur ekspor sampai backlog berkurang. Deadline migrasi database tetap Jumat. Eskalasi akan dikirim jika vendor belum membalas. Next step: review the draft spec together on Monday.","score":2.490355,"start":0,"end":227},{"docId":"04-onboarding-notes","fileName":"04-onboarding-notes.md","snippet":"...The first task is always a small documentation fix, so the review loop stays quick.","score":0.805167,"start":0,"end":282}]}

$ curl -s "http://localhost:8080/search?q=invoice+pengiriman&k=3"
{"query":"invoice pengiriman","k":3,"results":[{"docId":"03-invoice-policy","fileName":"03-invoice-policy.md","snippet":"# Invoice Policy Invoices are issued on the first business day of the month and are due within 30 days. A late payment receives one reminder after seven days, then a final dunning notice on day 45. Disputed lines must be raised in writing before...","score":1.288235,"start":0,"end":261},{"docId":"02-laporan-bulanan","fileName":"02-laporan-bulanan.txt","snippet":"Laporan Bulanan Penjualan Penjualan naik dua puluh persen dibanding bulan lalu. Retur turun karena kemasan baru lebih kuat. Margin masih tipis di wilayah timur, jadi tim akan meninjau ulang biaya pengiriman minggu depan.","score":0.952214,"start":0,"end":222},{"docId":"01-sop-pengiriman","fileName":"01-sop-pengiriman.md","snippet":"# SOP Pengiriman Barang Setiap pesanan diperiksa dua kali sebelum masuk kontainer. Tim gudang mencetak surat jalan, menempelkan label alamat, lalu menyerahkan paket ke kurir sebelum pukul 15.00. Jika kemasan rusak, foto barangnya dan laporkan...","score":0.867698,"start":0,"end":279}]}
```

The mixed sample `05-rapat-ringkasan.txt` is found by an Indonesian query (`eskalasi`) and by
English queries (`Monday`, `review draft`), and `invoice pengiriman` ranks one English document
and two Indonesian documents in the same result list. Matching is lexical: a different word
with the same meaning is not found, and there is no stemming (`kirim` does not match
`pengiriman`).

## Error cases

```console
$ curl -s -w "`nHTTP %{http_code}`n" "http://localhost:8080/search?q="
{"error":"q must not be empty"}
HTTP 400

$ curl -s -w "`nHTTP %{http_code}`n" "http://localhost:8080/documents/%E0%A4%A"
{"error":"invalid document id encoding"}
HTTP 400

$ curl -s -w "`nHTTP %{http_code}`n" -X POST -H "content-type: application/json" -d '{bad' http://localhost:8080/ingest
{"error":"invalid JSON body"}
HTTP 400

$ curl -s -w "`nHTTP %{http_code}`n" http://localhost:8080/documents/does-not-exist
{"error":"document not found","id":"does-not-exist"}
HTTP 404

$ curl -s -w "`nHTTP %{http_code}`n" -X POST -H "content-type: application/json" -d '{"path":"../"}' http://localhost:8080/ingest
{"error":"path must be inside the ingest root: <repo>"}
HTTP 400

$ curl -s -w "`nHTTP %{http_code}`n" -X POST -H "content-type: application/json" -d '{"path":"./samples/nope"}' http://localhost:8080/ingest
{"error":"not a directory: <repo>\\samples\\nope"}
HTTP 400

$ curl -s -w "`nHTTP %{http_code}`n" -X POST -H "content-type: application/json" -d @big.json http://localhost:8080/ingest
{"error":"request body too large"}
HTTP 400

$ curl -s -w "`nHTTP %{http_code}`n" -X POST -H "content-type: application/json" -d '{"path":"./test/tmp-big"}' http://localhost:8080/ingest
{"error":"document too large: huge.txt is 1100000 bytes, the limit is 1048576"}
HTTP 400

$ curl -s http://localhost:8080/health
{"status":"ok","documents":5,"chunks":5}
```

`big.json` was a 1.1MB body, just over the 1MB cap in `src/server.ts`. The last two calls show
that a refused folder leaves the previous index alone: five documents before, five after.

## Parameter clamp

```console
$ curl -s "http://localhost:8080/search?q=penjualan&k=999"
{"query":"penjualan","k":20,"results":[{"docId":"02-laporan-bulanan","fileName":"02-laporan-bulanan.txt","snippet":"Laporan Bulanan Penjualan Penjualan naik dua puluh persen dibanding bulan lalu. Retur turun karena kemasan baru lebih kuat. Margin masih tipis di wilayah timur, jadi tim akan meninjau ulang biaya pengiriman minggu depan.","score":2.101396,"start":0,"end":222}]}
```

One result returned because only one chunk matches, and `k` came back as 20, the documented
maximum, instead of 999.
