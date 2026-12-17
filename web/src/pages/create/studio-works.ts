import { curatedInspirations, type CreationInspiration } from "@/lib/inspirations/catalog";
export type StudioWork = CreationInspiration & { topic: string; video?: string; seconds?: string };
export const films: StudioWork[] = [
    {
        title: "夏日海岸线",
        topic: "动漫游戏",
        description: "海上列车与午后的积云",
        image: "/home-films/rail.webp",
        video: "/home-films/rail.mp4",
        mode: "video",
        ratio: "16:9",
        seconds: "6",
        prompt: "夏日海上的铁桥，朱红与米白相间的电车自左向右驶过，远方是青绿色的海面与层叠的白云。平行跟拍，近处野花快速掠过，海鸟飞向远山，手绘动画质感。",
    },
    {
        title: "最后的充电站",
        topic: "专业影视",
        description: "机械工厂里的科幻短片",
        image: "/welcome/charge/character-final.webp",
        video: "/welcome/charge/sequence.mp4",
        referenceImages: [
            { name: "机械师.webp", url: "/welcome/charge/einar.webp" },
            { name: "机器人.webp", url: "/welcome/charge/robot.webp" },
        ],
        mode: "video",
        ratio: "16:9",
        prompt: "废弃工厂里的机械师和一台等待充电的机器人。以厂房全景开场，切入机械师脸部特写，再对焦机器人的眼睛。冷绿色环境光，暖色主光，细腻的电影级写实 CG。",
    },
    {
        title: "群星落入山谷",
        topic: "动漫游戏",
        description: "流星雨与山脚下的灯火",
        image: "/home-films/night.webp",
        video: "/home-films/night.mp4",
        mode: "video",
        seconds: "6",
        ratio: "16:9",
        prompt: "蓝色暮光中的山谷，满月悬在松林上空，成群的流星拖着细长的光尾划过天空。镜头缓慢横移，远处山脚亮起暖色灯火，层层山峦产生视差。",
    },
    {
        title: "落日归航",
        topic: "生活记录",
        description: "金色湖面上的飞鸟剪影",
        image: "/home-films/dusk.webp",
        video: "/home-films/dusk.mp4",
        referenceImages: [{ name: "落日首帧.webp", url: "/home-films/dusk.webp" }],
        mode: "video",
        seconds: "6",
        ratio: "16:9",
        prompt: "群山环抱的金色湖泊，夕阳在山脊后照亮云层。鸟群穿过画面，湖上碎金随着波纹变换，前景松林缓慢横移。暖橙、酒红与深紫的层次，复古旅行海报风。",
    },
];
export const topics = ["全部", "精选画布", "专业影视", "动漫游戏", "商业广告", "生活记录", "教学教程"];
// Themes describe the intended use of a chat prompt. A prompt can belong to several.
const chatThemes: Record<string, RegExp> = {
    社媒爆款: /社媒|短视频|爆款|小红书|抖音|视频号|表情包|短剧|vlog|social media|tiktok|instagram|viral|reel/i,
    营销推广: /品牌|广告|营销|推广|海报|宣传片|campaign|poster|brand|commercial|marketing/i,
    电商种草: /开箱|好物|种草|电商|产品|商品|口红|饮料|咖啡|穿搭|product|shopping|fashion|e-commerce/i,
    企业文旅宣传: /企业|城市|街景|旅行|旅游|文旅|海岸|山谷|古镇|地标|博物馆|corporate|tourism|landmark|travel|city/i,
    生活记录: /生活|日常|纪实|家人|合影|黄昏|情侣|宠物|美食|日出|落日|vlog|daily|family|lifestyle|food|pet/i,
    音乐玩法: /音乐|乐队|舞蹈|演唱|歌手|说唱|唱片|节奏卡点|钢琴|吉他|music|dance|singing|piano|\bmv\b/i,
};
export const chatTopics = ["全部", ...Object.keys(chatThemes), "我的收藏"];
export function matchesChatTheme(item: CreationInspiration, theme: string) {
    const pattern = chatThemes[theme];
    return !pattern || pattern.test([item.title, item.description, item.category, ...(item.tags || [])].join(" "));
}
export function topicOf(item: CreationInspiration) {
    const text = [item.title, item.category, ...(item.tags || [])].join(" ");
    if (/广告|电商|产品|商品|品牌|饮料|咖啡|product|commercial|marketing|fashion/i.test(text)) return "商业广告";
    if (/教程|诊断|脚本|拆解|考据|分镜|tutorial|script|storyboard/i.test(text)) return "教学教程";
    if (/动漫|动画|漫画|绘|手作|角色|奇幻|游戏|幻想|二次元|星球|anime|cartoon|game/i.test(text)) return "动漫游戏";
    if (/生活|旅|花|日常|早餐|vlog|travel|food|pet/i.test(text)) return "生活记录";
    return "专业影视";
}
export const studioWorks: StudioWork[] = [...films, ...curatedInspirations.map((item) => ({ ...item, topic: topicOf(item) }))];
export function previewFor(item: CreationInspiration) {
    return films.find((f) => f.title === item.title && f.image === item.image)?.video;
}
export function canvasColumns(total: number) {
    return 4 - Math.min(3, Math.max(0, total));
}
