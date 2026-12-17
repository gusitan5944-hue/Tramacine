import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { App, Modal } from "antd";
import { ChevronLeft, ChevronRight, LayoutGrid, Share2, Smartphone } from "lucide-react";
import { featuredLink, recommendationList, type FeaturedEntry } from "./featured-entries";
import "./featured-viewer.css";

type ViewerProps = {
    entry: FeaturedEntry;
    entries: FeaturedEntry[];
    heart: ReactNode;
    process: ReactNode;
    movie?: string;
    loading: boolean;
    error: boolean;
    onProcess: () => void;
    onPick: (entry: FeaturedEntry) => void;
    onClose: () => void;
};

function Recommended({ entry, entries, onPick }: Pick<ViewerProps, "entry" | "entries" | "onPick">) {
    const track = useRef<HTMLDivElement>(null);
    const current = useRef<HTMLButtonElement>(null);
    const [edges, setEdges] = useState({ left: false, right: false });
    const items = recommendationList(entries, entry);
    useLayoutEffect(() => {
        const el = track.current!;
        const measure = () => {
            const left = el.scrollLeft > 1;
            const right = el.scrollWidth - el.clientWidth - el.scrollLeft > 1;
            setEdges((prev) => (prev.left === left && prev.right === right ? prev : { left, right }));
        };
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(el);
        el.addEventListener("scroll", measure, { passive: true });
        return () => {
            observer.disconnect();
            el.removeEventListener("scroll", measure);
        };
    }, [items.length]);
    useLayoutEffect(() => {
        const row = track.current!,
            thumb = current.current;
        if (!thumb) return;
        const gap = thumb.offsetLeft - row.scrollLeft;
        if (gap < 0 || gap + thumb.offsetWidth > row.clientWidth + 1) row.scrollLeft = thumb.offsetLeft - (row.clientWidth - thumb.offsetWidth) / 2;
    }, [entry.key, items.length]);
    const slide = (dir: number) => {
        const el = track.current!;
        el.scrollBy({ left: dir * el.clientWidth * 0.83, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
    };
    return (
        <section className="featured-recommend" aria-label="精选推荐">
            <h3>精选推荐</h3>
            <div className="featured-strip">
                <div ref={track} className="featured-thumbs">
                    {items.map((item) => (
                        <button
                            key={item.key}
                            ref={item.key === entry.key ? current : undefined}
                            aria-current={item.key === entry.key}
                            aria-label={"查看作品 " + item.title}
                            title={item.title}
                            onClick={() => {
                                if (item.key !== entry.key) onPick(item);
                            }}
                        >
                            {item.image ? <img alt="" loading="lazy" src={item.image} /> : <LayoutGrid />}
                            {item.work?.video && item.work.ratio === "9:16" && <Smartphone />}
                        </button>
                    ))}
                </div>
                <button className="featured-prev" aria-label="上一组推荐" disabled={!edges.left} onClick={() => slide(-1)}>
                    <ChevronLeft />
                </button>
                <button className="featured-next" aria-label="下一组推荐" disabled={!edges.right} onClick={() => slide(1)}>
                    <ChevronRight />
                </button>
            </div>
        </section>
    );
}

function showDate(value?: string) {
    if (!value) return "";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("zh-CN", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
}

export function FeaturedViewer({ entry, entries, heart, process, movie, loading, error, onProcess, onPick, onClose }: ViewerProps) {
    const { message } = App.useApp();
    const [broken, setBroken] = useState("");
    const updated = showDate(entry.updated);
    const share = async () => {
        const url = new URL(featuredLink(entry.key), window.location.href);
        try {
            await navigator.clipboard.writeText(url.href);
            message.success("已复制作品链接");
        } catch {
            Modal.info({ title: "分享作品", content: <input readOnly value={url.href} aria-label="作品链接" onFocus={(e) => e.target.select()} style={{ width: "100%" }} /> });
        }
    };
    useEffect(() => {
        function keydown(e: KeyboardEvent) {
            if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.defaultPrevented || process) return;
            if (!(e.target instanceof Element) || !e.target.closest(".featured-screen") || e.target.closest("video,input,textarea,[contenteditable]")) return;
            if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
            const list = recommendationList(entries, entry);
            const next = list[list.findIndex((i) => i.key === entry.key) + (e.key === "ArrowRight" ? 1 : -1)];
            if (!next) return;
            e.preventDefault();
            onPick(next);
        }
        document.addEventListener("keydown", keydown);
        return () => document.removeEventListener("keydown", keydown);
    }, [entry, entries, onPick, process]);
    return (
        <Modal open rootClassName="featured-screen" footer={null} closable={false} width="100%" onCancel={onClose} styles={{ body: { padding: 0 } }}>
            <div className="featured-page">
                <header className="featured-back">
                    <button aria-label="返回创作精选" onClick={onClose}>
                        <ChevronLeft />
                        创作精选
                    </button>
                </header>
                <div className="featured-stage" key={entry.key}>
                    {process ||
                        (movie && broken !== movie ? (
                            <video key={movie} aria-label={entry.title} autoPlay muted controls playsInline loop src={movie} onError={() => setBroken(movie)} />
                        ) : entry.image ? (
                            <img src={entry.image} alt={entry.title} />
                        ) : (
                            <LayoutGrid />
                        ))}
                    {!process && (loading || error || (!!movie && broken === movie)) && <span role="status">{loading ? "正在加载作品…" : error ? "作品暂时无法加载" : "视频暂时无法播放"}</span>}
                </div>
                <div className="featured-heading">
                    <h2 title={entry.title}>{entry.title}</h2>
                    <div className="featured-actions">
                        <button aria-expanded={!!process} onClick={onProcess}>
                            {process ? "返回作品" : "查看制作过程"}
                        </button>
                        {heart}
                        <button className="featured-share" aria-label="分享作品" title="复制作品链接" onClick={() => void share()}>
                            <Share2 />
                        </button>
                    </div>
                </div>
                <div className="featured-meta">
                    <p title={entry.description}>{entry.description || entry.project?.category || entry.title}</p>
                    <div>
                        <span>{updated ? "更新时间：" + updated : [entry.work?.credit || "影策创作组", entry.work?.topic].filter(Boolean).join(" · ")}</span>
                        <span>含 AI 生成内容</span>
                    </div>
                </div>
                <Recommended entry={entry} entries={entries} onPick={onPick} />
            </div>
        </Modal>
    );
}
