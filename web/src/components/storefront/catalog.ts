import type { TopupProduct } from "@/services/api/payments";
import type { CreditSection, StoreCard, Storefront, StoreOffer, StorePlan } from "@/services/api/storefront";

export const terms = [
    { days: 365, name: "年" },
    { days: 90, name: "季" },
    { days: 30, name: "月" },
    { days: 7, name: "周" },
];

export const sectionNames = { quick: "短期快充", long: "长期有效", blue: "蓝色专区", purple: "紫色专区", model: "专属模型卡", universal: "通用积分卡" };

export function newOffer(price = 0, credits = 0, days = 30, original = 0): StoreOffer {
    return { price, credits, days, original, productId: "" };
}

export function newCard(title = "", offer = newOffer()): StoreCard {
    return { title, offer, badge: "", detail: "", footnote: "", image: "", featured: false };
}

export function newPlan(title = "", offers = [newOffer()]): StorePlan {
    return { title, offers, subtitle: "", badge: "", ribbon: "", tone: "plain", benefits: "", more: "" };
}

export function productOffer(product: TopupProduct) {
    return { ...newOffer(0, 0, product.membershipDays ?? 0), productId: product.id };
}

export function productCards(products: TopupProduct[]): StoreCard[] {
    return products.filter((p) => p.kind === "credits").map((p) => ({ ...newCard(p.name, productOffer(p)), detail: p.description || "" }));
}
export function productPlans(products: TopupProduct[]): StorePlan[] {
    return products.filter((p) => p.kind === "membership").map((p) => ({ ...newPlan(p.name, [productOffer(p)]), subtitle: p.description || "", benefits: p.membershipGroup ? "会员用户组  " + p.membershipGroup : "" }));
}

// 没有真实商品时提供可编辑的示例。没有绑定商品 ID 的规格永远不能下单。
function sampleGroups(): CreditSection[] {
    const section = (kind: CreditSection["kind"], title: string, subtitle: string, names: string[], values: number[][], footnote: string): CreditSection => ({
        kind,
        title,
        subtitle,
        cards: values.map(([credits, price, original], index) => ({
            ...newCard(names[index % names.length], newOffer(price, credits, 0, original)),
            badge: "立省 " + (original - price).toLocaleString("zh-CN") + " 元",
            detail: kind === "quick" ? "短期项目加速" : kind === "long" ? "多模型创作" : "专属模型积分",
            featured: index >= 2,
            footnote,
        })),
    });
    const covers = ["/home-films/night.webp", "/home-films/rail.webp", "/short-drama-styles/space-opera.jpg", "/short-drama-styles/film-noir.jpg", "/home-films/dusk.webp", "/short-drama-styles/future-tech.jpg"];
    return [
        section(
            "quick",
            "短期快充",
            "即充即用，灵感不停",
            ["灵感快冲", "项目冲刺", "大片加速", "至尊专属"],
            [
                [30000, 1099, 1999],
                [55000, 1899, 3599],
                [89000, 2999, 5999],
                [200000, 6999, 12999],
            ],
            "适合短期集中创作",
        ),
        section(
            "long",
            "长期有效",
            "灵活规划，持续创作",
            ["进阶续航", "高级续航", "豪华续航", "至尊续航"],
            [
                [20000, 999, 1399],
                [52000, 1999, 3499],
                [270000, 8999, 17999],
                [610000, 19999, 40999],
            ],
            "适合长期项目",
        ),
        section(
            "blue",
            "Seedance 2.5 Flash 专属模型卡",
            "视频创作",
            ["SD 2.5 Flash"],
            [
                [30000, 1000, 2000],
                [80000, 2000, 5400],
                [125000, 3000, 8400],
                [265000, 6000, 18000],
                [450000, 10000, 30000],
            ],
            "Seedance 2.5 Flash",
        ),
        section(
            "purple",
            "MAGI-2 专属模型卡",
            "全时创作",
            ["MAGI-2 全时卡"],
            [
                [850, 33, 63],
                [30000, 1000, 1600],
                [72000, 2000, 4800],
                [112000, 3000, 7700],
                [230000, 6000, 16000],
                [800000, 20000, 57000],
                [44000, 1000, 2400],
                [440000, 6000, 32000],
            ],
            "MAGI-2",
        ),
        {
            kind: "model",
            title: "专属模型卡",
            subtitle: "按创作需求选择模型",
            cards: covers.map((image, i) => ({
                ...newCard(i < 2 ? "Seedance 2.5" : "Seedance 2.0", newOffer([499, 999, 199][i % 3], [12750, 25500, 5100][i % 3])),
                image,
                badge: "首购加赠 70%",
                detail: "含首购赠送积分",
                footnote: "视频创作专享",
            })),
        },
        {
            kind: "universal",
            title: "通用积分卡",
            subtitle: "适用于多种创作模型",
            cards: ["重度创作", "无忧创作", "轻量尝鲜", "日常创作", "项目启动", "高频创作"].map((title, i) => ({
                ...newCard(title, newOffer([5999, 14999, 499, 999, 1999, 2999][i], [180000, 450000, 11250, 22500, 45000, 67500][i])),
                featured: i < 2,
                badge: i < 2 ? "首购超值加赠" : "首购加赠 50%",
                detail: "含首购赠送积分",
                footnote: "通用积分",
            })),
        },
    ];
}

function samplePlans(): StorePlan[] {
    return ["标准版", "进阶版", "高级版", "豪华版", "至尊版"].map((title, index) => {
        const tiers = [[1500], [4600], [11700, 16300], [32800], [50500, 66000, 92000]][index];
        const annual = [569, 1199, 3899, 6699, 16999][index];
        const offers = terms.slice(0, 3).flatMap(({ days }, i) =>
            tiers.map((credits) => {
                const price = Math.round((annual * credits) / tiers[tiers.length - 1] / [1, 3.6, 10][i]);
                return newOffer(price, credits, days, Math.round(price * 1.35));
            }),
        );
        return {
            ...newPlan(title, offers),
            subtitle: ["新手尝鲜", "日常使用", "工作常用", "专业必选", "全能创作"][index],
            badge: ["", "", "多档可选", "专业创作", "高配额度"][index],
            ribbon: ["", "", "", "高频视频创作", "影视项目全流程"][index],
            tone: index === 4 ? "violet" : index === 3 ? "cyan" : "plain",
            benefits: "图像与视频创作\n多模型切换\n项目素材管理" + (index > 1 ? "\n批量创作" : "") + (index > 2 ? "\n高频生成" : ""),
            more: "画布创作\n分镜预演\n智能助手",
        };
    });
}

export function initialStorefront(products: TopupProduct[] = []): Storefront {
    const enabled = products.filter((p) => p.enabled);
    const cards = productCards(enabled);
    const plans = productPlans(enabled);
    return {
        contactTitle: "企业采购咨询",
        contactImage: "",
        contactText: "请提供公司名称、使用人数和预计创作量，联系管理员获取企业报价。",
        contactFooter: "获取更多席位和专属服务",
        promoTag: "会员权益",
        promoTitle: "探索创作会员",
        promoImage: "/home-films/night.webp",
        promoLines: "按创作频率选择套餐\n对比不同模型的生成数量\n查看积分与会员权益",
        promoAction: "查看会员方案",
        marketTitle: "积分超市 惊喜专区",
        marketEnd: "",
        groups: cards.length ? [{ kind: "universal", title: "通用积分卡", subtitle: "选择充值档位", cards }] : sampleGroups(),
        bannerTitle: "创作会员 · 让每个灵感都有开场",
        bannerText: "选择适合你的创作周期，对比套餐与模型用量",
        bannerEnd: "",
        plans: plans.length ? plans : samplePlans(),
        notice: "具体权益和有效期以结算页及账户记录为准。",
        rates: plans.length
            ? []
            : [
                  { name: "Seedance 2.5（720P）", unit: "秒", cost: 46 },
                  { name: "Seedance 2.0（720P）", unit: "秒", cost: 27 },
                  { name: "Kling 3.0（720P）", unit: "秒", cost: 8 },
                  { name: "Image Pro", unit: "张", cost: 2 },
                  { name: "General Image Pro", unit: "张", cost: 14 },
              ],
        faq: [
            { question: "在哪里查看我的积分？", answer: "点击工作台右上角的闪电余额，进入积分中心查看余额和明细。" },
            { question: "如何获得更多积分？", answer: "在积分超市选择已上架的充值商品，或在积分中心兑换有效的兑换码。" },
            { question: "如何查看会员有效期？", answer: "在积分中心的会员区域查看已开通的会员时段。" },
            { question: "支付后在哪里查看订单？", answer: "打开积分中心，进入「我的订单」查看支付状态。" },
            { question: "如何办理企业采购？", answer: "点击「企业采购」联系管理员，并说明团队人数与预计创作量。" },
        ],
    };
}

export type DisplayOffer = StoreOffer & { product?: TopupProduct };

export function displayOffer(offer: StoreOffer, products: TopupProduct[] | undefined, kind: "credits" | "membership"): DisplayOffer | null {
    if (!offer.productId) return offer;
    const product = products?.find((p) => p.enabled && p.id === offer.productId && p.kind === kind);
    if (!product) return products ? null : { ...offer, price: 0, credits: 0, original: 0 };
    return { ...offer, product, price: product.amountFen / 100, credits: product.creditsMicrocredits / 1_000_000, days: product.membershipDays ?? 0 };
}

export const numberText = (amount: number) => amount.toLocaleString("zh-CN", { maximumFractionDigits: 6 });
export const moneyText = (offer: DisplayOffer, amount = offer.price) => (offer.product?.currency === "USD" ? "$" : "¥") + numberText(amount);
export function remaining(end: string, now: number) {
    const delta = Math.ceil((Date.parse(end) - now) / 1000);
    if (!Number.isFinite(delta) || delta <= 0) return null;
    return [Math.floor(delta / 86400), Math.floor(delta / 3600) % 24, Math.floor(delta / 60) % 60, delta % 60].map((n) => String(n).padStart(2, "0"));
}
