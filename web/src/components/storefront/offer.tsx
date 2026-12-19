import { useEffect, useState } from "react";
import { moneyText, remaining, type DisplayOffer } from "./catalog";

export type Purchase = (offer: DisplayOffer) => void;

export function Countdown({ end }: { end: string }) {
    const [now, setNow] = useState(Date.now);
    useEffect(() => {
        if (!remaining(end, Date.now())) return;
        const id = window.setInterval(() => {
            const time = Date.now();
            setNow(time);
            if (!remaining(end, time)) window.clearInterval(id);
        }, 1000);
        return () => window.clearInterval(id);
    }, [end]);
    const values = remaining(end, now);
    if (!values) return null;
    return (
        <div className="sf-countdown" aria-label="活动剩余时间">
            {values.map((value, i) => (
                <span key={i}>
                    <b>{value}</b>
                    {"天时分秒"[i]}
                </span>
            ))}
        </div>
    );
}

export function Price({ offer, suffix = "" }: { offer: DisplayOffer; suffix?: string }) {
    if (offer.productId && !offer.product) return <strong className="sf-price">登录查看价格</strong>;
    return (
        <div className="sf-price">
            <strong>{moneyText(offer)}</strong>
            {suffix && <span>{suffix}</span>}
            {offer.original > offer.price && <del>{moneyText(offer, offer.original)}</del>}
        </div>
    );
}

export function PurchaseButton({ offer, buy, member = false }: { offer: DisplayOffer; buy: Purchase; member?: boolean }) {
    const product = offer.product;
    let label = member ? "立即开通" : "立即购买";
    if (!offer.productId) label = "示例 · 咨询" + (member ? "开通" : "购买");
    else if (!product) label = "登录后查看";
    else if (!product.canPurchase) label = product.saleStatus === "upcoming" ? "即将开售" : product.saleStatus === "sold_out" ? "已售罄" : "暂不可购买";
    return (
        <button type="button" className="sf-buy" disabled={!!product && !product.canPurchase} onClick={() => buy(offer)}>
            {label}
        </button>
    );
}
