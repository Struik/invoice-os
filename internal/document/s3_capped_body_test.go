package document

import (
	"bytes"
	"io"
	"testing"
)

// cappedBody keeps Put's size authoritative: the SDK sees a body that ends at size,
// measures that length with Seek and can rewind it for a retry.
func TestCappedBody_EndsAtTheCapFromTheStartOffset(t *testing.T) {
	src := bytes.NewReader([]byte("0123456789"))
	if _, err := src.Seek(2, io.SeekStart); err != nil {
		t.Fatal(err)
	}
	c, err := capBody(src, 5)
	if err != nil {
		t.Fatal(err)
	}

	if end, err := c.Seek(0, io.SeekEnd); err != nil || end != 5 {
		t.Fatalf("Seek(0, End) = %d, %v; want 5, nil", end, err)
	}
	if start, err := c.Seek(0, io.SeekStart); err != nil || start != 0 {
		t.Fatalf("Seek(0, Start) = %d, %v; want 0, nil", start, err)
	}
	got, err := io.ReadAll(c)
	if err != nil || string(got) != "23456" {
		t.Fatalf("ReadAll = %q, %v; want %q", got, err, "23456")
	}

	// A retry rewinds and reads the same bytes again.
	if _, err := c.Seek(0, io.SeekStart); err != nil {
		t.Fatal(err)
	}
	again, _ := io.ReadAll(c)
	if string(again) != "23456" {
		t.Fatalf("ReadAll after rewind = %q, want %q", again, "23456")
	}

	if cur, err := c.Seek(-2, io.SeekEnd); err != nil || cur != 3 {
		t.Fatalf("Seek(-2, End) = %d, %v; want 3, nil", cur, err)
	}
	if cur, err := c.Seek(1, io.SeekCurrent); err != nil || cur != 4 {
		t.Fatalf("Seek(1, Current) = %d, %v; want 4, nil", cur, err)
	}
	tail, _ := io.ReadAll(c)
	if string(tail) != "6" {
		t.Fatalf("ReadAll from 4 = %q, want %q", tail, "6")
	}
}

func TestCappedBody_RefusesWhatItCannotServe(t *testing.T) {
	if _, err := capBody(bytes.NewReader(nil), -1); err == nil {
		t.Error("capBody accepted a negative size")
	}
	c, err := capBody(bytes.NewReader([]byte("abc")), 3)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := c.Seek(-1, io.SeekStart); err == nil {
		t.Error("Seek accepted a negative position")
	}
	if _, err := c.Seek(0, 7); err == nil {
		t.Error("Seek accepted an unknown whence")
	}
	// A failed seek leaves the position where it was.
	b := make([]byte, 3)
	if n, _ := c.Read(b); n != 3 || string(b) != "abc" {
		t.Errorf("Read after refused seeks = %q (%d bytes), want %q", b[:n], n, "abc")
	}
}
