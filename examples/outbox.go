package reservations

import "sync"

// EventID is unique within the confirmation stream. Shops can reuse numbers.
type EventID struct {
	Shop     string
	Sequence uint64
}

type Confirmation struct {
	ID        EventID
	Reference string
}

// Orders models one service's transaction boundary in memory. Its zero value
// is ready to use. A process restart loses both the orders and the outbox.
type Orders struct {
	mu        sync.Mutex
	confirmed map[Key]EventID
	pending   map[EventID]Confirmation
	next      map[string]uint64
}

// Confirm takes an already validated, paid order. One critical section makes
// the order and its outgoing event visible together, even on concurrent calls.
func (o *Orders) Confirm(order Key) EventID {
	o.mu.Lock()
	defer o.mu.Unlock()
	if id, ok := o.confirmed[order]; ok {
		return id
	}
	if o.confirmed == nil {
		o.confirmed = make(map[Key]EventID)
		o.pending = make(map[EventID]Confirmation)
		o.next = make(map[string]uint64)
	}
	o.next[order.Shop]++
	id := EventID{order.Shop, o.next[order.Shop]}
	o.confirmed[order] = id
	o.pending[id] = Confirmation{id, order.Reference}
	return id
}

// Publish retries a pending event by its original ID. A nil return from send
// means the broker acknowledged the write. Timeouts leave the event pending.
func (o *Orders) Publish(id EventID, send func(Confirmation) error) error {
	o.mu.Lock()
	event, pending := o.pending[id]
	o.mu.Unlock()
	if !pending {
		return nil
	}
	// Never hold the order lock during broker I/O. Two publishers can race
	// here, so even a successful send can produce duplicate deliveries.
	if err := send(event); err != nil {
		return err
	}
	o.mu.Lock()
	delete(o.pending, id)
	o.mu.Unlock()
	return nil
}

// Receipts is a separate consumer. The receipt row itself records the event
// ID. This guards a local write and makes no guarantee about external email.
type Receipts struct {
	mu   sync.Mutex
	rows map[EventID]string
}

// Issue returns true only for the delivery that created a receipt.
func (r *Receipts) Issue(event Confirmation) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	if _, exists := r.rows[event.ID]; exists {
		return false
	}
	if r.rows == nil {
		r.rows = make(map[EventID]string)
	}
	r.rows[event.ID] = event.Reference
	return true
}
