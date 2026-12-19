package canvas

import (
	"encoding/json"
	"strings"
	"testing"

	"yingce/backend/internal/model"
)

func TestCanvasPreviewFindsLinkedMediaBeyondEmptyNodes(t *testing.T) {
	var nodes []map[string]any
	err := json.Unmarshal([]byte(`[
 {"id":"first","type":"video","metadata":{"assetId":"clip","videoPreview":{"storageKey":"resource:poster","content":"secret"}}},
 {"id":"empty1","type":"video"},{"id":"empty2","type":"image"},{"id":"empty3","type":"video"},{"id":"empty4","type":"video"},
 {"id":"linked","type":"image","metadata":{"assetId":"art","content":"https://secret","prompt":"secret"}},
 {"id":"url","type":"video","metadata":{"content":"https://secret"}},
 {"id":"new","type":"image","metadata":{"storageKey":"resource:new"}},
 {"id":"newer","type":"image","metadata":{"storageKey":"resource:newer"}},
 {"id":"upload","type":"image","metadata":{"assetId":"secret","fileUpload":{"progress":50}}}
 ]`), &nodes)
	if err != nil {
		t.Fatal(err)
	}
	preview, needsDetail := canvasPreviewNodes(nodes, "url")
	raw, _ := json.Marshal(preview)
	if len(preview) != 4 || !needsDetail || strings.Contains(string(raw), "secret") || !strings.Contains(string(raw), "resource:poster") || !strings.Contains(string(raw), `"assetId":"art"`) || !strings.Contains(string(raw), `"id":"url"`) || !strings.Contains(string(raw), "resource:newer") {
		t.Fatalf("unexpected preview %s", raw)
	}
}

func TestCanvasCoverOperationsAndLibrary(t *testing.T) {
	svc := newCanvasOperationTestService(t)
	for _, resource := range []model.Resource{
		{ID: "cover", UserID: "user", Kind: "image", Status: model.ResourceStatusReady},
		{ID: "movie", UserID: "user", Kind: "video", Status: model.ResourceStatusReady},
		{ID: "private", UserID: "other", Kind: "image", Status: model.ResourceStatusReady},
	} {
		if err := svc.repo.Create(&resource); err != nil {
			t.Fatal(err)
		}
	}
	if _, err := svc.ApplyUserCanvasOperations("user", "blank", CanvasOperationsRequest{MutationID: "create", Operations: []CanvasOperation{{Type: "create_canvas", ID: "blank"}}}); err != nil {
		t.Fatal(err)
	}
	change := func(mutationID, before, after string) error {
		_, err := svc.ApplyUserCanvasOperations("user", "blank", CanvasOperationsRequest{MutationID: mutationID, Operations: []CanvasOperation{{Type: "set_field", Field: "cover", BeforeValue: json.RawMessage(before), Value: json.RawMessage(after)}}})
		return err
	}
	const cover = `{"storageKey":"resource:cover"}`
	if err := change("set", "null", cover); err != nil {
		t.Fatal(err)
	}
	for id, value := range map[string]string{"movie": `{"storageKey":"resource:movie"}`, "other": `{"storageKey":"resource:private"}`, "url": `{"storageKey":"https://example.org"}`, "invalid": `{"nodeId":"x","extra":"y"}`} {
		if err := change(id, cover, value); err == nil {
			t.Fatalf("unexpectedly accepted %s", id)
		}
	}
	if err := change("stale", "null", `{"nodeId":"other"}`); err == nil {
		t.Fatal("stale change overwrote cover")
	}
	page, err := svc.UserCanvasProjectsPage("user", 1, 12, "", "", "updated")
	if err != nil || len(page.Projects) != 1 || page.Projects[0].NodeCount != 0 || page.Projects[0].Cover["storageKey"] != "resource:cover" {
		t.Fatalf("cover missing: %+v %v", page, err)
	}
	if err := change("reset", cover, "null"); err != nil {
		t.Fatal(err)
	}
	page, err = svc.UserCanvasProjectsPage("user", 1, 12, "", "", "updated")
	if err != nil || len(page.Projects) != 1 || page.Projects[0].Cover != nil {
		t.Fatalf("reset failed: %+v %v", page, err)
	}
}
