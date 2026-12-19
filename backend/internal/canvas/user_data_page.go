package canvas

import (
	"encoding/json"
	"slices"
	"strings"
	"time"
	"yingce/backend/internal/assets"
	"yingce/backend/internal/kernel"
)

func (s *Service) UserAssetsByIDs(userID string, ids []string) ([]json.RawMessage, error) {
	if len(ids) > 100 {
		return nil, kernel.BadAuthRequest("每次最多读取 100 个素材")
	}
	unique := make([]string, 0, len(ids))
	seen := make(map[string]bool, len(ids))
	for _, id := range ids {
		id = strings.TrimSpace(id)
		if id == "" || len(id) > 80 {
			return nil, kernel.BadAuthRequest("素材 ID 无效")
		}
		if !seen[id] {
			seen[id] = true
			unique = append(unique, id)
		}
	}
	assets, err := s.repo.AssetsForUserIDs(userID, unique)
	if err != nil {
		return nil, err
	}
	result := make([]json.RawMessage, 0, len(assets))
	for _, asset := range assets {
		if payload := ClientAssetPayload(asset); len(payload) > 0 {
			result = append(result, payload)
		}
	}
	return result, nil
}

type CanvasLibrarySummary struct {
	ID                 string            `json:"id"`
	ProjectID          string            `json:"projectId,omitempty"`
	Title              string            `json:"title"`
	Revision           int64             `json:"revision"`
	CreatedAt          time.Time         `json:"createdAt"`
	UpdatedAt          time.Time         `json:"updatedAt"`
	NodeCount          int               `json:"nodeCount"`
	PreviewNodes       []map[string]any  `json:"previewNodes"`
	Cover              map[string]string `json:"cover,omitempty"`
	NeedsPreviewDetail bool              `json:"needsPreviewDetail,omitempty"`
}

type CanvasLibraryPage struct {
	Projects []CanvasLibrarySummary `json:"projects"`
	Page     int                    `json:"page"`
	PageSize int                    `json:"pageSize"`
	Total    int64                  `json:"total"`
	HasMore  bool                   `json:"hasMore"`
}

func (s *Service) UserCanvasProjectsPage(userID string, page int, pageSize int, projectID string, search string, sort string) (CanvasLibraryPage, error) {
	if page < 1 {
		page = 1
	}
	if page > 1000000 {
		return CanvasLibraryPage{}, kernel.BadAuthRequest("页码超出范围")
	}
	if pageSize < 1 {
		pageSize = 40
	}
	if pageSize > 50 {
		pageSize = 50
	}
	projects, total, err := s.repo.UserCanvasProjectsPage(userID, page, pageSize, projectID, search, sort)
	if err != nil {
		return CanvasLibraryPage{}, err
	}
	result := CanvasLibraryPage{Projects: make([]CanvasLibrarySummary, 0, len(projects)), Page: page, PageSize: pageSize, Total: total, HasMore: int64(page)*int64(pageSize) < total}
	for _, project := range projects {
		var document struct {
			Nodes []map[string]any `json:"nodes"`
			Cover json.RawMessage  `json:"cover"`
		}
		if err := json.Unmarshal([]byte(project.PayloadJSON), &document); err != nil {
			return CanvasLibraryPage{}, err
		}
		cover := parseCanvasCover(document.Cover)
		preview, needsDetail := canvasPreviewNodes(document.Nodes, cover["nodeId"])
		result.Projects = append(result.Projects, CanvasLibrarySummary{
			ID: project.ID, ProjectID: project.ProjectID, Title: project.Title, Revision: project.Revision, CreatedAt: project.CreatedAt, UpdatedAt: project.UpdatedAt,
			NodeCount: len(document.Nodes), PreviewNodes: preview, Cover: cover, NeedsPreviewDetail: needsDetail,
		})
	}
	return result, nil
}

func parseCanvasCover(raw json.RawMessage) map[string]string {
	var cover map[string]string
	if len(raw) == 0 || json.Unmarshal(raw, &cover) != nil || len(cover) != 1 {
		return nil
	}
	if key := cover["storageKey"]; strings.HasPrefix(key, "resource:") && assets.ResourceID(key) != "" {
		return cover
	}
	if id := cover["nodeId"]; strings.TrimSpace(id) != "" && len(id) <= 256 {
		return cover
	}
	return nil
}

// Keep the list bounded even for large canvases. Never return media URLs,
// prompts or inline data here. A URL-only node needs a lazy detail read.
func canvasPreviewNodes(nodes []map[string]any, selected string) ([]map[string]any, bool) {
	type candidate struct {
		node   map[string]any
		score  int
		detail bool
	}
	best := make([]candidate, 0, 5)
	for i := len(nodes) - 1; i >= 0; i-- {
		node := nodes[i]
		if node["type"] != "image" && node["type"] != "video" {
			continue
		}
		m, _ := node["metadata"].(map[string]any)
		if m["fileUpload"] != nil {
			continue
		}
		poster, _ := m["videoPreview"].(map[string]any)
		score := 0
		if previewString(m["storageKey"], 512) != "" || previewString(poster["storageKey"], 512) != "" {
			score = 4
		}
		if previewString(m["assetId"], 80) != "" {
			score = 6
		}
		detail := score == 0 && (hasPreviewText(m["content"]) || hasPreviewText(m["previewContent"]) || hasPreviewText(poster["content"]))
		if detail {
			score = 4
		}
		if score > 0 {
			if node["type"] == "image" {
				score++
			}
			if selected != "" && node["id"] == selected {
				score += 8
			}
		}
		at := len(best)
		for at > 0 && best[at-1].score < score {
			at--
		}
		if at >= 4 {
			continue
		}
		best = append(best, candidate{})
		copy(best[at+1:], best[at:])
		best[at] = candidate{node, score, detail}
		if len(best) > 4 {
			best = best[:4]
		}
	}
	result := make([]map[string]any, 0, len(best))
	needsDetail := false
	for _, c := range best {
		node := c.node
		needsDetail = needsDetail || c.detail
		item := map[string]any{"position": map[string]int{"x": 0, "y": 0}}
		for _, key := range []string{"id", "type", "title"} {
			if value, ok := node[key].(string); ok {
				runes := []rune(value)
				item[key] = string(runes[:min(len(runes), 256)])
			}
		}
		for _, key := range []string{"width", "height"} {
			if value, ok := node[key].(float64); ok {
				item[key] = value
			}
		}
		m, _ := node["metadata"].(map[string]any)
		metadata := map[string]any{}
		if key := previewString(m["storageKey"], 512); key != "" {
			metadata["storageKey"] = key
		}
		if id := previewString(m["assetId"], 80); id != "" {
			metadata["assetId"] = id
		}
		poster, _ := m["videoPreview"].(map[string]any)
		if key := previewString(poster["storageKey"], 512); key != "" {
			metadata["videoPreview"] = map[string]string{"content": "", "storageKey": key}
		}
		item["metadata"] = metadata
		// Keep document order so the client can prefer the last image.
		result = append(result, item)
	}
	slices.Reverse(result)
	return result, needsDetail
}

func previewString(value any, limit int) string {
	text, _ := value.(string)
	if len(text) > limit {
		return ""
	}
	return strings.TrimSpace(text)
}

func hasPreviewText(value any) bool {
	text, _ := value.(string)
	return strings.TrimSpace(text) != ""
}
