import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { App } from "antd";
import { discoverPreviewQuery } from "../discover/discover-video";
import { useInfiniteQuery } from "@tanstack/react-query";
import { useNavigate } from "react-router";
import { ArrowUpRight, Copy, Heart, LayoutGrid, Search, SquarePlay } from "lucide-react";
import { AppModal } from "@/components/ui/product/app-modal";
import { useAuthEntry } from "@/hooks/use-auth-entry";
import { getActiveUserScope } from "@/lib/user-scope";
import { useUserStore } from "@/stores/use-user-store";
import { useCanvasStore } from "@/stores/canvas/use-canvas-store";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { listPublicDiscoverCanvases, type DiscoverCanvasItem } from "@/services/api/discover";
import { studioWorks, topics, type StudioWork } from "./studio-works";
import { HoverFilm } from "./hover-film";
import { useInspirationStore } from "@/stores/use-inspiration-store";
import { catalogIdOf } from "@/lib/inspirations/catalog";
const PublicPreview = lazy(() => import("../discover/discover-preview-modal").then((m) => ({ default: m.DiscoverPreviewModal })));

function StarterDetail({ item, close }: { item: StudioWork; close: () => void }) {
    const { message } = App.useApp();
    const { openAuth } = useAuthEntry();
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);
    const [process, setProcess] = useState(false);
    const copy = async () => {
        if (!useUserStore.getState().user) return openAuth({ preferDialog: true });
        if (busy) return;
        const scope = getActiveUserScope();
        setBusy(true);
        try {
            const [{ createStudioTemplate }, { saveRemoteUserDataNow }] = await Promise.all([import("./studio-template"), import("@/services/user-data-sync")]);
            if (scope !== getActiveUserScope()) return;
            const id = useCanvasStore.getState().importProject(createStudioTemplate(item, window.innerWidth));
            try {
                await saveRemoteUserDataNow(id);
            } catch {
                if (getActiveUserScope() === scope) message.warning("副本已保留在本地，云端同步未完成");
            }
            if (scope === getActiveUserScope()) navigate("/canvas/" + id);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "创建画布失败");
        } finally {
            setBusy(false);
        }
    };
    return (
        <AppModal open onCancel={close} footer={null} title={null} flush width="min(1060px,94vw)">
            <div className="studio-detail">
                <div className="studio-viewer">{item.video ? <video src={item.video} autoPlay muted controls playsInline loop poster={item.image} /> : <img src={item.image} alt={item.title} />}</div>
                <div className="studio-info">
                    <small>影策创作组　/　{item.topic}</small>
                    <h2>{item.title}</h2>
                    <p>{item.description}</p>
                    <button type="button" aria-expanded={process} onClick={() => setProcess(!process)}>
                        查看创作过程 <ArrowUpRight />
                    </button>
                    {process && (
                        <div className="studio-steps">
                            镜头描述 → {item.mode === "video" ? "视频" : item.mode === "image" ? "图片" : "文本"}生成<p>{item.prompt}</p>
                            <button
                                onClick={() =>
                                    void navigator.clipboard.writeText(item.prompt).then(
                                        () => message.success("已复制提示词"),
                                        () => message.error("请手动选择提示词"),
                                    )
                                }
                            >
                                <Copy />
                                复制提示词
                            </button>
                        </div>
                    )}
                    <small>复制示例工作流和提示词，进入画布后可自由调整。</small>
                    <button type="button" className="studio-primary" disabled={busy} onClick={() => void copy()}>
                        <Copy />
                        {busy ? "正在创建副本…" : "一键复制画布"}
                    </button>
                </div>
            </div>
        </AppModal>
    );
}
export default function StudioFeatured({ published }: { published: boolean }) {
    const [tab, setTab] = useState("全部");
    const [search, setSearch] = useState("");
    const [work, setWork] = useState<StudioWork>();
    const [project, setProject] = useState<DiscoverCanvasItem | null>(null);
    const user = useUserStore((s) => s.user?.id);
    const favorites = useInspirationStore((s) => s.favorites);
    const toggle = useInspirationStore((s) => s.toggleFavorite);
    const keyword = useDebouncedValue(search.trim(), 240);
    const category = tab === "全部" || tab === "精选画布" ? "all" : tab;
    const query = useInfiniteQuery({
        queryKey: ["studio-published", user, category, keyword],
        enabled: published,
        initialPageParam: 1,
        queryFn: ({ pageParam, signal }) => listPublicDiscoverCanvases({ page: pageParam, pageSize: 20, q: keyword, category, sort: "recommend" }, signal),
        getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    });
    const next = useRef<HTMLButtonElement>(null);
    useEffect(() => {
        if (!next.current || !query.hasNextPage || query.isFetching || query.isError) return;
        const io = new IntersectionObserver(
            ([entry]) => {
                if (entry.isIntersecting) void query.fetchNextPage();
            },
            { rootMargin: "220px" },
        );
        io.observe(next.current);
        return () => io.disconnect();
    }, [query.hasNextPage, query.isFetching, query.isError, query.fetchNextPage]);
    const remote = published ? (query.data?.pages.flatMap((page) => page.items) ?? []) : [];
    const filters = [...new Set([...topics, ...(query.data?.pages[0]?.categories || []).map((c) => c.category)])];
    const local = studioWorks.filter((i) => (tab !== "精选画布" || !remote.length) && (category === "all" || category === i.topic) && [i.title, i.description, i.topic, i.prompt].join("").toLowerCase().includes(keyword.toLowerCase()));
    return (
        <section className="studio-gallery" id="creation-discover">
            <header>
                <h2>创作精选</h2>
                <label>
                    <Search />
                    <input aria-label="搜索创作精选" placeholder="搜索创作精选" value={search} onChange={(e) => setSearch(e.target.value)} />
                </label>
            </header>
            <div className="studio-filters">
                {filters.map((name) => (
                    <button key={name} aria-pressed={tab === name} onClick={() => setTab(name)}>
                        {name}
                    </button>
                ))}
            </div>
            <div className="studio-grid">
                {remote.map((item) => (
                    <article key={item.id}>
                        <button onClick={() => setProject(item)}>
                            <span className="studio-picture">
                                {item.coverUrl ? <img loading="lazy" alt="" src={item.coverUrl} /> : <LayoutGrid />}
                                {item.assetCount > 0 && <HoverFilm preview={discoverPreviewQuery(item, user)} />}
                            </span>
                            <span className="studio-byline">
                                <i>
                                    <LayoutGrid />
                                </i>
                                <span>
                                    <strong>{item.title}</strong>
                                    <small>
                                        {item.category || "精选画布"} · {item.nodeCount} 个节点
                                    </small>
                                </span>
                            </span>
                        </button>
                    </article>
                ))}
                {local.map((item) => {
                    const id = catalogIdOf(item);
                    return (
                        <article key={id}>
                            <button onClick={() => setWork(item)}>
                                <span className="studio-picture">
                                    <img src={item.image} loading="lazy" alt="" />
                                    {item.video && (
                                        <>
                                            <HoverFilm src={item.video} />
                                            <SquarePlay className="film-mark" />
                                        </>
                                    )}
                                </span>
                                <span className="studio-byline">
                                    <i style={{ backgroundImage: "url(" + item.image + ")" }} />
                                    <span>
                                        <strong>{item.title}</strong>
                                        <small>影策创作组</small>
                                    </span>
                                </span>
                            </button>
                            <button className="studio-love" aria-label={"收藏 " + item.title} aria-pressed={favorites.includes(id)} onClick={() => toggle(id)}>
                                <Heart />
                            </button>
                        </article>
                    );
                })}
            </div>
            {published && query.isError && (
                <button className="studio-load" onClick={() => void query.refetch()}>
                    公开画布加载失败，点击重试
                </button>
            )}
            {!remote.length && !local.length && !query.isFetching && <p className="studio-load">没有匹配的作品，请更换关键词或分类</p>}
            {published && query.hasNextPage && (
                <button className="studio-load" ref={next} onClick={() => void query.fetchNextPage()}>
                    加载更多
                </button>
            )}
            {work && <StarterDetail item={work} close={() => setWork(undefined)} />}
            {project && (
                <Suspense fallback={null}>
                    <PublicPreview item={project} open filmFirst onClose={() => setProject(null)} onItemUpdated={() => void query.refetch()} />
                </Suspense>
            )}
        </section>
    );
}
