import { useQuery } from "@tanstack/react-query";
import { Popover, Spin } from "antd";
import { Building2, CirclePlus, Gem, Sparkles, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router";
import { FeedbackModal } from "@/components/feedback/feedback-modal";
import { AppModal } from "@/components/ui/product/app-modal";
import { useAuthEntry } from "@/hooks/use-auth-entry";
import { useUserFeedbackEnabled } from "@/lib/plugins/builtin/user-feedback";
import { openWorkspaceWallet } from "@/lib/workspace-wallet";
import { listTopupProducts, type TopupProduct } from "@/services/api/payments";
import { getStorefront, storefrontKey, type Storefront } from "@/services/api/storefront";
import { useUserStore } from "@/stores/use-user-store";
import { initialStorefront, type DisplayOffer } from "./catalog";
import { CreditMarket } from "./credit-market";
import { MemberPlans } from "./member-plans";
import "./storefront.css";

export type ShopView = "contact" | "credits" | "membership";
const sample = initialStorefront();

export function StorefrontButtons({ enabled, compact }: { enabled: boolean; compact: boolean }) {
    const [view, setView] = useState<ShopView | null>(null);
    const [hover, setHover] = useState(false);
    const config = useQuery({ queryKey: storefrontKey, queryFn: getStorefront, staleTime: 30000 });
    const userId = useUserStore((s) => s.user?.id);
    const products = useQuery({ queryKey: ["storefront-products", userId], queryFn: listTopupProducts, enabled: !!userId && !!view && view !== "contact", retry: 1 });
    const items = userId ? products.data?.products : undefined;
    const page = config.data?.page ?? (items ? initialStorefront(items) : sample);
    function show(next: ShopView) {
        setHover(false);
        setView(next);
        if (config.isStale) void config.refetch();
    }
    const memberButton = (
        <button type="button" className="studio-shop" aria-label="开通会员" aria-haspopup="dialog" onClick={() => show("membership")}>
            <Gem />
            开通会员{page.promoTag && <span className="sf-tag">{page.promoTag}</span>}
        </button>
    );
    const failed = config.isError || (!!userId && view !== "contact" && products.isError);
    const busy = config.isPending || (!!userId && view !== "contact" && products.isPending);
    return (
        <>
            <button type="button" aria-label="企业采购" aria-haspopup="dialog" onClick={() => show("contact")}>
                <Building2 />
                {!compact && "企业采购"}
            </button>
            {enabled && (
                <>
                    <button type="button" aria-label="积分超市" aria-haspopup="dialog" className="studio-shop" onClick={() => show("credits")}>
                        <CirclePlus />
                        {!compact && "积分超市"}
                    </button>
                    {compact || !page.promoTitle ? (
                        memberButton
                    ) : (
                        <Popover
                            placement="bottom"
                            trigger={["hover", "focus"]}
                            open={hover && !view}
                            onOpenChange={setHover}
                            arrow={false}
                            styles={{ container: { padding: 0, background: "transparent" } }}
                            content={
                                <div className="sf-promo">
                                    <header>
                                        {page.promoImage && <img alt="" src={page.promoImage} referrerPolicy="no-referrer" />}
                                        <Gem />
                                        <strong>{page.promoTitle}</strong>
                                    </header>
                                    {page.promoLines
                                        .split("\n")
                                        .filter(Boolean)
                                        .map((line, i) => (
                                            <p key={i}>
                                                <Sparkles />
                                                {line}
                                            </p>
                                        ))}
                                    <button type="button" className="sf-buy" onClick={() => show("membership")}>
                                        {page.promoAction || "查看会员方案"}
                                    </button>
                                </div>
                            }
                        >
                            {memberButton}
                        </Popover>
                    )}
                </>
            )}
            {view &&
                (failed || busy ? (
                    <AppModal open centered footer={null} width={340} onCancel={() => setView(null)}>
                        {failed ? (
                            <div role="alert">
                                商城加载失败。
                                <button
                                    type="button"
                                    onClick={() => {
                                        void config.refetch();
                                        if (userId && view !== "contact") void products.refetch();
                                    }}
                                >
                                    重试
                                </button>
                            </div>
                        ) : (
                            <Spin />
                        )}
                    </AppModal>
                ) : (
                    <StorefrontWindow page={page} initial={view} products={items} onClose={() => setView(null)} />
                ))}
        </>
    );
}

function Contact({ page, close, children }: { page: Storefront; close: () => void; children: ReactNode }) {
    const [broken, setBroken] = useState(false);
    const qr = !!page.contactImage && !broken;
    return (
        <AppModal flush open centered footer={null} width={310} onCancel={close} rootClassName="sf-contact-modal" closable={false}>
            <div className="sf-contact">
                <button className="sf-close" type="button" aria-label="关闭企业采购" onClick={close}>
                    <X />
                </button>
                <h2>{page.contactTitle || "企业采购"}</h2>
                {qr ? <img src={page.contactImage} referrerPolicy="no-referrer" alt="企业采购联系二维码" onError={() => setBroken(true)} /> : <Building2 className="sf-company" />}
                {page.contactText && <p>{page.contactText}</p>}
                {!qr && children}
                {page.contactFooter && <footer>{page.contactFooter}</footer>}
            </div>
        </AppModal>
    );
}

export function StorefrontWindow({ page, initial, products, onClose, preview = false }: { page: Storefront; initial: ShopView; products?: TopupProduct[]; onClose: () => void; preview?: boolean }) {
    const [view, setView] = useState(initial);
    const [contact, setContact] = useState(initial === "contact");
    const [feedback, setFeedback] = useState(false);
    const { openAuth } = useAuthEntry();
    const feedbackEnabled = useUserFeedbackEnabled();
    const user = useUserStore((s) => s.user);
    const teamsEnabled = useUserStore((s) => s.features.teamsEnabled);
    const showContact = () => setContact(true);
    const hideContact = () => (view === "contact" ? onClose() : setContact(false));
    function login() {
        onClose();
        openAuth({ preferDialog: true });
    }
    function buy(offer: DisplayOffer) {
        if (preview || !offer.productId) return showContact();
        if (!user) return login();
        if (!offer.product?.canPurchase) return;
        onClose();
        openWorkspaceWallet({ tab: "topup", category: offer.product.kind, productId: offer.product.id });
    }
    return (
        <>
            {view !== "contact" && (
                <AppModal flush open footer={null} closable={false} width="100%" rootClassName="sf-modal" onCancel={onClose} keyboard={!contact && !feedback}>
                    <button type="button" aria-label="关闭商城" className="sf-close" onClick={onClose}>
                        <X />
                    </button>
                    {view === "credits" ? <CreditMarket page={page} products={products} buy={buy} /> : <MemberPlans page={page} products={products} buy={buy} contact={showContact} market={() => setView("credits")} />}
                </AppModal>
            )}
            {contact && !feedback && (
                <Contact page={page} close={hideContact}>
                    {!preview && (
                        <div className="sf-contact-actions">
                            {user && teamsEnabled && (
                                <Link to="/teams" onClick={onClose}>
                                    公司与团队
                                </Link>
                            )}
                            {!user ? (
                                <button type="button" className="sf-buy" onClick={login}>
                                    登录
                                </button>
                            ) : (
                                feedbackEnabled && (
                                    <button type="button" className="sf-buy" onClick={() => setFeedback(true)}>
                                        联系管理员
                                    </button>
                                )
                            )}
                        </div>
                    )}
                </Contact>
            )}
            {feedback && (
                <FeedbackModal
                    open
                    onClose={() => {
                        setFeedback(false);
                        hideContact();
                    }}
                />
            )}
        </>
    );
}
