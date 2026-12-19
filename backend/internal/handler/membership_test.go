package handler

import (
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/driver/sqlite"
	"gorm.io/gorm"
	"yingce/backend/internal/auth"
	"yingce/backend/internal/database"
	"yingce/backend/internal/model"
	"yingce/backend/internal/repository"
	"yingce/backend/internal/service"
)

func TestMembershipRoutesRequireOwnerAndExplicitSettings(t *testing.T) {
	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{})
	if err != nil {
		t.Fatal(err)
	}
	conn, err := db.DB()
	if err != nil {
		t.Fatal(err)
	}
	conn.SetMaxOpenConns(1)
	t.Cleanup(func() { _ = conn.Close() })
	if err := database.MigrateSchema(db); err != nil {
		t.Fatal(err)
	}
	svc := service.New(repository.New(db), t.TempDir())
	if err := svc.EnsureDefaultUserGroup(); err != nil {
		t.Fatal(err)
	}
	for _, role := range []model.UserRole{model.UserRoleAdmin, model.UserRoleUser} {
		id := string(role)
		for _, row := range []any{&model.User{ID: id, Username: id, Role: role, Status: model.UserStatusActive}, &model.AuthSession{ID: id, UserID: id, TokenHash: auth.HashToken("test"), ExpiresAt: time.Now().Add(time.Hour)}} {
			if err := db.Create(row).Error; err != nil {
				t.Fatal(err)
			}
		}
	}
	router := gin.New()
	RegisterPaymentRoutes(router.Group("/api"), svc)
	call := func(method, path, role, body string, want int) string {
		t.Helper()
		req := httptest.NewRequest(method, "/api/"+path, strings.NewReader(body))
		req.Header.Set("Content-Type", "application/json")
		if role != "" {
			req.AddCookie(&http.Cookie{Name: service.SessionCookieName, Value: role + ".test"})
		}
		w := httptest.NewRecorder()
		router.ServeHTTP(w, req)
		if w.Code != want {
			t.Fatalf("%s %s: %d %s", method, path, w.Code, w.Body.String())
		}
		return w.Body.String()
	}
	const card = "admin/payments/membership/cards/week"
	const valid = `{"enabled":true,"creditsMicrocredits":0,"currency":"CNY","amountFen":199,"membershipGroup":"default"}`
	call("GET", "payments/membership", "", "", 401)
	call("PUT", card, "user", valid, 403)
	call("PUT", card, "admin", `{"currency":"CNY","amountFen":199,"membershipGroup":"default"}`, 400)
	call("PUT", card, "admin", strings.Replace(valid, "default", "missing", 1), 400)
	call("PUT", card, "admin", valid, 200)
	extra := strings.Replace(valid, "{", `{"variant":"premium_0001","name":"专业周卡",`, 1)
	call("PUT", card, "admin", strings.Replace(extra, "premium_0001", "../", 1), 400)
	call("PUT", card, "admin", extra, 200)
	call("PUT", card, "admin", strings.Replace(extra, "专业周卡", "进阶周卡", 1), 200)
	t.Run("storefront", func(t *testing.T) {
		const path = "admin/payments/storefront"
		const page = `{"contactTitle":"企业咨询","groups":[],"plans":[{"title":"体验版","tone":"plain","offers":[{"productId":"membership-week"}]}],"rates":[],"faq":[]}`
		call("PUT", path, "", page, 401)
		call("PUT", path, "user", page, 403)
		call("PUT", path, "admin", page, 200)
		call("PUT", path, "admin", strings.Replace(page, "membership-week", "missing", 1), 400)
		call("PUT", path, "admin", strings.Replace(page, `"groups":[]`, `"groups":[{"kind":"quick","title":"积分","cards":[{"title":"错误绑定","offer":{"productId":"membership-week"}}]}]`, 1), 400)
		call("PUT", path, "admin", strings.Replace(page, `"groups":[]`, `"groups":[],"contactImage":"javascript:alert(1)"`, 1), 400)
		got := call("GET", "public/storefront", "", "", 200)
		if !strings.Contains(got, "企业咨询") || !strings.Contains(got, "membership-week") || strings.Contains(got, "updatedBy") {
			t.Fatalf("unexpected public storefront: %s", got)
		}
	})
	call("PUT", "admin/payments/membership/sales", "user", `{"enabled":true}`, 403)
	call("PUT", "admin/payments/membership/sales", "admin", `{"enabled":true}`, 200)
	if got := call("GET", "payments/products", "user", "", 200); !strings.Contains(got, `"id":"membership-week"`) || !strings.Contains(got, "membership-week-premium_0001") || !strings.Contains(got, "进阶周卡") || strings.Contains(got, "专业周卡") {
		t.Fatal(got)
	}
	call("PUT", "admin/payments/membership/sales", "admin", `{"enabled":false}`, 200)
	if got := call("GET", "payments/products", "user", "", 200); strings.Contains(got, "membership-week") {
		t.Fatal(got)
	}
}
