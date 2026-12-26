package reservations

import (
	"context"
	"fmt"
	"testing"
)

func ExampleOrders_Publish() {
	var orders Orders
	var receipts Receipts
	id := orders.Confirm(Key{"Market", "1042"})

	var stream []Confirmation
	send := func(event Confirmation) error {
		stream = append(stream, event)
		if len(stream) == 1 {
			return context.DeadlineExceeded // Accepted, but the reply was lost.
		}
		return nil
	}
	fmt.Println("First publish:", orders.Publish(id, send))
	fmt.Println("Retry:", orders.Publish(id, send))
	for _, event := range stream {
		fmt.Println(event.ID, "created receipt:", receipts.Issue(event))
	}
	// Output:
	// First publish: context deadline exceeded
	// Retry: <nil>
	// {Market 1} created receipt: true
	// {Market 1} created receipt: false
}

func TestConfirmationReplay(t *testing.T) {
	var orders Orders
	key := Key{"Market", "1042"}
	id := orders.Confirm(key)
	if orders.Confirm(key) != id || len(orders.pending) != 1 {
		t.Fatal("a repeat confirmation must reuse the pending event")
	}
	offline := func(Confirmation) error { return context.DeadlineExceeded }
	if orders.Publish(id, offline) != context.DeadlineExceeded || len(orders.pending) != 1 {
		t.Fatal("a failed publish must leave the event pending")
	}
	sends := 0
	send := func(event Confirmation) error {
		sends++
		if event != (Confirmation{id, key.Reference}) {
			t.Fatalf("unexpected event %v", event)
		}
		return nil
	}
	for range 2 {
		if err := orders.Publish(orders.Confirm(key), send); err != nil {
			t.Fatal(err)
		}
	}
	if sends != 1 || len(orders.pending) != 0 {
		t.Fatal("replaying a confirmed order must not requeue an acknowledged event")
	}
}

func TestConcurrentReceiptDelivery(t *testing.T) {
	var orders Orders
	var receipts Receipts
	for _, shop := range []string{"Market", "Books"} {
		id := orders.Confirm(Key{shop, "1042"})
		if id != (EventID{shop, 1}) {
			t.Fatalf("unexpected shop sequence %v", id)
		}
		event := orders.pending[id]
		results := make(chan bool, 32)
		for range cap(results) {
			go func() { results <- receipts.Issue(event) }()
		}
		created := 0
		for range cap(results) {
			if <-results {
				created++
			}
		}
		if created != 1 || receipts.rows[id] != "1042" {
			t.Fatalf("%s: created %d receipts, expected one for 1042", shop, created)
		}
	}
}
