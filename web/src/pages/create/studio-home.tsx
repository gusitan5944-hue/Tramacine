import { useState, useRef, useEffect, lazy, Suspense, type ReactNode } from "react";
import { useMediaQuery } from "@/hooks/use-media-query";
import { StudioToolRail } from "./studio-tool-rail";
import { App, Dropdown, Input } from "antd";
import { Link, useLocation, useNavigate } from "react-router";
import {
    ArrowUpRight,
    AudioLines,
    Box,
    ChevronDown,
    ChevronUp,
    ChevronLeft,
    ChevronRight,
    Clapperboard,
    Ellipsis,
    Film,
    FolderOpen,
    ImagePlus,
    Layers,
    LayoutGrid,
    Orbit,
    PenLine,
    Plus,
    ScanFace,
    ScrollText,
    SquarePlay,
    Video,
    Workflow,
} from "lucide-react";
import { ProjectPreview, projectPreviewMedia } from "@/components/canvas/canvas-project-card";
import { RelativeTime } from "@/components/ui/product/relative-time";
import { AppModal } from "@/components/ui/product/app-modal";
import { useAuthEntry } from "@/hooks/use-auth-entry";
import { useUserStore } from "@/stores/use-user-store";
import { useCanvasUiStore } from "@/stores/canvas/use-canvas-ui-store";
import { useCanvasStore } from "@/stores/canvas/use-canvas-store";
import { useEffectiveConfig, modelDisplayName, selectableModelsByCapability } from "@/stores/use-config-store";
import { getActiveUserScope } from "@/lib/user-scope";
import { useSkillLibraryAccess } from "@/lib/skill-access";
import type { CreationMode } from "@/lib/creation-mode";
import type { StudioEntry } from "@/lib/canvas/studio-entry";
import type { Skill } from "@/services/api/skills";
import { canvasColumns, films, studioWorks, type StudioWork } from "./studio-works";
import { useRecentCanvases } from "./creation-recent-canvases";
import { StudioAgent } from "./studio-agent";
import type { StudioReference } from "./studio-references";

const DeleteDialog = lazy(() => import("@/components/canvas/canvas-delete-projects-dialog").then((m) => ({ default: m.CanvasDeleteProjectsDialog })));
type Recent = ReturnType<typeof useRecentCanvases>;
type Choose = (mode: CreationMode, prompt: string, model?: string, ratio?: string, seconds?: string, refs?: StudioReference[]) => void;
function RecentStrip({ recent }: { recent: Recent }) {
    const { recentProjects, sessionHydrated, canvasHydrated, creating, preload, createCanvas, recentQuery } = recent;
    const { message, modal } = App.useApp();
    const nav = useNavigate();
    const list = useRef<HTMLDivElement>(null);
    const deleting = useCanvasUiStore((s) => s.deleteProjectIds.length > 0);
    const [offset, setOffset] = useState(0);
    const [saving, setSaving] = useState(false);
    const [editing, setEditing] = useState<{ id: string; title: string }>();
    const [cover, setCover] = useState<Record<string, string>>({});
    const scope = getActiveUserScope();
    const coverKey = (id: string) => "studio.cover." + scope + "." + id;
    const change = async (id: string, title: string, copy = false) => {
        if (saving || !title.trim()) return;
        setSaving(true);
        try {
            const { loadCanvasProjectForEditing, saveRemoteUserDataNow } = await import("@/services/user-data-sync");
            if (scope !== getActiveUserScope()) return;
            await loadCanvasProjectForEditing(id);
            if (scope !== getActiveUserScope()) return;
            const store = useCanvasStore.getState();
            const source = store.openProject(id);
            if (!source) throw new Error("暂时无法打开画布");
            let target = id;
            if (copy) target = store.importProject({ ...source, title: title + " · 副本", chatSessions: [], activeChatId: null, createdAt: undefined });
            else store.renameProject(id, title.trim());
            await saveRemoteUserDataNow(target);
            if (scope !== getActiveUserScope()) return;
            setEditing(undefined);
            void recentQuery.refetch();
            if (copy) nav("/canvas/" + target);
        } catch (e) {
            message.error(e instanceof Error ? e.message : "项目同步失败");
        } finally {
            setSaving(false);
        }
    };
    const cols = canvasColumns(recentProjects.length);
    const slide = (i: number) => list.current?.scrollBy({ left: i * ((list.current.firstElementChild?.clientWidth || 220) + 8), behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    return (
        <section className="studio-recent" data-span={cols} aria-label="画布创作与最近项目">
            <button type="button" className="studio-new" onPointerEnter={preload} onFocus={preload} disabled={!sessionHydrated || !canvasHydrated || creating} onClick={() => void createCanvas()}>
                <span>
                    <Plus />
                </span>
                <strong>{creating ? "正在创建…" : "新建画布"}</strong>
            </button>
            {recentProjects.length > 0 && (
                <div className="studio-track">
                    <div className="studio-list" ref={list} onScroll={(e) => setOffset(e.currentTarget.scrollLeft)}>
                        {recentProjects.map((p) => {
                            const covers = p.previewNodes.filter((n) => n.type === "image" && projectPreviewMedia([n]));
                            const coverId = cover[p.id] ?? localStorage.getItem(coverKey(p.id));
                            const chosen = covers.find((n) => n.id === coverId);
                            const title = p.title || "未命名";
                            const example = !covers.length && studioWorks.find((i) => title === i.title + " · 副本" && p.previewNodes.some((n) => n.title === i.title));
                            const media = projectPreviewMedia(p.previewNodes, true);
                            return (
                                <article key={p.id}>
                                    <Link to={"/canvas/" + p.id} onPointerEnter={preload} title={title}>
                                        {media ? (
                                            <ProjectPreview project={{ id: p.id, nodes: chosen ? [chosen] : p.previewNodes }} preferLatestImage mosaic={media.node.type === "video"} quiet />
                                        ) : example ? (
                                            <img src={example.image} alt="" />
                                        ) : (
                                            <Workflow className="studio-blank" />
                                        )}
                                        <span className="studio-project-name">
                                            <strong>{title}</strong>
                                            <small>
                                                <RelativeTime value={p.updatedAt} />
                                                编辑
                                            </small>
                                        </span>
                                    </Link>
                                    <Dropdown
                                        trigger={["click"]}
                                        menu={{
                                            items: [
                                                { key: "rename", label: "重命名", onClick: () => setEditing({ id: p.id, title }) },
                                                { key: "copy", label: "复制画布", disabled: saving, onClick: () => void change(p.id, title, true) },
                                                {
                                                    key: "cover",
                                                    label: "设置封面",
                                                    disabled: !covers.length,
                                                    onClick: () =>
                                                        modal.info({
                                                            title: "选择首页封面",
                                                            content: (
                                                                <div className="studio-cover-options">
                                                                    {covers.map((node) => (
                                                                        <button
                                                                            key={node.id}
                                                                            onClick={() => {
                                                                                localStorage.setItem(coverKey(p.id), node.id);
                                                                                setCover((s) => ({ ...s, [p.id]: node.id }));
                                                                                message.success("已设置本机首页封面");
                                                                            }}
                                                                        >
                                                                            <ProjectPreview project={{ id: p.id, nodes: [node] }} />
                                                                        </button>
                                                                    ))}
                                                                </div>
                                                            ),
                                                        }),
                                                },
                                                { key: "delete", danger: true, label: "删除", onClick: () => useCanvasUiStore.getState().setDeleteProjectIds([p.id]) },
                                            ],
                                        }}
                                    >
                                        <button className="studio-ellipsis" aria-label={title + "更多操作"}>
                                            <Ellipsis />
                                        </button>
                                    </Dropdown>
                                </article>
                            );
                        })}
                        {recentProjects.length > 3 && (
                            <Link to="/canvas" className="studio-all-projects">
                                <FolderOpen />
                                全部项目
                            </Link>
                        )}
                    </div>
                    {offset > 3 && (
                        <button aria-label="上一组项目" className="studio-back" onClick={() => slide(-1)}>
                            <ChevronLeft />
                        </button>
                    )}
                    {recentProjects.length > 3 && (
                        <button aria-label="更多项目" className="studio-forward" onClick={() => slide(1)}>
                            <ChevronRight />
                        </button>
                    )}
                </div>
            )}
            {recentQuery.isError && (
                <button className="studio-retry" onClick={() => void recentQuery.refetch()}>
                    最近项目读取失败，重试
                </button>
            )}
            {editing && (
                <AppModal open title="重命名画布" confirmLoading={saving} okButtonProps={{ disabled: !editing.title.trim() }} onOk={() => void change(editing.id, editing.title)} onCancel={() => setEditing(undefined)}>
                    <Input value={editing.title} autoFocus maxLength={100} onChange={(e) => setEditing({ ...editing, title: e.target.value })} />
                </AppModal>
            )}
            {deleting && (
                <Suspense fallback={null}>
                    <DeleteDialog />
                </Suspense>
            )}
        </section>
    );
}
const posters = [
    { image: "wuxia-swordsman", title: "东方武侠", caption: "以江湖为幕，创作你的第一场戏", prompt: "薄雾笼罩竹林，白衣剑客踏过溪流，长剑在水面划过，落叶随剑气扬起。镜头贴近水面，缓慢抬升。" },
    { image: "space-opera", title: "星际远航", caption: "用光影构建未来世界", prompt: "飞船掠过蓝色行星的边缘，舷窗映出晨光，镜头缓慢转向远方的星云。" },
    { image: "retro-hong-kong", title: "港风映像", caption: "回到九十年代的街头", prompt: "雨后的香港街头，霓虹灯映入茶餐厅的玻璃，一位行人撑伞经过，胶片颗粒，缓慢推镜。" },
];
function Spotlight({ onChoose, chat }: { onChoose: Choose; chat: boolean }) {
    const root = useRef<HTMLDivElement>(null);
    const [idx, setIdx] = useState(0);
    const [hover, setHover] = useState(false);
    const [focus, setFocus] = useState(false);
    const [visible, setVisible] = useState(false);
    const reduced = useMediaQuery("(prefers-reduced-motion: reduce)");
    useEffect(() => {
        const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting));
        observer.observe(root.current!);
        return () => observer.disconnect();
    }, []);
    useEffect(() => {
        if (!visible || hover || focus || reduced) return;
        const id = window.setInterval(() => setIdx((n) => (n + 1) % posters.length), chat ? 6500 : 2600);
        return () => window.clearInterval(id);
    }, [visible, hover, focus, reduced, chat]);
    const current = posters[idx];
    return (
        <div
            ref={root}
            className="studio-poster"
            role="group"
            aria-label={chat ? "风格灵感" : "创作专题"}
            onMouseEnter={() => setHover(true)}
            onMouseLeave={() => setHover(false)}
            onFocus={(e) => setFocus(e.target.matches(":focus-visible"))}
            onBlur={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget)) setFocus(false);
            }}
        >
            <button type="button" className="studio-poster-open" aria-label={current.title + "，" + current.caption} onClick={() => onChoose("video", current.title + "风格。" + current.prompt)}>
                {posters.map(({ image, title, caption }, i) => (
                    <div key={image} className="studio-slide" data-depth={(i - idx + posters.length) % posters.length} aria-hidden="true">
                        <img alt="" src={"/short-drama-styles/" + image + ".jpg"} />
                        <div className="studio-slide-text">
                            <small>
                                影策　/　{chat ? "风格灵感" : "创作专题"}　0{i + 1}
                            </small>
                            <strong>{title}</strong>
                            {!chat && <span>{caption}</span>}
                        </div>
                    </div>
                ))}
            </button>
            {chat ? (
                <nav>
                    {posters.map((p, i) => (
                        <button type="button" key={p.image} aria-pressed={i === idx} aria-label={p.title} onClick={() => setIdx(i)} />
                    ))}
                </nav>
            ) : (
                <div className="studio-poster-arrows">
                    <button type="button" aria-label="上一张专题" onClick={() => setIdx((n) => (n + posters.length - 1) % posters.length)}>
                        <ChevronUp />
                    </button>
                    <button type="button" aria-label="下一张专题" onClick={() => setIdx((n) => (n + 1) % posters.length)}>
                        <ChevronDown />
                    </button>
                </div>
            )}
        </div>
    );
}
function StudioShortcuts({ chat, onChoose, open }: { chat: boolean; onChoose: Choose; open: (entry: StudioEntry) => void }) {
    const config = useEffectiveConfig();
    const features = useUserStore((s) => s.features);
    const skills = useSkillLibraryAccess();
    const nav = useNavigate();
    const models = (["video", "image", "text"] as const).flatMap((mode) => selectableModelsByCapability(config, mode).map((name) => ({ name, mode }))).slice(0, 4);
    const styles: StudioWork[] = [...films, studioWorks[4], studioWorks[5]];
    const starters = [
        { name: "人物三视图", icon: ScanFace, run: () => onChoose("image", "为角色生成正面、侧面、背面三视图，全身同尺度，保持面部特征与服装一致。角色设定：") },
        { name: "分镜九宫格", icon: LayoutGrid, run: () => onChoose("image", "输出 3×3 电影分镜九宫格。保持角色与光线连贯，景别由远及近。场景描述：") },
        { name: "视频复刻", icon: Clapperboard, run: () => open({ kind: "video" }) },
        { name: "剧本生成", icon: ScrollText, run: () => open({ kind: "script" }) },
    ];
    const tools = [
        ...models.map(({ name, mode }) => ({ name: modelDisplayName(config, name), icon: Orbit, run: () => onChoose(mode, "", name) })),
        ...starters.slice(models.length),
        { name: "图片生成", icon: ImagePlus, run: () => onChoose("image", "") },
        { name: "视频生成", icon: Video, run: () => onChoose("video", "") },
        { name: "音频生成", icon: AudioLines, run: () => open({ kind: "audio" }) },
    ];
    const more = [
        { key: "script", label: "剧本生成", onClick: () => open({ kind: "script" }) },
        ...(features.imageWorkbenchEnabled ? [{ key: "/toolbox/image", label: "图片工作台" }] : []),
        ...(features.videoWorkbenchEnabled ? [{ key: "/toolbox/video", label: "视频工作台" }] : []),
        ...(skills ? [{ key: "/skills", label: "创作技能" }] : []),
        ...(features.pluginCenterEnabled ? [{ key: "/plugins", label: "插件中心" }] : []),
        ...(features.taskCenterEnabled ? [{ key: "/tasks", label: "创作历史" }] : []),
    ];
    return (
        <section className={"studio-shortcuts" + (chat ? " is-chat" : "")} aria-label="快捷功能">
            <Spotlight onChoose={onChoose} chat={chat} />
            {chat ? (
                <div className="studio-tools">
                    {styles.map((item, i) => (
                        <button key={item.title} onClick={() => onChoose(item.mode, item.prompt, undefined, item.ratio, item.seconds, item.referenceImages)}>
                            <img src={item.image} alt="" />
                            <span>{["清新动画", "电影级写实 CG", "星空延时", "复古海报", "赛博霓虹", "港风电影"][i]}</span>
                        </button>
                    ))}
                </div>
            ) : (
                <StudioToolRail>
                    {tools.map(({ name, icon: Icon, run }, i) => (
                        <button key={i} onClick={run} title={name}>
                            <Icon />
                            {i < models.length && <small>推荐</small>}
                            <span>{name}</span>
                        </button>
                    ))}
                    <Dropdown
                        trigger={["click"]}
                        menu={{
                            items: more,
                            onClick: ({ key }) => {
                                if (key.startsWith("/")) nav(key);
                            },
                        }}
                    >
                        <button>
                            <Layers />
                            <span>更多工具</span>
                        </button>
                    </Dropdown>
                    <button className="studio-extra" onClick={() => open({ kind: "director" })}>
                        <Box />
                        <span>3D 导演台</span>
                    </button>
                    <button className="studio-extra" onClick={() => onChoose("text", "")}>
                        <PenLine />
                        <span>文本生成</span>
                    </button>
                </StudioToolRail>
            )}
        </section>
    );
}
type Props = { prompt: string; agentMode: boolean; chat: boolean; onChoose: Choose; onTab: (chat: boolean) => void; composer: ReactNode; featured: ReactNode; ideas: ReactNode; skills: Skill[]; loadSkills: () => void; canUseSkills: boolean };
export function StudioHome({ chat, prompt, agentMode, onChoose, onTab, composer, featured, ideas, ...agent }: Props) {
    const { openAuth } = useAuthEntry();
    const recent = useRecentCanvases(() => openAuth({ preferDialog: true }));
    const route = useLocation();
    const nav = useNavigate();
    const target = new URLSearchParams(route.search).get("studio");
    const handled = useRef("");
    const [guide, setGuide] = useState("");
    const open = (entry: StudioEntry) => void recent.createCanvas(entry);
    const positions = useRef([0, 0]);
    const scroll = useRef<HTMLElement>(null);
    const [condensed, setCondensed] = useState(false);
    const [showChat, setShowChat] = useState(chat);
    useEffect(() => {
        if (chat) setShowChat(true);
    }, [chat]);
    useEffect(() => {
        const el = scroll.current;
        if (!el) return;
        el.scrollTop = positions.current[Number(chat)];
        setCondensed(chat && el.scrollTop > 310);
    }, [chat]);
    useEffect(() => {
        if (handled.current === route.key) return;
        if (target === "director" && (!recent.canvasHydrated || !recent.sessionHydrated)) return;
        handled.current = route.key;
        if (target === "director") open({ kind: "director" });
        setGuide(target === "help" || target === "academy" ? target : "");
        if (target === "featured") scroll.current?.querySelector(".studio-feature-anchor")?.scrollIntoView({ block: "start" });
        if (!target && !route.search) scroll.current?.scrollTo({ top: 0 });
    }, [route, recent.canvasHydrated, recent.sessionHydrated]);
    return (
        <main
            className="studio-home creation-scrollbar"
            ref={scroll}
            onScroll={(e) => {
                positions.current[Number(chat)] = e.currentTarget.scrollTop;
                setCondensed(chat && e.currentTarget.scrollTop > 310);
            }}
        >
            <div className="studio-inner">
                <div className="studio-tabs" role="group" aria-label="创作方式">
                    <button aria-pressed={!chat} onClick={() => onTab(false)}>
                        画布创作
                    </button>
                    <button aria-pressed={chat} onClick={() => onTab(true)}>
                        对话创作
                    </button>
                </div>
                <div hidden={chat} className="studio-pane">
                    <RecentStrip recent={recent} />
                    <StudioAgent {...agent} open={open} />
                    <StudioShortcuts chat={false} open={open} onChoose={onChoose} />
                    <div className="studio-feature-anchor">{featured}</div>
                </div>
                {(showChat || chat) && (
                    <div hidden={!chat} className="studio-pane studio-chat">
                        {composer}
                        <StudioShortcuts chat open={open} onChoose={onChoose} />
                        {ideas}
                    </div>
                )}
            </div>
            {condensed && (
                <button
                    className="studio-mini"
                    onClick={() => {
                        scroll.current?.scrollTo({ top: 0 });
                        scroll.current?.querySelector<HTMLElement>(".studio-chat [contenteditable=true],.studio-chat textarea")?.focus({ preventScroll: true });
                    }}
                >
                    <PenLine />
                    <span>{prompt || (agentMode ? "返回画布 Agent" : "继续描述你的创作想法…")}</span>
                    <ArrowUpRight />
                </button>
            )}
            {!!guide && (
                <AppModal
                    title={guide === "academy" ? "影策学院" : "创作帮助"}
                    open
                    footer={null}
                    onCancel={() => {
                        setGuide("");
                        nav("/", { replace: true });
                    }}
                >
                    <div className="studio-lessons">
                        {(
                            [
                                [Film, "从想法到分镜", "在画布 Agent 中写下故事和镜头数量，添加角色参考图，进入画布确认后发送。"],
                                [Box, "3D 导演台", "新建镜头后，布置人物、相机和灯光。调整机位，拍摄一张参考图并添加到画布。"],
                                [SquarePlay, "复用作品", "悬停封面预览视频。画布页可复制作品的节点和连线，对话页用「做同款」带入提示词。"],
                            ] as const
                        ).map(([Icon, title, desc]) => (
                            <div key={String(title)}>
                                <Icon />
                                <strong>{String(title)}</strong>
                                <p>{String(desc)}</p>
                            </div>
                        ))}
                        <button
                            className="studio-primary"
                            onClick={() => {
                                setGuide("");
                                nav("/?studio=featured", { replace: true });
                            }}
                        >
                            浏览创作精选
                        </button>
                    </div>
                </AppModal>
            )}
        </main>
    );
}
