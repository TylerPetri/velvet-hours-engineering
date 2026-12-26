package reservations

import (
	"strconv"
	"testing"
)

func TestContendedUnit(t *testing.T) {
	for _, same := range []bool{true, false} {
		l := New(map[string]int{"Market": 1})
		start := make(chan struct{})
		results := make(chan error, 64)
		for i := range cap(results) {
			ref := strconv.Itoa(i)
			if same {
				ref = "same"
			}
			go func() {
				<-start
				h, err := l.Reserve(Key{"Market", ref}, 1)
				if err == nil && h != (Hold{1, 1}) {
					t.Errorf("unexpected hold: %v", h)
				}
				results <- err
			}()
		}
		close(start)
		successes := 0
		for range cap(results) {
			switch err := <-results; err {
			case nil:
				successes++
			case ErrUnavailable:
			default:
				t.Fatal(err)
			}
		}
		want := 1
		if same {
			want = cap(results)
		}
		if successes != want || len(l.accepted) != 1 || l.stock["Market"] != 0 {
			t.Fatalf("same=%t: %d successes, %d holds, %d remaining", same, successes, len(l.accepted), l.stock["Market"])
		}
	}
}

func TestShopScopeAndPayload(t *testing.T) {
	l := New(map[string]int{"Market": 2, "Books": 1})
	k := Key{"Market", "1042"}
	a, err := l.Reserve(k, 1)
	if err != nil {
		t.Fatal(err)
	}
	if _, err = l.Reserve(k, 2); err != ErrConflict {
		t.Fatal("changed request should conflict")
	}
	if _, err = l.Reserve(k, 0); err != ErrInvalid {
		t.Fatal("invalid quantity")
	}
	b, err := l.Reserve(Key{"Books", "1042"}, 1)
	if err != nil || a.ID == b.ID || l.stock["Market"] != 1 {
		t.Fatal("independent shop balances expected")
	}
}
