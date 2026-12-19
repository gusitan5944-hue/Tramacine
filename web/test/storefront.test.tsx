import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { displayOffer, initialStorefront, moneyText, newOffer, remaining } from "../src/components/storefront/catalog";
import { CreditMarket } from "../src/components/storefront/credit-market";
import { MemberPlans } from "../src/components/storefront/member-plans";
import type { TopupProduct } from "../src/services/api/payments";

const product = { id: "credits-01", kind: "credits", name: "日常补给", enabled: true, canPurchase: true, amountFen: 199, creditsMicrocredits: 25_000_000, currency: "USD" } as TopupProduct;
const noop = () => {};

test("templates show three credit sections and five plans without enabling sample checkout", () => {
    const page = initialStorefront();
    const market = renderToStaticMarkup(<CreditMarket page={page} products={[]} buy={noop} />);
    expect(market.match(/data-section=/g)).toHaveLength(3);
    expect(market).toContain("示例 · 咨询购买");
    expect(market).not.toContain("立即购买");
    const members = renderToStaticMarkup(<MemberPlans page={page} products={[]} buy={noop} contact={noop} market={noop} />);
    expect(members.match(/class="sf-plan /g)).toHaveLength(5);
    expect(members).toContain("每月生成数量");
    expect(members).toContain("常见问题");
    expect(members).not.toContain("立即开通");
});

test("only current products supply sale amounts, currency, kind and availability", () => {
    const requested = { ...newOffer(1, 9999), productId: product.id };
    const offer = displayOffer(requested, [product], "credits")!;
    expect(offer.credits).toBe(25);
    expect(moneyText(offer)).toBe("$1.99");
    expect(displayOffer(requested, [product], "membership")).toBeNull();
    expect(displayOffer(requested, [], "credits")).toBeNull();
    expect(displayOffer(requested, [{ ...product, enabled: false }], "credits")).toBeNull();
    expect(displayOffer(requested, undefined, "credits")?.price).toBe(0);
    const page = initialStorefront([product]);
    const markup = renderToStaticMarkup(<CreditMarket page={page} products={[{ ...product, saleStatus: "sold_out", canPurchase: false }]} buy={noop} />);
    expect(markup).toContain("已售罄");
    expect(markup).not.toContain("示例");
    expect(markup).toContain("$1.99");
});

test("real membership terms replace sample periods and use one-time bonuses", () => {
    const member = { ...product, id: "membership-week", name: "周卡", membershipDays: 7, kind: "membership" as const };
    const page = initialStorefront([member]);
    const markup = renderToStaticMarkup(<MemberPlans page={page} products={[member]} buy={noop} contact={noop} market={noop} />);
    expect(markup).toContain("周卡");
    expect(markup).toContain("赠送积分");
    expect(markup).not.toContain("每月积分");
    expect(markup).toContain("立即开通");
});

test("deadlines use the administrator's absolute timestamp, and do not restart", () => {
    const now = Date.parse("2026-12-18T00:00:00Z");
    expect(remaining("2026-12-19T10:03:04+08:00", now)).toEqual(["01", "02", "03", "04"]);
    expect(remaining("2026-12-18T00:00:00Z", now)).toBeNull();
    expect(remaining("", now)).toBeNull();
});
