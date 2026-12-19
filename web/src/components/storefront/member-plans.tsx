import { Building2, Check, ChevronDown, ChevronRight, Image as ImageIcon, Video } from "lucide-react";
import { useState } from "react";
import type { Storefront, StorePlan, StoreRate } from "@/services/api/storefront";
import type { TopupProduct } from "@/services/api/payments";
import { displayOffer, moneyText, numberText, terms, type DisplayOffer } from "./catalog";
import { Countdown, Price, PurchaseButton, type Purchase } from "./offer";

type Tier = { plan: StorePlan; offers: DisplayOffer[] };

function Plan({ tier, expanded, buy }: { tier: Tier; expanded: boolean; buy: Purchase }) {
    const { plan, offers } = tier;
    const [selected, setSelected] = useState(offers.length - 1);
    const offer = offers[Math.min(selected, offers.length - 1)];
    const term = terms.find((t) => t.days === offer.days);
    const months = offer.days === 365 ? 12 : offer.days === 90 ? 3 : 1;
    const guest = offer.productId && !offer.product;
    return (
        <article className={"sf-plan sf-" + plan.tone}>
            {plan.ribbon && <div className="sf-ribbon">{plan.ribbon}</div>}
            <div className="sf-plan-body">
                <div className="sf-plan-info">
                    <header>
                        <h3>{plan.title}</h3>
                        {plan.badge && <span className="sf-badge">{plan.badge}</span>}
                    </header>
                    <p>{plan.subtitle}</p>
                    <Price offer={offer} suffix={term ? " / " + term.name : ""} />
                    {!guest && (
                        <p>
                            {months > 1 ? moneyText(offer, Math.round((offer.price * 100) / months) / 100) + "/月 · " : ""}
                            {offer.days} 天
                        </p>
                    )}
                </div>
                {offers.length > 1 && (
                    <div className="sf-switch">
                        {offers.map((o, i) => (
                            <button key={i} type="button" aria-pressed={offer === o} onClick={() => setSelected(i)}>
                                {o.credits >= 1000 ? numberText(o.credits / 1000) + "K" : o.credits || "档位 " + (i + 1)}
                            </button>
                        ))}
                    </div>
                )}
                <div className="sf-grant">
                    <small>{offer.productId ? "赠送积分" : "每月积分"}</small>
                    <b>{guest ? "登录查看" : numberText(offer.credits)}</b>
                    <small>{offer.product?.name || (offer.credits ? "约 " + moneyText(offer, Math.round((offer.price * 1000) / months / offer.credits) / 1000) + " / 积分" : "会员权益")}</small>
                </div>
                <PurchaseButton offer={offer} member buy={buy} />
                {plan.benefits && <Benefits title="套餐权益" text={plan.benefits} />}
                {expanded && plan.more && <Benefits title="更多权益" text={plan.more} />}
            </div>
        </article>
    );
}

function Benefits({ title, text }: { title: string; text: string }) {
    return (
        <div className="sf-benefits">
            <strong>{title}</strong>
            {text
                .split("\n")
                .filter(Boolean)
                .map((line, i) => (
                    <div key={i}>
                        <Check />
                        {line}
                    </div>
                ))}
        </div>
    );
}

function Comparison({ tiers, rates }: { tiers: Tier[]; rates: StoreRate[] }) {
    const columns = tiers.flatMap(({ plan, offers }) => offers.map((offer) => ({ title: plan.title, offer }))).filter((c) => !c.offer.productId || c.offer.product);
    if (!rates.length || !columns.length) return null;
    const monthly = columns.every((c) => !c.offer.productId);
    return (
        <section className="sf-compare">
            <h3>{monthly ? "每月生成数量" : "赠送积分可生成数量"}</h3>
            <div className="sf-table-wrap">
                <table>
                    <thead>
                        <tr>
                            <th aria-label="模型" />
                            {columns.map(({ title, offer }, i) => (
                                <th key={i}>
                                    {title}
                                    <strong>
                                        {numberText(offer.credits)} 积分{!offer.productId ? "/月" : ""}
                                    </strong>
                                </th>
                            ))}
                        </tr>
                    </thead>
                    {(["秒", "张"] as const).map((unit) => {
                        const list = rates.filter((r) => r.unit === unit);
                        if (!list.length) return null;
                        const Icon = unit === "秒" ? Video : ImageIcon;
                        return (
                            <tbody key={unit}>
                                <tr>
                                    <th colSpan={columns.length + 1}>{unit === "秒" ? "视频模型" : "图片模型"}（含参数）</th>
                                </tr>
                                {list.map(({ name, cost }, i) => (
                                    <tr key={i}>
                                        <th scope="row">
                                            <Icon />
                                            {name}
                                        </th>
                                        {columns.map(({ offer }, j) => (
                                            <td key={j}>
                                                {cost > 0 ? numberText(Math.floor(offer.credits / cost)) : "—"} <small>{unit}</small>
                                            </td>
                                        ))}
                                    </tr>
                                ))}
                            </tbody>
                        );
                    })}
                </table>
            </div>
            <p>按全部积分用于单一模型估算，实际用量随生成参数而变。</p>
        </section>
    );
}

export function MemberPlans({ page, products, buy, contact, market }: { page: Storefront; products?: TopupProduct[]; buy: Purchase; contact: () => void; market: () => void }) {
    const [period, setPeriod] = useState(365);
    const [expanded, setExpanded] = useState(false);
    const tiers = page.plans.map((plan) => ({
        plan,
        offers: plan.offers.flatMap((o) => {
            const offer = displayOffer(o, products, "membership");
            return offer ? [offer] : [];
        }),
    }));
    const available = terms.filter((t) => tiers.some((row) => row.offers.some((o) => o.days === t.days)));
    const days = available.find((t) => t.days === period)?.days ?? available[0]?.days;
    const visible = tiers.map((row) => ({ ...row, offers: row.offers.filter((o) => o.days === days) })).filter((row) => row.offers.length);
    return (
        <div className="sf-scroll sf-members">
            <main>
                {page.bannerTitle && (
                    <header className="sf-banner">
                        <div>
                            {page.promoTag && <span>{page.promoTag}</span>}
                            <h2>{page.bannerTitle}</h2>
                            <p>{page.bannerText}</p>
                        </div>
                        <Countdown end={page.bannerEnd} />
                    </header>
                )}
                <nav>
                    <button type="button" onClick={contact}>
                        <Building2 />
                        团队版
                    </button>
                    <div className="sf-switch">
                        {available.map((t) => (
                            <button type="button" key={t.days} aria-pressed={t.days === days} onClick={() => setPeriod(t.days)}>
                                {t.name}卡
                            </button>
                        ))}
                    </div>
                    <div>
                        <button type="button" onClick={contact}>
                            企业采购
                            <ChevronRight />
                        </button>
                        <button type="button" onClick={market}>
                            积分超市
                            <ChevronRight />
                        </button>
                    </div>
                </nav>
                {visible.length ? (
                    <div className="sf-tiers" style={{ maxWidth: 360 * visible.length, gridTemplateColumns: "repeat(" + Math.min(5, visible.length) + ", minmax(0, 1fr))" }}>
                        {visible.map((tier, i) => (
                            <Plan key={days + "-" + i} tier={tier} expanded={expanded} buy={buy} />
                        ))}
                    </div>
                ) : (
                    <div className="sf-empty">暂无上架的会员套餐</div>
                )}
                {visible.some((row) => row.plan.more) && (
                    <button type="button" className="sf-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                        {expanded ? "收起权益" : "更多权益"}
                        <ChevronDown />
                    </button>
                )}
                {page.notice && <p className="sf-notice">{page.notice}</p>}
                <Comparison rates={page.rates} tiers={visible} />
                <section className="sf-faq">
                    <h3>常见问题</h3>
                    {page.faq.map(({ question, answer }, i) => (
                        <details key={i}>
                            <summary>
                                {question}
                                <ChevronDown />
                            </summary>
                            <p>{answer}</p>
                        </details>
                    ))}
                    <button type="button" onClick={contact}>
                        联系客服
                        <ChevronRight />
                    </button>
                </section>
            </main>
        </div>
    );
}
