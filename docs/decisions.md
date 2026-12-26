# Checkout design decisions

These notes describe the design behind the public model. Record names and operation sequences are illustrative. The model generates a deterministic trace, so a reviewer can replay a failure without contacting any service.

## 1. Give Orders responsibility for recovery

**Decision.** Orders coordinates stock reservation, payment, inventory confirmation and its own commit. Inventory owns the last unit. The payment provider owns the charge result.

**Why.** A timeout can mean the provider never received the request, or that the charge succeeded and the reply was lost. Starting a second charge under a new key would make those two cases indistinguishable to the provider.

**Cost.** A pending order can hold stock while payment is uncertain. The timeout scenario simulates only a successful charge with a lost reply. It ends the uncertainty with a lookup by the original shop and reference. A lookup that remains inconclusive would require a retry policy and possibly manual reconciliation. The simulation does not implement those paths.

## 2. Keep an order and its outgoing event together

**Decision.** When Orders confirms the sale, its local transaction also writes an outbox event. A separate publisher sends committed events to the stream and records acknowledgments.

| Failure point | Observable state | Recovery illustrated |
| --- | --- | --- |
| After inventory commits | Reservation sold, order pending | Complete the order write using the known payment and reservation. |
| After Orders commits, before publish | Order confirmed, event pending | Restart the publisher. |
| Broker accepts, acknowledgment lost | Event in stream, outbox still pending | Republish using the original ID. |
| Consumer sees the repeated event | Two offsets, same event ID | Skip the duplicate receipt write. |

**Tradeoff.** Writing the outbox closes the gap between committing an order and scheduling publication. It does not make payment, inventory and Orders one distributed transaction. The consumer still needs duplicate handling. The Go example uses a single lock for the local commit and releases it before broker I/O.

See [outbox.go](../examples/outbox.go) and the [lost acknowledgment example](../examples/outbox_test.go).

## 3. Resolve a retry before testing availability

**Decision.** Look up a successful reservation by shop and operation key before trying to decrement stock. Compare the original quantity on a replay.

**Why.** A successful reservation can bring stock to zero. Checking availability first would incorrectly turn its retry into an out-of-stock response. A distinct request for the same last unit should still fail.

**Limit.** The [Go example](../examples/ledger.go) has one product per shop and one process. Real concurrent writers across processes require a shared consistency boundary. The browser scenario chooses an arrival order. The [Go tests](../examples/ledger_test.go) start concurrent callers.

## 4. Keep authorization separate from record identity

**Decision.** Check the authenticated shop against the requested owner before looking up the shop-scoped reference. Market/1042 and Books/1042 are separate records.

**Why.** Namespacing alone would still allow a caller to ask for another shop’s key if the request controlled the owner. The simulator’s Records view is a debugging view of both shops. It is never the response to that shopper.

[Back to README](../README.md)
