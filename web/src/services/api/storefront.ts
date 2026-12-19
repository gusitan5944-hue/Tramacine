import { http } from "./request";

export type Storefront = {
    contactTitle: string;
    contactImage: string;
    contactText: string;
    contactFooter: string;
    promoTag: string;
    promoTitle: string;
    promoImage: string;
    promoLines: string;
    promoAction: string;
    marketTitle: string;
    marketEnd: string;
    groups: CreditSection[];
    bannerTitle: string;
    bannerText: string;
    bannerEnd: string;
    plans: StorePlan[];
    notice: string;
    rates: StoreRate[];
    faq: StoreQuestion[];
};

export type CreditSection = {
    kind: "quick" | "long" | "blue" | "purple" | "model" | "universal";
    title: string;
    subtitle: string;
    cards: StoreCard[];
};

export type StoreCard = {
    title: string;
    badge: string;
    detail: string;
    footnote: string;
    image: string;
    featured: boolean;
    offer: StoreOffer;
};

export type StoreOffer = {
    productId: string;
    price: number;
    original: number;
    credits: number;
    days: number;
};

export type StorePlan = {
    title: string;
    subtitle: string;
    tone: "plain" | "cyan" | "violet";
    ribbon: string;
    badge: string;
    benefits: string;
    more: string;
    offers: StoreOffer[];
};

export type StoreRate = {
    name: string;
    unit: "秒" | "张";
    cost: number;
};

export type StoreQuestion = {
    question: string;
    answer: string;
};

export const storefrontKey = ["public-storefront"] as const;
export function getStorefront() {
    return http.get<{ page: Storefront | null }>("/public/storefront");
}
export function saveStorefront(page: Storefront) {
    return http.put<{ page: Storefront }>("/admin/payments/storefront", page);
}
