import { useEffect, useLayoutEffect, useRef, useState, type MutableRefObject } from "react";
import { createPortal } from "react-dom";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { ChevronRight, ScrollText } from "lucide-react";
import { AppModal } from "@/components/ui/product/app-modal";
import { textareaCaretRect } from "@/components/canvas/canvas-mention-menu";
import { getActiveUserScope } from "@/lib/user-scope";
import { getSkill, listSkills, type Skill } from "@/services/api/skills";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { SkillShowcaseCover } from "../skills/skill-showcase-cover";
import { skillGlyph } from "../skills/skill-catalog";
import { splitSkillFrontmatter } from "../skills/skill-frontmatter";
import { rankStudioSkills, type SkillSearch } from "./studio-skill-search";

function positionFor(input: HTMLTextAreaElement, start: number) {
    const caret = textareaCaretRect(input, start);
    const width = Math.min(340, window.innerWidth - 20);
    const left = Math.max(10, Math.min(caret.left, window.innerWidth - width - 10));
    const above = window.innerHeight - caret.bottom < 220 && caret.top > window.innerHeight - caret.bottom;
    const height = Math.min(362, Math.max(100, (above ? caret.top : window.innerHeight - caret.bottom) - 16));
    return { left, width, height, above, edge: above ? window.innerHeight - caret.top + 3 : caret.bottom + 2, caret };
}

function Cover({ skill }: { skill: Skill }) {
    return (
        <div className="studio-skill-cover">
            {skillGlyph(skill.skillName)}
            <span>
                <SkillShowcaseCover media={skill.showcaseMedia || []} variant="card" />
            </span>
        </div>
    );
}

function SkillDetails({ skill, busy, close, choose }: { skill: Skill; busy: boolean; close: () => void; choose: () => void }) {
    const query = useQuery({ queryKey: ["studio-skills", getActiveUserScope(), "details", skill.skillId], queryFn: () => getSkill(skill.skillId) });
    const info = query.data?.skill || skill;
    return (
        <AppModal open centered title={info.skillName} width={570} onCancel={close} onOk={choose} okText={info.isAdded ? "使用技能" : "添加并使用"} confirmLoading={busy}>
            <div className="max-h-[56vh] overflow-auto pt-3">
                <div className="mb-4 max-w-64">
                    <Cover skill={info} />
                </div>
                <p className="mb-3 text-muted-foreground">{info.description}</p>
                {info.instruction && <div className="whitespace-pre-wrap break-words">{splitSkillFrontmatter(info.instruction).body}</div>}
                {query.isError && (
                    <button type="button" onClick={() => void query.refetch()}>
                        重新加载详情
                    </button>
                )}
            </div>
        </AppModal>
    );
}

export default function StudioSkillMenu({
    input,
    search,
    keyboard,
    installed,
    canUseSkills,
    busy,
    choose,
    showAll,
    close,
}: {
    input: HTMLTextAreaElement;
    search: SkillSearch;
    keyboard: MutableRefObject<((key: string) => boolean) | null>;
    installed: Skill[];
    canUseSkills: boolean;
    busy: boolean;
    choose: (skill: Skill) => void;
    showAll: () => void;
    close: () => void;
}) {
    const [position, setPosition] = useState(() => positionFor(input, search.start));
    const [highlight, setHighlight] = useState<{ id: string; top: number; keyboard?: boolean } | null>(null);
    const [detail, setDetail] = useState<Skill | null>(null);
    const list = useRef<HTMLDivElement>(null);
    const menu = useRef<HTMLDivElement>(null);
    const keyword = useDebouncedValue(search.keyword, 150);
    const result = useInfiniteQuery({
        queryKey: ["studio-skills", getActiveUserScope(), "available", keyword],
        enabled: canUseSkills,
        initialPageParam: 1,
        queryFn: ({ pageParam, signal }) => listSkills({ scope: "available", search: keyword || undefined, sort: "popular", page: pageParam, pageSize: 32 }, signal),
        getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    });
    const pending = keyword !== search.keyword;
    const candidates = pending ? [] : (result.data?.pages.flatMap((p) => p.skills) ?? []);
    const names = new Set(candidates.map((s) => s.skillId));
    const mine = installed.filter((s) => !names.has(s.skillId) && (s.skillName + " " + s.description).toLowerCase().includes(search.keyword.toLowerCase()));
    const items = rankStudioSkills([...candidates.filter((s) => s.isAdded), ...mine, ...candidates.filter((s) => !s.isAdded)], search.keyword);
    const current = items.findIndex((s) => s.skillId === highlight?.id);
    const active = items[current];
    const { left, width, height, edge, above, caret } = position;
    const side = left + width + 215 <= window.innerWidth ? "right" : left >= 215 ? "left" : null;
    const previewTop = Math.max(8, Math.min((highlight?.top ?? 0) - 80, window.innerHeight - 222));
    useLayoutEffect(() => {
        const update = () => setPosition(positionFor(input, search.start));
        const resize = new ResizeObserver(update);
        resize.observe(input);
        const move = (e: Event) => {
            if (e.target === list.current) {
                setHighlight((item) => (item?.keyboard ? item : null));
                return;
            }
            update();
        };
        window.addEventListener("scroll", move, true);
        window.addEventListener("resize", update);
        return () => {
            resize.disconnect();
            window.removeEventListener("scroll", move, true);
            window.removeEventListener("resize", update);
        };
    }, [input, search.start]);
    useEffect(() => {
        if (detail || busy) return;
        function outside(e: PointerEvent) {
            if (e.target instanceof Node && e.target !== input && !menu.current?.contains(e.target)) close();
        }
        document.addEventListener("pointerdown", outside);
        return () => document.removeEventListener("pointerdown", outside);
    }, [detail, busy, input, close]);
    useLayoutEffect(() => {
        setHighlight(null);
        if (list.current) list.current.scrollTop = 0;
    }, [search.keyword]);
    useLayoutEffect(() => {
        keyboard.current = (key) => {
            if (busy) return true;
            if (key === "Escape") {
                close();
                return true;
            }
            if (key === "Enter" || key === "Tab") {
                if (active) choose(active);
                else if (!canUseSkills) showAll();
                else if (!pending && items.length) choose(items[0]);
                else if (!pending && !result.isPending) showAll();
                return true;
            }
            if (key !== "ArrowDown" && key !== "ArrowUp") return false;
            if (items.length) {
                const index = current < 0 ? (key === "ArrowDown" ? 0 : items.length - 1) : (current + items.length + (key === "ArrowDown" ? 1 : -1)) % items.length;
                const row = list.current?.querySelectorAll<HTMLElement>('[role="option"]')[index];
                row?.scrollIntoView({ block: "nearest" });
                setHighlight({ id: items[index].skillId, top: row?.getBoundingClientRect().top || 0, keyboard: true });
            }
            return true;
        };
        return () => {
            keyboard.current = null;
        };
    });
    const openDetails = () => {
        if (active) setDetail(active);
    };
    return createPortal(
        <>
            {!search.keyword && (!input.value[search.end] || /\s/u.test(input.value[search.end])) && (
                <span className="studio-search-hint" aria-hidden style={{ left: caret.left, top: caret.top - 2, lineHeight: caret.height + "px", fontSize: getComputedStyle(input).fontSize }}>
                    <span style={{ visibility: "hidden" }}>/</span>搜索技能
                </span>
            )}
            <div
                ref={menu}
                className="studio-skill-menu"
                style={{ left, width, maxHeight: height, ...(above ? { bottom: edge } : { top: edge }) }}
                onMouseDown={(e) => {
                    if (e.button === 0) e.preventDefault();
                }}
                onMouseLeave={() => setHighlight(null)}
            >
                <header>
                    <strong>技能</strong>
                    <button type="button" onClick={showAll} disabled={busy}>
                        查看全部 <ChevronRight size={14} />
                    </button>
                </header>
                <div
                    role="listbox"
                    id="studio-skill-list"
                    aria-label="技能搜索结果"
                    ref={list}
                    onScroll={(e) => {
                        const el = e.currentTarget;
                        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 35 && result.hasNextPage && !result.isFetchingNextPage) void result.fetchNextPage();
                    }}
                >
                    {items.map((s) => (
                        <button
                            type="button"
                            role="option"
                            aria-selected={active?.skillId === s.skillId}
                            key={s.skillId}
                            disabled={busy}
                            onMouseEnter={(e) => setHighlight({ id: s.skillId, top: e.currentTarget.getBoundingClientRect().top })}
                            onClick={() => choose(s)}
                        >
                            <ScrollText size={15} />
                            <span>{s.skillName}</span>
                            {!s.isAdded && <small>添加并使用</small>}
                        </button>
                    ))}
                    {!canUseSkills ? (
                        <button type="button" onClick={showAll}>
                            登录后查看技能
                        </button>
                    ) : result.isError ? (
                        <button type="button" onClick={() => void (result.isFetchNextPageError ? result.fetchNextPage() : result.refetch())}>
                            加载失败，点击重试
                        </button>
                    ) : pending || result.isFetching ? (
                        <p>加载中…</p>
                    ) : !items.length ? (
                        <p>暂无匹配的技能</p>
                    ) : null}
                </div>
                {active && side && (
                    <aside className="studio-skill-preview" style={{ top: previewTop, left: side === "right" ? left + width : left - 204 }}>
                        <Cover skill={active} />
                        <p>{active.description}</p>
                        <button type="button" onClick={openDetails}>
                            查看详情
                        </button>
                    </aside>
                )}
                {active && !side && (
                    <button type="button" onClick={openDetails}>
                        查看详情
                    </button>
                )}
            </div>
            {detail && (
                <SkillDetails
                    skill={detail}
                    busy={busy}
                    close={() => {
                        setDetail(null);
                        input.focus({ preventScroll: true });
                    }}
                    choose={() => choose(detail)}
                />
            )}
        </>,
        document.body,
    );
}
