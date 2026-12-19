package app

import (
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/url"
	"strings"
	"time"

	"yingce/backend/internal/model"
)

const storefrontKey = "payment_storefront"

// Storefront 仅保存公开展示内容。订单和权益仍以 TopupProduct 为准。
type Storefront struct {
	ContactTitle  string          `json:"contactTitle"`
	ContactImage  string          `json:"contactImage"`
	ContactText   string          `json:"contactText"`
	ContactFooter string          `json:"contactFooter"`
	PromoTag      string          `json:"promoTag"`
	PromoTitle    string          `json:"promoTitle"`
	PromoImage    string          `json:"promoImage"`
	PromoLines    string          `json:"promoLines"`
	PromoAction   string          `json:"promoAction"`
	MarketTitle   string          `json:"marketTitle"`
	MarketEnd     string          `json:"marketEnd"`
	Groups        []CreditSection `json:"groups"`
	BannerTitle   string          `json:"bannerTitle"`
	BannerText    string          `json:"bannerText"`
	BannerEnd     string          `json:"bannerEnd"`
	Plans         []StorePlan     `json:"plans"`
	Notice        string          `json:"notice"`
	Rates         []StoreRate     `json:"rates"`
	Faq           []StoreQuestion `json:"faq"`
}

type CreditSection struct {
	Kind     string      `json:"kind"`
	Title    string      `json:"title"`
	Subtitle string      `json:"subtitle"`
	Cards    []StoreCard `json:"cards"`
}

type StoreCard struct {
	Title    string     `json:"title"`
	Badge    string     `json:"badge"`
	Detail   string     `json:"detail"`
	Footnote string     `json:"footnote"`
	Image    string     `json:"image"`
	Featured bool       `json:"featured"`
	Offer    StoreOffer `json:"offer"`
}

type StoreOffer struct {
	ProductID string  `json:"productId"`
	Price     float64 `json:"price"`
	Original  float64 `json:"original"`
	Credits   float64 `json:"credits"`
	Days      int     `json:"days"`
}

type StorePlan struct {
	Title    string       `json:"title"`
	Subtitle string       `json:"subtitle"`
	Tone     string       `json:"tone"`
	Ribbon   string       `json:"ribbon"`
	Badge    string       `json:"badge"`
	Benefits string       `json:"benefits"`
	More     string       `json:"more"`
	Offers   []StoreOffer `json:"offers"`
}

type StoreRate struct {
	Name string  `json:"name"`
	Unit string  `json:"unit"`
	Cost float64 `json:"cost"`
}

type StoreQuestion struct {
	Question string `json:"question"`
	Answer   string `json:"answer"`
}

func (s *Service) PublicStorefront() (*Storefront, error) {
	row, err := s.repo.SystemSettingOptional(storefrontKey)
	if err != nil || row == nil {
		return nil, err
	}
	var page Storefront
	if err := json.Unmarshal([]byte(row.ValueJSON), &page); err != nil {
		return nil, err
	}
	return &page, nil
}

func validStoreImage(value string) bool {
	if value == "" {
		return true
	}
	if strings.HasPrefix(value, "data:image/") {
		prefix, data, ok := strings.Cut(value, ";base64,")
		if !ok || len(data) > 350000 {
			return false
		}
		raw, err := base64.StdEncoding.DecodeString(data)
		if err != nil {
			return false
		}
		switch mime := http.DetectContentType(raw); mime {
		case "image/png", "image/jpeg", "image/webp":
			return prefix == "data:"+mime
		}
		return false
	}
	u, err := url.Parse(value)
	if err != nil || len(value) > 2048 || u.User != nil || strings.Contains(value, "\\") {
		return false
	}
	return (u.Scheme == "https" && u.Hostname() != "") || (u.Scheme == "" && u.Host == "" && strings.HasPrefix(value, "/") && !strings.HasPrefix(value, "//"))
}

func validateStorefront(page Storefront, products []model.TopupProduct) error {
	if page.Groups == nil || page.Plans == nil || page.Rates == nil || page.Faq == nil || len(page.Groups) > 24 || len(page.Plans) > 24 || len(page.Rates) > 60 || len(page.Faq) > 60 {
		return BadAuthRequest("请检查商城分区、套餐、对比项和常见问题的数量")
	}
	if !validStoreImage(page.ContactImage) || !validStoreImage(page.PromoImage) {
		return BadAuthRequest("请上传有效的二维码或封面，或使用 HTTPS 图片地址")
	}
	for _, end := range []string{page.MarketEnd, page.BannerEnd} {
		if _, err := time.Parse(time.RFC3339, end); end != "" && err != nil {
			return BadAuthRequest("无效的活动截止时间")
		}
	}
	kinds := make(map[string]model.TopupProductKind)
	for _, p := range products {
		kinds[p.ID] = topupProductKind(p.Kind)
	}
	validOffer := func(o StoreOffer, kind model.TopupProductKind) bool {
		if o.Price < 0 || o.Price > 1e8 || o.Original < 0 || o.Original > 1e8 || o.Credits < 0 || o.Credits > 1e10 {
			return false
		}
		if o.ProductID != "" {
			return kinds[o.ProductID] == kind
		}
		return kind != model.TopupProductKindMembership || o.Days == 7 || o.Days == 30 || o.Days == 90 || o.Days == 365
	}
	for _, group := range page.Groups {
		switch group.Kind {
		case "quick", "long", "blue", "purple", "model", "universal":
		default:
			return BadAuthRequest("未知的积分分区样式")
		}
		if strings.TrimSpace(group.Title) == "" || group.Cards == nil || len(group.Cards) > 60 {
			return BadAuthRequest("请填写分区标题，每组最多可添加 60 张积分卡")
		}
		for _, card := range group.Cards {
			if strings.TrimSpace(card.Title) == "" || !validStoreImage(card.Image) || !validOffer(card.Offer, model.TopupProductKindCredits) {
				return BadAuthRequest("请检查积分卡名称、封面、价格和关联的充值商品")
			}
		}
	}
	for _, plan := range page.Plans {
		if strings.TrimSpace(plan.Title) == "" || len(plan.Offers) == 0 || len(plan.Offers) > 24 || (plan.Tone != "plain" && plan.Tone != "cyan" && plan.Tone != "violet") {
			return BadAuthRequest("请填写套餐名称、样式及 1 至 24 个规格")
		}
		for _, offer := range plan.Offers {
			if !validOffer(offer, model.TopupProductKindMembership) {
				return BadAuthRequest("请检查套餐周期、价格和关联的会员卡")
			}
		}
	}
	for _, rate := range page.Rates {
		if strings.TrimSpace(rate.Name) == "" || rate.Cost < 0.000001 || rate.Cost > 1e10 || (rate.Unit != "张" && rate.Unit != "秒") {
			return BadAuthRequest("请填写模型名称、单位和每单位消耗的积分")
		}
	}
	for _, item := range page.Faq {
		if strings.TrimSpace(item.Question) == "" || strings.TrimSpace(item.Answer) == "" {
			return BadAuthRequest("请补全常见问题及解答")
		}
	}
	return nil
}

func (s *Service) UpdateStorefront(actor *model.User, page Storefront) (*Storefront, error) {
	if err := s.RequireAdmin(actor); err != nil {
		return nil, err
	}
	products, err := s.repo.TopupProducts(true)
	if err != nil {
		return nil, err
	}
	if err := validateStorefront(page, products); err != nil {
		return nil, err
	}
	encoded, err := json.Marshal(page)
	if err != nil {
		return nil, err
	}
	if len(encoded) > 1<<20 {
		return nil, BadAuthRequest("商城页面配置不能超过 1 MB，请压缩图片或使用图片地址")
	}
	row, err := s.repo.SystemSettingOptional(storefrontKey)
	if err != nil {
		return nil, err
	}
	if row == nil {
		row = &model.SystemSetting{Key: storefrontKey}
	}
	row.ValueJSON, row.UpdatedBy = string(encoded), actor.ID
	if err := s.repo.SaveSystemSetting(row); err != nil {
		return nil, err
	}
	if err := s.appendAdminAudit(actor, "payment_storefront.update", "system_setting", storefrontKey, "更新商城页面", map[string]int{"groups": len(page.Groups), "plans": len(page.Plans)}); err != nil {
		return nil, err
	}
	return &page, nil
}
