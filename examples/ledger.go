// Package reservations models a single product in each shop, in one process.
package reservations

import (
	"errors"
	"sync"
)

var (
	ErrInvalid     = errors.New("shop, reference and positive quantity required")
	ErrConflict    = errors.New("reference reused with a different quantity")
	ErrUnavailable = errors.New("insufficient stock")
)

type Key struct{ Shop, Reference string }
type Hold struct {
	ID       uint64
	Quantity int
}

type Ledger struct {
	mu       sync.Mutex
	stock    map[string]int
	accepted map[Key]Hold
}

func New(stock map[string]int) *Ledger {
	l := &Ledger{stock: make(map[string]int), accepted: make(map[Key]Hold)}
	for shop, n := range stock {
		l.stock[shop] = n
	}
	return l
}

// Reserve remembers successful holds only. Shop must come from a trusted caller.
// The lock covers lookup AND mutation. Replays must work even after selling out.
func (l *Ledger) Reserve(k Key, quantity int) (Hold, error) {
	if k.Shop == "" || k.Reference == "" || quantity <= 0 {
		return Hold{}, ErrInvalid
	}
	l.mu.Lock()
	defer l.mu.Unlock()
	if h, ok := l.accepted[k]; ok {
		if h.Quantity != quantity {
			return Hold{}, ErrConflict
		}
		return h, nil
	}
	if l.stock[k.Shop] < quantity {
		return Hold{}, ErrUnavailable
	}
	h := Hold{uint64(len(l.accepted)) + 1, quantity}
	l.stock[k.Shop] -= quantity
	l.accepted[k] = h
	return h, nil
}
