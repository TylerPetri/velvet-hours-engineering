# Controlled backend measurements

These are aggregate results from private engineering runs. The public code cannot reproduce the original service environment. The simulator and the Go examples have separate tests and do not generate these numbers.

## Commerce workload

Each of three independently initialized trials used eight Go services, PostgreSQL and a stub payment provider. Each trial ran thirteen eight-second load tests after warm-up. Totals exclude warm-up.

| Outcome | Across all three trials |
| --- | ---: |
| HTTP operations offered | 69,514 |
| Completed | 34,595 |
| Gateway rate limits (HTTP 429) | 34,919 |
| Transport errors | 0 |
| Confirmed orders | 399 |
| Successful simulated payments | 399 |
| Confirmed reservations | 399 |

Each trial replayed three checkouts. All nine replays returned the original order ID and added no orders, charges or reservations. A zero transport error count does not imply that all offered requests completed. The gateway rate-limited 50.23%.

## Direct catalog reads

This workload bypassed the gateway. Traffic consisted of 40% browsing, 40% tenant search and 20% product lookups. Each cell reports the median of three per-trial statistics. Latency percentiles include completed requests only.

| Concurrent clients | Requests/s | p50 ms | p95 ms | p99 ms |
| ---: | ---: | ---: | ---: | ---: |
| 1 | 130.85 | 6.84 | 16.72 | 19.27 |
| 8 | 343.03 | 18.88 | 61.77 | 76.24 |
| 32 | 305.24 | 98.31 | 200.31 | 315.31 |

The highest measured throughput occurred at eight clients. Moving to 32 increased the tail latency while reducing throughput. Three load levels are insufficient to identify an exact saturation point or a cause.

## Inventory tests

Eight concurrent attempts used the same reservation key in each of six fresh fixtures. All 48 calls were acknowledged. Each fixture recorded one hold, for six holds total.

Two separate migration rehearsals used restored synthetic data with 50,000 reservations and 5,000 stock rows. They took 1.215 and 1.510 seconds. The runs do not establish downtime for a live migration.

None of these tests measure sustained production capacity, live user traffic or real payment settlement.

[Back to README](../README.md)
