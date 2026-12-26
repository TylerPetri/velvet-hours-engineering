# Velvet Hours · Commerce backend

I built the multi-tenant commerce platform behind [Velvet Hours Studio](https://velvethours.studio/). Twelve Go services handle storefronts, bookings and checkout, with PostgreSQL, Redis and Redpanda.

**What happens when a payment succeeds but the reply never arrives?** Orders still sees a pending checkout. The simulator looks up the charge by its original reference before confirming the sale.

**[Recover the checkout](https://engineering.velvethours.studio/#recover)** · [Explore all scenarios](https://engineering.velvethours.studio/) · [Go examples](#go-examples) · [Design decisions](docs/decisions.md) · [Benchmarks](#benchmark-results)

<picture>
  <source media="(max-width: 620px) and (prefers-reduced-motion: reduce)" srcset="docs/phone.png">
  <source media="(max-width: 620px)" srcset="docs/phone.webp">
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/timeout.png">
  <img src="docs/timeout.webp" width="100%" alt="Simulated checkout 1042. The payment response is lost at step 5. A lookup finds the original charge, and the checkout ends with one charge, one confirmed order and one receipt.">
</picture>

This repository contains an independent model, runnable Go examples and selected results from controlled backend tests. The production implementation and customer data stay private.

## Run the simulator

[Open the simulator](https://engineering.velvethours.studio/) or download the repository and open `index.html` locally. Both versions run entirely in the browser. No account or API keys required.

1. Select **Payment timeout** and press **Play trace**. At step 5, open **Records**. The payment is `paid` while the order is `pending`.
2. Press **Check payment**. Step 6 finds the existing charge. Step 7 commits the inventory sale.
3. Select step 8 in **Request trace**, then reopen **Records**. Orders confirms the order and inserts one outbox row in the same local transaction.

Use **Inject fault** during a normal checkout to branch into a failure. The trace pauses when a recovery decision is due.

| Scenario | What to inspect |
| --- | --- |
| Normal checkout | The inventory sale and the order confirmation commit separately. |
| Payment timeout | The charge count stays at one through recovery. |
| Last item | Switch which shopper arrives first. Only the winner reaches payment. |
| Publisher outage | Two stream offsets carry the same event ID. One receipt is issued. |
| Tenant isolation | Two shops use reference 1042. Each can read only its own order. |

The [model](src/model.js) computes each snapshot in memory. **Checks** shows six conditions evaluated at each step. The [tests](tests/model.test.cjs) also compare the counters with the underlying records. The playback clock is unrelated to service latency.

## Go examples

- [Inventory reservation](examples/ledger.go) · [Tests](examples/ledger_test.go) — 64 callers compete for one unit. Replaying one accepted key returns the original hold, even after sellout. Reusing that key with a different quantity fails.
- [Transactional outbox](examples/outbox.go) · [Tests](examples/outbox_test.go) — The broker accepts a message but the publisher loses its acknowledgment. Republishing the same shop-scoped ID creates a single receipt across both deliveries.

Both examples use the Go standard library and process-local locks. They illustrate concurrency and retry behavior. The examples lose their state on restart and cannot guarantee external email delivery.

From the repository root, use Node.js 24 and Go 1.22+ with a race-detector compatible toolchain.

```sh
node --test tests/model.test.cjs
cd examples
go test -race -count=10 ./...
go test -run ExampleOrders_Publish -v
```

## Benchmark results

Three controlled trials ran eight Go services with PostgreSQL and a stub payment provider. **399 confirmed orders matched 399 simulated payments and 399 confirmed reservations.** Nine checkout replays added zero orders, payments or reservations.

| Offered HTTP requests | Completed | Rate-limited | Transport errors |
| ---: | ---: | ---: | ---: |
| 69,514 | 34,595 | 34,919 | 0 |

The gateway rate-limited 50.23% of the workload. In a separate direct catalog test, raising concurrency from 8 to 32 clients reduced throughput from 343 to 305 requests per second while p95 latency rose from 62 to 200 ms.

[Read the test conditions and limitations](docs/measurements.md) or open [Benchmarks](https://engineering.velvethours.studio/#benchmarks) to compare runs. These tests used short synthetic workloads.

---

[Cloudflare deployment](docs/cloudflare.md) · [Tyler Petri](https://github.com/TylerPetri) · [WebGL gallery](https://github.com/TylerPetri/velvet-hours-webgl) · [Source-available license](LICENSE) · [Font notices](THIRD_PARTY.md)
