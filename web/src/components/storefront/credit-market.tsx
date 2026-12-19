import { Box, ChartNoAxesColumn, ChevronDown, Gift, Zap } from "lucide-react";
import { useRef, useState } from "react";
import type { CreditSection, StoreCard, Storefront } from "@/services/api/storefront";
import type { TopupProduct } from "@/services/api/payments";
import { displayOffer, numberText, type DisplayOffer } from "./catalog";
import { Countdown, Price, PurchaseButton, type Purchase } from "./offer";

const navigation = [
    { title: "惊喜专区", icon: Gift },
    { title: "专属模型卡", icon: Box },
    { title: "通用积分卡", icon: Zap },
];

type Card = StoreCard & { offer: DisplayOffer };

function CreditCard({ card, buy }: { card: Card; buy: Purchase }) {
    const { offer } = card;
    return (
        <article className="sf-card" data-featured={card.featured}>
            <div className="sf-cover">
                {card.image && <img src={card.image} alt="" loading="lazy" referrerPolicy="no-referrer" />}
                <header>
                    <strong>{card.title}</strong>
                    {card.badge && <span className="sf-badge">{card.badge}</span>}
                </header>
                <b className="sf-credits">
                    <Zap fill="currentColor" />
                    {offer.productId && !offer.product ? "积分套餐" : numberText(offer.credits)}
                </b>
                <p>{card.detail}</p>
            </div>
            <Price offer={offer} />
            <PurchaseButton offer={offer} buy={buy} />
            {card.footnote && <small>{card.footnote}</small>}
        </article>
    );
}

function AmountPicker({ cards, buy }: { cards: Card[]; buy: Purchase }) {
    const live = cards.some((c) => c.offer.productId);
    const sorted = cards.filter((c) => (live ? c.offer.product?.canPurchase : true)).sort((a, b) => a.offer.credits - b.offer.credits);
    const [index, setIndex] = useState(0);
    if (sorted.length < 2) return null;
    const selected = Math.min(index, sorted.length - 1);
    const { offer } = sorted[selected];
    return (
        <article className="sf-card sf-range">
            <header>
                <strong>自选充值档位</strong>
            </header>
            <b className="sf-credits">
                <Zap fill="currentColor" />
                {numberText(offer.credits)}
            </b>
            <input type="range" aria-label="充值积分档位" aria-valuetext={numberText(offer.credits) + " 积分"} min={0} max={sorted.length - 1} value={selected} onChange={(event) => setIndex(Number(event.target.value))} />
            <div>
                <span>{numberText(sorted[0].offer.credits)} 积分</span>
                <span>{numberText(sorted[sorted.length - 1].offer.credits)} 积分</span>
            </div>
            <footer>
                <Price offer={offer} />
                <PurchaseButton offer={offer} buy={buy} />
            </footer>
        </article>
    );
}

function CreditGroup({ group, cards, buy }: { group: CreditSection; cards: Card[]; buy: Purchase }) {
    const [expanded, setExpanded] = useState(false);
    const special = group.kind === "blue" || group.kind === "purple";
    const limit = special ? 4 : 8;
    return (
        <div className={"sf-group sf-" + group.kind}>
            <div className="sf-group-body">
                <header>
                    <h3>
                        {special && <ChartNoAxesColumn />}
                        {group.title}
                    </h3>
                    <span>{group.subtitle}</span>
                </header>
                <div className="sf-grid">
                    {(expanded ? cards : cards.slice(0, limit)).map((card, i) => (
                        <CreditCard card={card} key={i} buy={buy} />
                    ))}
                    {group.kind === "universal" && <AmountPicker cards={cards} buy={buy} />}
                </div>
            </div>
            {cards.length > limit && (
                <button type="button" className="sf-more" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
                    {expanded ? "收起" : "查看更多"}
                    <ChevronDown />
                </button>
            )}
        </div>
    );
}

export function CreditMarket({ page, products, buy }: { page: Storefront; products?: TopupProduct[]; buy: Purchase }) {
    const scrollRef = useRef<HTMLDivElement>(null);
    const [active, setActive] = useState(0);
    const groups = page.groups
        .map((group) => ({
            group,
            section: group.kind === "model" ? 1 : group.kind === "universal" ? 2 : 0,
            cards: group.cards.flatMap((card) => {
                const offer = displayOffer(card.offer, products, "credits");
                return offer ? [{ ...card, offer }] : [];
            }),
        }))
        .filter((item) => item.cards.length);
    const sections = navigation.map((item, index) => ({ ...item, index, rows: groups.filter((g) => g.section === index) })).filter((s) => s.rows.length);

    function trackSection() {
        const el = scrollRef.current;
        if (!el) return;
        const nodes = Array.from(el.querySelectorAll<HTMLElement>("section[data-section]"));
        const current = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2 ? nodes.at(-1) : nodes.filter((n) => n.getBoundingClientRect().top <= el.clientHeight * 0.34).at(-1);
        setActive(Number(current?.dataset.section ?? sections[0]?.index ?? 0));
    }
    function go(index: number) {
        const target = scrollRef.current?.querySelector<HTMLElement>('section[data-section="' + index + '"]');
        if (!target) return;
        target.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
        setActive(index);
    }
    const current = sections.some((s) => s.index === active) ? active : sections[0]?.index;
    return (
        <div className="sf-scroll sf-market" onScroll={trackSection} ref={scrollRef}>
            <nav aria-label="积分超市分区">
                <div className="sf-switch">
                    {sections.map(({ title, icon: Icon, index }) => (
                        <button type="button" key={index} aria-pressed={current === index} onClick={() => go(index)}>
                            <Icon />
                            {title}
                        </button>
                    ))}
                </div>
            </nav>
            <main>
                {!sections.length && <div className="sf-empty">暂无上架的积分卡</div>}
                {sections.map(({ index, rows }, i) => (
                    <section key={index} data-section={index}>
                        {i === 0 && (
                            <div className="sf-market-heading">
                                <h2>{page.marketTitle}</h2>
                                <Countdown end={page.marketEnd} />
                            </div>
                        )}
                        {rows.map(({ group, cards }, j) => (
                            <CreditGroup key={j} group={group} cards={cards} buy={buy} />
                        ))}
                    </section>
                ))}
            </main>
        </div>
    );
}
