import { useEffect, useRef, useState, lazy, Suspense } from "react";
import { App, Modal } from "antd";
import { discoverMovie, discoverPreviewQuery } from "../discover/discover-video";
import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useLocation, useNavigate, useNavigationType } from "react-router";
import { Copy, Heart, LayoutGrid, Search, Workflow } from "lucide-react";
import { FeaturedViewer } from "./featured-viewer";
import { useAuthEntry } from "@/hooks/use-auth-entry";
import { getActiveUserScope } from "@/lib/user-scope";
import { useUserStore } from "@/stores/use-user-store";
import { useCanvasStore } from "@/stores/canvas/use-canvas-store";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { listPublicDiscoverCanvases, toggleDiscoverCanvasLike, type DiscoverCanvasItem, type DiscoverCanvasPage, type PublicDiscoverCanvasDetail } from "@/services/api/discover";
import { studioWorks, topics, type StudioWork } from "./studio-works";
import { HoverFilm } from "./hover-film";
import { useInspirationStore } from "@/stores/use-inspiration-store";
import { featuredLink, featuredProject, featuredSample, sampleEntries, type FeaturedEntry } from "./featured-entries";
const PublicPreview = lazy(() => import("../discover/discover-preview-modal").then((m) => ({ default: m.DiscoverPreviewModal })));

function StarterProcess({ item }: { item: StudioWork }) {
    const { message } = App.useApp();
    const { openAuth } = useAuthEntry();
    const navigate = useNavigate();
    const [busy, setBusy] = useState(false);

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
        <div className="featured-process">
            <small>制作过程　/　{item.topic}</small>
            <h3>镜头描述 → {item.mode === "video" ? "视频" : item.mode === "image" ? "图片" : "文本"}生成</h3>
            <p>{item.prompt}</p>
            <div>
                <button
                    onClick={async () => {
                        try {
                            await navigator.clipboard.writeText(item.prompt);
                            message.success("已复制提示词");
                        } catch {
                            message.error("请手动选择提示词");
                        }
                    }}
                >
                    <Copy />
                    复制提示词
                </button>
                <button disabled={busy} onClick={() => void copy()}>
                    <Copy />
                    {busy ? "正在创建副本…" : "一键复制画布"}
                </button>
            </div>
        </div>
    );
}
export default function StudioFeatured({ published }: { published: boolean }) {
    const [tab, setTab] = useState("全部");
    const [search, setSearch] = useState("");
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
    const location = useLocation();
    const nav = useNavigate();
    const { message } = App.useApp();
    const { openAuth } = useAuthEntry();
    const params = new URLSearchParams(location.search);
    const featured = params.get("studio") === "featured";
    const key = featured ? params.get("work") : null;
    const gallery = useRef<HTMLElement>(null);
    const previousWork = useRef<string | null>(null);
    const navigationType = useNavigationType();
    // The lazy gallery can mount after the home page has already restored its scroll position.
    useEffect(() => {
        const returning = previousWork.current && navigationType === "POP";
        previousWork.current = key;
        if (!featured || key || returning) return;
        const frame = requestAnimationFrame(() => gallery.current?.scrollIntoView({ block: "start" }));
        return () => cancelAnimationFrame(frame);
    }, [featured, key, navigationType, location.key]);
    const [processFor, setProcessFor] = useState<string>();
    const [liking, setLiking] = useState("");
    const client = useQueryClient();
    function updateItem(next: DiscoverCanvasItem) {
        if (useUserStore.getState().user?.id !== user) return;
        client.setQueriesData<InfiniteData<DiscoverCanvasPage>>(
            { queryKey: ["studio-published", user] },
            (old) =>
                old && {
                    ...old,
                    pages: old.pages.map((page) => ({ ...page, items: page.items.map((item) => (item.id === next.id ? next : item)) })),
                },
        );
        client.setQueriesData<PublicDiscoverCanvasDetail>({ queryKey: ["discover-preview", user, next.id] }, (old) => old && { ...old, item: next });
    }
    const sample = sampleEntries.find((e) => e.key === key);
    const publicId = published && key?.startsWith("published:") ? key.slice("published:".length) : "";
    const listed = remote.find((i) => i.id === publicId);
    const preview = useQuery({ ...discoverPreviewQuery(listed ?? { id: publicId, updatedAt: "" }, user), enabled: !!publicId });
    const project = preview.data?.item ?? listed;
    const active = sample ?? (project ? featuredProject(project) : undefined);
    const entries = [...remote.map(featuredProject), ...local.map(featuredSample)];
    const show = (entry: FeaturedEntry, process = false) => {
        setProcessFor(process ? entry.key : undefined);
        nav({ search: featuredLink(entry.key) }, { replace: !!key, state: { featuredOrigin: !key || location.state?.featuredOrigin } });
    };
    const close = () => {
        setProcessFor(undefined);
        if (location.state?.featuredOrigin) nav(-1);
        else nav({ search: "?studio=featured" }, { replace: true });
    };
    async function likeProject(item: DiscoverCanvasItem) {
        if (!user) return openAuth({ preferDialog: true });
        if (liking) return;
        setLiking(item.id);
        try {
            const result = await toggleDiscoverCanvasLike(item.id);
            updateItem({ ...item, ...result });
        } catch {
            message.error("点赞失败，请稍后重试");
        } finally {
            setLiking("");
        }
    }
    const heart = (entry: FeaturedEntry) => {
        const stats = entry.project;
        const pressed = stats?.liked ?? favorites.includes(entry.key);
        return (
            <button
                type="button"
                className="studio-love"
                aria-label={(entry.project ? "点赞 " : "收藏 ") + entry.title}
                aria-pressed={pressed}
                disabled={!!entry.project && !!liking}
                onClick={() => (entry.project ? void likeProject(entry.project) : toggle(entry.key))}
            >
                <Heart />
                {stats?.likeCount ?? (pressed ? 1 : 0)}
            </button>
        );
    };
    return (
        <section className="studio-gallery" id="creation-discover" ref={gallery}>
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
                {entries.map((entry) => (
                    <article key={entry.key}>
                        <button onClick={() => show(entry)}>
                            <span className="studio-picture">
                                {entry.image ? <img loading="lazy" alt="" src={entry.image} /> : <LayoutGrid />}
                                {!key && (entry.work?.video ? <HoverFilm src={entry.work.video} /> : entry.project && entry.project.assetCount > 0 ? <HoverFilm preview={discoverPreviewQuery(entry.project, user)} /> : null)}
                            </span>
                            <span className="studio-byline">
                                <i style={entry.work ? { backgroundImage: "url(" + entry.image + ")" } : undefined}>{entry.project && <LayoutGrid />}</i>
                                <span>
                                    <strong>{entry.title}</strong>
                                    <small>{entry.project ? (entry.project.category || "精选画布") + " · " + entry.project.nodeCount + " 个节点" : entry.work?.credit || "影策创作组"}</small>
                                </span>
                            </span>
                        </button>
                        {heart(entry)}
                        <button type="button" className="studio-process" title="查看制作过程" aria-label={"查看制作过程 " + entry.title} onClick={() => show(entry, true)}>
                            <Workflow />
                        </button>
                    </article>
                ))}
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
            {active &&
                (active.project && processFor === key ? (
                    <Suspense fallback={<Modal open loading footer={null} onCancel={() => setProcessFor(undefined)} />}>
                        <PublicPreview item={active.project} open fromFeatured onClose={() => setProcessFor(undefined)} onItemUpdated={updateItem} />
                    </Suspense>
                ) : (
                    <FeaturedViewer
                        entry={active}
                        entries={entries}
                        movie={active.work?.video ?? discoverMovie(preview.data)}
                        heart={heart(active)}
                        loading={!!publicId && preview.isPending}
                        error={!!publicId && preview.isError}
                        process={active.work && processFor === key ? <StarterProcess key={active.key} item={active.work} /> : null}
                        onProcess={() => setProcessFor(processFor === key ? undefined : active.key)}
                        onClose={close}
                        onPick={show}
                    />
                ))}
            {key && !active && (
                <Modal title="创作精选" open onCancel={close} footer={null} loading={!!publicId && preview.isPending}>
                    作品未找到或已取消公开
                </Modal>
            )}
        </section>
    );
}
