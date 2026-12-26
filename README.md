<p align="center">
<a href="https://velvethours.studio/">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="./profile/tyler-petri.jpg">
    <img src="./profile/tyler-petri.webp" width="100%" alt="Tyler Petri · Backend and platform engineer in Montréal. Explore the Velvet Hours gallery.">
  </picture>
</a>
</p>

<p align="center">
  <a href="https://www.linkedin.com/in/tylerpetri93/">LinkedIn</a> &nbsp; · &nbsp;
  <a href="mailto:tyler.petri.contact@gmail.com">Email</a> &nbsp; · &nbsp;
  <a href="https://github.com/TylerPetri/velvet-hours-engineering">Engineering</a> &nbsp; · &nbsp;
  <a href="https://velvethours.studio/">3D gallery</a>
</p>

I’m **Tyler Petri**. I build distributed systems in Go. I’m especially interested in what happens when a connection drops halfway through a checkout or a file transfer.

Open to **backend and platform engineering** roles in Montréal or remotely in Canada.

## Can you finish checkout without charging twice?

A customer paid for the last item. The payment provider’s reply never reached the order service, so order `1042` is still pending.

**[Try the simulator](https://engineering.velvethours.studio/#recover)** · [Go examples](https://github.com/TylerPetri/velvet-hours-engineering#go-examples) · [Benchmarks](https://engineering.velvethours.studio/#benchmarks)

<p>
<a href="https://engineering.velvethours.studio/#recover">
  <picture>
    <source media="(max-width: 620px)" srcset="https://raw.githubusercontent.com/TylerPetri/velvet-hours-engineering/main/docs/phone.png">
    <img src="https://raw.githubusercontent.com/TylerPetri/velvet-hours-engineering/main/docs/timeout.png" width="100%" alt="Open the checkout simulator at step 5. One item is on hold, the customer has been charged once and the order is still pending.">
  </picture>
</a>
</p>

I built this simulation of the Velvet Hours checkout. Open **Records** to see where the services disagree. You can also [race two shoppers for the last item](https://engineering.velvethours.studio/#race) or [restart a stalled publisher](https://engineering.velvethours.studio/#outage).

<details>
<summary><strong>How I designed recovery and tested retries</strong></summary>

A timeout alone can’t tell Orders whether the charge went through. I use the original shop and order reference to look up the payment before retrying. The tradeoff is that the last item stays on hold while the payment is uncertain.

Once the inventory service confirms the sale, Orders saves the confirmation and an outbox event in one database transaction. If the publisher sends the event twice, the consumer recognizes the event ID and skips the second receipt.

In separate controlled tests with a simulated payment provider, **399 confirmed orders** matched 399 payments and 399 reservations. Replaying nine checkouts created **zero additional orders, charges or reservations**.

| Measurement | Result | Conditions |
| --- | ---: | --- |
| Catalog throughput | 343 requests/s | Direct reads with 8 concurrent clients |
| Inventory migration | 1.215 s and 1.510 s | Two rehearsals with 50,000 reservations each |
| Container memory footprint | ~500 MiB | Measured separately in production |

[Design decisions](https://github.com/TylerPetri/velvet-hours-engineering/blob/main/docs/decisions.md) · [Test conditions and limitations](https://github.com/TylerPetri/velvet-hours-engineering/blob/main/docs/measurements.md)

</details>

## Velvet Hours Studio

I founded [Velvet Hours Studio](https://velvethours.studio/) to build distinct storefronts on a shared commerce platform. I designed the [backend](https://engineering.velvethours.studio/#services) around **12 Go services** with separate PostgreSQL databases. I use Redis for carts and rate limits, and Redpanda for events.

[Bubbling Bliss](https://bubblingbliss.ca/) takes live reflexology bookings on the platform. The other four pieces are demos. Pick a sculpture to step inside the WebGL gallery I built for them.

<a href="https://velvethours.studio/gallery/#evening-market/inside" title="Evening Market"><img src="./profile/evening-market.jpg" width="20%" alt="Evening Market · The Golden Hour, a market beneath a brass sun"></a><a href="https://velvethours.studio/gallery/#bubbling-bliss/inside" title="Bubbling Bliss"><img src="./profile/bubbling-bliss.jpg" width="20%" alt="Bubbling Bliss · The Tidal Pearl, a shell at sunrise"></a><a href="https://velvethours.studio/gallery/#hearth/inside" title="Hearth"><img src="./profile/hearth.jpg" width="20%" alt="Hearth · The Clockwork Dahlia, a clock of enamel petals"></a><a href="https://velvethours.studio/gallery/#hypr/inside" title="HYPR"><img src="./profile/hypr.jpg" width="20%" alt="HYPR · The Split Signal, two neon shards"></a><a href="https://velvethours.studio/gallery/#moth-milk/inside" title="Moth Milk"><img src="./profile/moth-milk.jpg" width="20%" alt="Moth Milk · The Paperback Moth, a reading room after dark"></a>

<p align="center"><a href="https://velvethours.studio/">Walk the bridge</a> &nbsp; · &nbsp; <a href="https://github.com/TylerPetri/velvet-hours-webgl">WebGL source</a></p>

## Other work

**[Peer-to-peer networking engine](https://github.com/TylerPetri/p2p-networking-project)** · Go  
I built a networking SDK for peer discovery, encrypted messaging and resumable transfers. I tested recovery by restarting both ends mid-transfer and verifying that the resumed file matched the original byte for byte.

**Agent Company** · Go and SQLite · In development  
I’m building a runtime for AI agents that checks budgets before work starts, preserves task state across restarts and lets a person review the result before publication.

[Go microservices SDK](https://github.com/TylerPetri/1m-sdk-microservices) &nbsp; · &nbsp; [P2P streaming](https://github.com/TylerPetri/p2p-streaming) &nbsp; · &nbsp; [Moth Milk](https://github.com/TylerPetri/moth-milk)
