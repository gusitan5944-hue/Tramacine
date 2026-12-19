import { useQuery, useQueryClient } from "@tanstack/react-query";
import { App, Button, Input, InputNumber, Popconfirm, Select, Spin, Switch, Tabs } from "antd";
import { ArrowDown, ArrowUp, Plus, Trash2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { initialStorefront, newCard, newOffer, newPlan, productCards, productOffer, productPlans, sectionNames, terms } from "@/components/storefront/catalog";
import { StorefrontWindow, type ShopView } from "@/components/storefront/storefront";
import { formatPaymentAmount, type TopupProduct } from "@/services/api/payments";
import { getStorefront, saveStorefront, storefrontKey, type CreditSection, type Storefront, type StoreOffer } from "@/services/api/storefront";
import "./storefront-editor.css";

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <label className="store-field">
            <span>{label}</span>
            {children}
        </label>
    );
}
function Copy({ label, value, change, multi = false }: { label: string; value: string; change: (v: string) => void; multi?: boolean }) {
    return <Field label={label}>{multi ? <Input.TextArea rows={3} maxLength={1800} value={value} onChange={(e) => change(e.target.value)} /> : <Input maxLength={140} value={value} onChange={(e) => change(e.target.value)} />}</Field>;
}
function Amount({ label, value, change }: { label: string; value: number; change: (v: number) => void }) {
    return (
        <Field label={label}>
            <InputNumber min={0} precision={6} value={value} onChange={(v) => change(v ?? 0)} />
        </Field>
    );
}
function Deadline({ value, change }: { value: string; change: (v: string) => void }) {
    const date = new Date(value);
    return (
        <Field label="倒计时截止时间（本地时间，留空隐藏）">
            <Input type="datetime-local" value={value ? new Date(date.getTime() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : ""} onChange={(e) => change(e.target.value ? new Date(e.target.value).toISOString() : "")} />
        </Field>
    );
}

function ImageField({ label, value, change }: { label: string; value: string; change: (v: string) => void }) {
    const { message } = App.useApp();
    function upload(file?: File) {
        if (!file) return;
        if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 256 * 1024) {
            message.error("请使用不超过 256 KB 的 PNG、JPG 或 WebP 图片");
            return;
        }
        const reader = new FileReader();
        reader.onload = () => change(String(reader.result));
        reader.onerror = () => message.error("图片读取失败");
        reader.readAsDataURL(file);
    }
    return (
        <div className="store-image">
            {value && <img alt={label} src={value} referrerPolicy="no-referrer" />}
            <Field label={label}>
                <Input placeholder={value.startsWith("data:") ? "已上传图片" : "HTTPS 图片地址或站内路径"} value={value.startsWith("data:") ? "" : value} onChange={(e) => change(e.target.value)} />
            </Field>
            <label className="store-upload">
                选择图片
                <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={(e) => {
                        upload(e.target.files?.[0]);
                        e.target.value = "";
                    }}
                />
            </label>
            {value && <Button onClick={() => change("")}>移除</Button>}
        </div>
    );
}

function Rows<T>({ items, change, create, label, title, children }: { items: T[]; change: (list: T[]) => void; create: () => T; label: string; title: (item: T) => string; children: (item: T, update: (patch: Partial<T>) => void) => ReactNode }) {
    const [open, setOpen] = useState<number | null>(null);
    function move(i: number, to: number) {
        const next = [...items];
        next.splice(to, 0, ...next.splice(i, 1));
        change(next);
        if (open === i) setOpen(to);
        else if (open === to) setOpen(i);
    }
    return (
        <div className="store-rows">
            {items.map((item, i) => (
                <div key={i} className="store-row">
                    <div className="store-row-bar">
                        <button type="button" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>
                            {open === i ? "▾" : "▸"} {i + 1}. {title(item) || "未命名" + label}
                        </button>
                        <Button type="text" size="small" aria-label="上移" disabled={!i} onClick={() => move(i, i - 1)} icon={<ArrowUp size={15} />} />
                        <Button type="text" size="small" aria-label="下移" disabled={i === items.length - 1} onClick={() => move(i, i + 1)} icon={<ArrowDown size={15} />} />
                        <Popconfirm
                            title={"移除这项" + label + "？"}
                            onConfirm={() => {
                                change(items.filter((_, j) => j !== i));
                                setOpen(null);
                            }}
                        >
                            <Button type="text" danger size="small" aria-label="移除" icon={<Trash2 size={15} />} />
                        </Popconfirm>
                    </div>
                    {open === i && <div className="store-row-content">{children(item, (patch) => change(items.map((item, j) => (i === j ? { ...item, ...patch } : item))))}</div>}
                </div>
            ))}
            <Button
                icon={<Plus size={15} />}
                onClick={() => {
                    change([...items, create()]);
                    setOpen(items.length);
                }}
            >
                添加{label}
            </Button>
        </div>
    );
}

function OfferEditor({ offer, products, change, member = false }: { offer: StoreOffer; products: TopupProduct[]; change: (offer: StoreOffer) => void; member?: boolean }) {
    const options = products.filter((p) => p.kind === (member ? "membership" : "credits"));
    const update = (patch: Partial<StoreOffer>) => change({ ...offer, ...patch });
    return (
        <div className="store-fields">
            <Field label={member ? "关联会员卡" : "关联充值商品"}>
                <Select
                    value={offer.productId}
                    onChange={(id) => {
                        const item = options.find((p) => p.id === id);
                        change(item ? productOffer(item) : newOffer());
                    }}
                    options={[
                        { label: "仅展示示例，不能下单", value: "" },
                        ...options.map((p) => ({ label: p.name + (member ? " · " + p.membershipDays + " 天" : "") + " · " + formatPaymentAmount(p.amountFen, p.currency) + (p.enabled ? "" : "（已下架）"), value: p.id })),
                    ]}
                />
            </Field>
            {!offer.productId && (
                <>
                    {member && (
                        <Field label="会员周期">
                            <Select value={offer.days} onChange={(days) => update({ days })} options={terms.map((t) => ({ label: t.name + "卡", value: t.days }))} />
                        </Field>
                    )}
                    <Amount label="示例价格（元）" value={offer.price} change={(price) => update({ price })} />
                    <Amount label={member ? "示例每月积分" : "示例积分"} value={offer.credits} change={(credits) => update({ credits })} />
                </>
            )}
            <Amount label="划线价（0 隐藏）" value={offer.original} change={(original) => update({ original })} />
        </div>
    );
}

export function StorefrontEditor({ products, loading }: { products: TopupProduct[]; loading: boolean }) {
    const { message } = App.useApp();
    const client = useQueryClient();
    const config = useQuery({ queryKey: storefrontKey, queryFn: getStorefront, staleTime: 30000 });
    const [draft, setDraft] = useState<Storefront | null>(null);
    const [busy, setBusy] = useState(false);
    const [preview, setPreview] = useState<ShopView | null>(null);
    if (config.isError) return <Button onClick={() => void config.refetch()}>加载商城失败，重试</Button>;
    if (config.isPending || loading) return <Spin />;
    const page = draft ?? config.data.page ?? initialStorefront(products);
    const update = (patch: Partial<Storefront>) => setDraft({ ...page, ...patch });
    async function save() {
        setBusy(true);
        try {
            const result = await saveStorefront(page);
            client.setQueryData(storefrontKey, result);
            setDraft(null);
            message.success("商城页面已保存");
        } catch (err) {
            message.error(err instanceof Error ? err.message : "商城保存失败");
        } finally {
            setBusy(false);
        }
    }
    const contact = (
        <>
            <h3>企业采购弹窗</h3>
            <div className="store-fields">
                <Copy label="弹窗标题" value={page.contactTitle} change={(contactTitle) => update({ contactTitle })} />
                <Copy label="底部提示" value={page.contactFooter} change={(contactFooter) => update({ contactFooter })} />
                <Copy label="联系说明" multi value={page.contactText} change={(contactText) => update({ contactText })} />
            </div>
            <ImageField label="销售二维码" value={page.contactImage} change={(contactImage) => update({ contactImage })} />
            <h3>开通会员悬停卡片</h3>
            <div className="store-fields">
                <Copy label="按钮角标" value={page.promoTag} change={(promoTag) => update({ promoTag })} />
                <Copy label="标题（留空关闭悬停卡片）" value={page.promoTitle} change={(promoTitle) => update({ promoTitle })} />
                <Copy label="行动按钮" value={page.promoAction} change={(promoAction) => update({ promoAction })} />
                <Copy label="活动亮点（每行一条）" multi value={page.promoLines} change={(promoLines) => update({ promoLines })} />
            </div>
            <ImageField label="活动封面" value={page.promoImage} change={(promoImage) => update({ promoImage })} />
        </>
    );
    const credits = (
        <>
            <div className="store-fields">
                <Copy label="页面标题" value={page.marketTitle} change={(marketTitle) => update({ marketTitle })} />
                <Deadline value={page.marketEnd} change={(marketEnd) => update({ marketEnd })} />
            </div>
            <h3>积分分区</h3>
            <p>前四种样式归入惊喜专区。分区按顶部导航分类，组内按下方顺序展示。通用积分卡满两个档位时显示滑杆。</p>
            <Rows<CreditSection> items={page.groups} change={(groups) => update({ groups })} create={() => ({ kind: "quick", title: "新分区", subtitle: "", cards: [] })} label="分区" title={(g) => g.title + " · " + g.cards.length + " 张卡"}>
                {(group, setGroup) => (
                    <>
                        <div className="store-fields">
                            <Field label="版式">
                                <Select value={group.kind} options={Object.entries(sectionNames).map(([value, label]) => ({ value, label }))} onChange={(kind) => setGroup({ kind })} />
                            </Field>
                            <Copy label="分区名称" value={group.title} change={(title) => setGroup({ title })} />
                            <Copy label="副标题" value={group.subtitle} change={(subtitle) => setGroup({ subtitle })} />
                        </div>
                        <Rows items={group.cards} change={(cards) => setGroup({ cards })} create={() => newCard("新积分卡")} label="积分卡" title={(c) => c.title + (c.offer.productId ? "" : " · 示例")}>
                            {(card, setCard) => (
                                <>
                                    <div className="store-fields">
                                        <Copy label="卡片名称" value={card.title} change={(title) => setCard({ title })} />
                                        <Copy label="角标" value={card.badge} change={(badge) => setCard({ badge })} />
                                        <Field label="重点推荐">
                                            <Switch checked={card.featured} onChange={(featured) => setCard({ featured })} />
                                        </Field>
                                        <Copy label="权益说明" value={card.detail} change={(detail) => setCard({ detail })} />
                                        <Copy label="底部说明" value={card.footnote} change={(footnote) => setCard({ footnote })} />
                                    </div>
                                    {group.kind === "model" && <ImageField label="卡片封面" value={card.image} change={(image) => setCard({ image })} />}
                                    <OfferEditor offer={card.offer} change={(offer) => setCard({ offer })} products={products} />
                                </>
                            )}
                        </Rows>
                    </>
                )}
            </Rows>
            <Popconfirm title="用已上架的积分商品替换当前积分分区？保存后生效。" onConfirm={() => update({ groups: [{ kind: "universal", title: "通用积分卡", subtitle: "选择充值档位", cards: productCards(products.filter((p) => p.enabled)) }] })}>
                <Button>从上架商品重新生成</Button>
            </Popconfirm>
        </>
    );
    const membership = (
        <>
            <div className="store-fields">
                <Copy label="横幅标题（留空隐藏）" value={page.bannerTitle} change={(bannerTitle) => update({ bannerTitle })} />
                <Copy label="横幅副标题" value={page.bannerText} change={(bannerText) => update({ bannerText })} />
                <Deadline value={page.bannerEnd} change={(bannerEnd) => update({ bannerEnd })} />
                <Copy label="套餐下方说明" multi value={page.notice} change={(notice) => update({ notice })} />
            </div>
            <h3>会员套餐</h3>
            <p>先到「会员卡」添加各周期的档位并开放销售，再在下方关联对应会员卡。一个套餐可以有多个周期，同周期的多个规格会在卡片内切换。</p>
            <Rows items={page.plans} change={(plans) => update({ plans })} create={() => newPlan("新套餐")} label="套餐" title={(p) => p.title + " · " + p.offers.length + " 个规格"}>
                {(plan, setPlan) => (
                    <>
                        <div className="store-fields">
                            <Copy label="名称" value={plan.title} change={(title) => setPlan({ title })} />
                            <Copy label="副标题" value={plan.subtitle} change={(subtitle) => setPlan({ subtitle })} />
                            <Field label="配色">
                                <Select
                                    value={plan.tone}
                                    onChange={(tone) => setPlan({ tone })}
                                    options={[
                                        { value: "plain", label: "炭黑" },
                                        { value: "cyan", label: "青色" },
                                        { value: "violet", label: "紫色" },
                                    ]}
                                />
                            </Field>
                            <Copy label="顶部推荐语" value={plan.ribbon} change={(ribbon) => setPlan({ ribbon })} />
                            <Copy label="角标" value={plan.badge} change={(badge) => setPlan({ badge })} />
                            <Copy label="权益（每行一项）" multi value={plan.benefits} change={(benefits) => setPlan({ benefits })} />
                            <Copy label="展开后显示的权益" multi value={plan.more} change={(more) => setPlan({ more })} />
                        </div>
                        <Rows
                            items={plan.offers}
                            change={(offers) => setPlan({ offers })}
                            create={() => newOffer()}
                            label="规格"
                            title={(o) => (o.productId ? products.find((p) => p.id === o.productId)?.name || "商品不可用" : o.days + " 天 · " + o.credits + " 积分 · 示例")}
                        >
                            {(offer, setOffer) => <OfferEditor member offer={offer} change={setOffer} products={products} />}
                        </Rows>
                    </>
                )}
            </Rows>
            <Popconfirm title="用已上架的会员卡替换当前套餐？保存后生效。" onConfirm={() => update({ plans: productPlans(products.filter((p) => p.enabled)) })}>
                <Button>从上架会员卡重新生成</Button>
            </Popconfirm>
        </>
    );
    const comparison = (
        <>
            <h3>模型生成数量对比</h3>
            <p>使用套餐积分除以单位消耗，向下取整。仅用于展示估算，不改变实际计费。</p>
            <Rows items={page.rates} change={(rates) => update({ rates })} create={() => ({ name: "", unit: "秒" as const, cost: 1 })} label="模型" title={(r) => r.name}>
                {(rate, setRate) => (
                    <div className="store-fields">
                        <Copy label="模型与参数" value={rate.name} change={(name) => setRate({ name })} />
                        <Field label="单位">
                            <Select
                                value={rate.unit}
                                onChange={(unit) => setRate({ unit })}
                                options={[
                                    { value: "秒", label: "视频（秒）" },
                                    { value: "张", label: "图片（张）" },
                                ]}
                            />
                        </Field>
                        <Amount label="单位消耗积分" value={rate.cost} change={(cost) => setRate({ cost })} />
                    </div>
                )}
            </Rows>
            <h3>常见问题</h3>
            <Rows items={page.faq} change={(faq) => update({ faq })} create={() => ({ question: "", answer: "" })} label="问题" title={(f) => f.question}>
                {(item, setItem) => (
                    <>
                        <Copy label="问题" value={item.question} change={(question) => setItem({ question })} />
                        <Copy label="解答" multi value={item.answer} change={(answer) => setItem({ answer })} />
                    </>
                )}
            </Rows>
        </>
    );
    return (
        <div className="store-editor">
            <div className="store-toolbar">
                <Button onClick={() => setPreview("contact")}>预览企业采购</Button>
                <Button onClick={() => setPreview("credits")}>预览积分超市</Button>
                <Button onClick={() => setPreview("membership")}>预览会员页</Button>
                <Popconfirm title="放弃未保存的编辑？" onConfirm={() => setDraft(null)}>
                    <Button disabled={!draft || busy}>撤销修改</Button>
                </Popconfirm>
                <Button type="primary" loading={busy} onClick={save}>
                    保存商城页面
                </Button>
            </div>
            <p>保存后页面内容公开可见。绑定真实商品后售价、积分和周期跟随商品，示例只供展示。单张上传图片限 256 KB，全部配置限 1 MB。</p>
            <Spin spinning={busy}>
                <Tabs
                    items={[
                        { key: "contact", label: "企业采购与悬停卡片", children: contact },
                        { key: "credits", label: "积分超市", children: credits },
                        { key: "membership", label: "开通会员", children: membership },
                        { key: "comparison", label: "用量对比与常见问题", children: comparison },
                    ]}
                />
            </Spin>
            {preview && <StorefrontWindow preview initial={preview} page={page} products={products} onClose={() => setPreview(null)} />}
        </div>
    );
}
