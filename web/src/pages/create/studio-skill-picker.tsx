import { useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { Button, Dropdown, Input, Skeleton } from "antd";
import { Search, Plus, ChevronDown, MessageSquarePlus, Upload, FolderOpen } from "lucide-react";
import { AppModal } from "@/components/ui/product/app-modal";
import { curationQuery, useSkillCuration } from "@/components/skills/skill-curation-browser";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { getActiveUserScope } from "@/lib/user-scope";
import { listSkills, type Skill } from "@/services/api/skills";
import { StudioSkillImport } from "./studio-skill-import";
import { rankStudioSkills } from "./studio-skill-search";
import { fallbackSkillCategories, skillGlyph } from "../skills/skill-catalog";
import { SkillShowcaseCover } from "../skills/skill-showcase-cover";

const tabs = [
    ["public", "技能"],
    ["favorites", "收藏"],
    ["mine", "我的"],
] as const;

export default function StudioSkillPicker({ onChoose, onClose, initialSearch, installing, onCreate }: { onChoose: (skill: Skill) => void; onClose: () => void; initialSearch: string; installing: string; onCreate: () => void }) {
    const client = useQueryClient();
    const [scope, setScope] = useState<(typeof tabs)[number][0]>("public");
    const [search, setSearch] = useState(initialSearch);
    const [category, setCategory] = useState("");
    const [importing, setImporting] = useState(false);
    const { curation } = useSkillCuration();
    const keyword = useDebouncedValue(search.trim(), 200);
    const filters = scope === "mine" ? {} : curation?.enabled ? curationQuery(curation, category) : { tag: category || undefined };
    const query = useInfiniteQuery({
        queryKey: ["studio-skills", getActiveUserScope(), scope, keyword, filters],
        initialPageParam: 1,
        queryFn: ({ pageParam, signal }) => listSkills({ scope, search: keyword || undefined, ...filters, page: pageParam, pageSize: 24, sort: scope === "mine" ? "new" : "popular" }, signal),
        getNextPageParam: (last) => (last.hasMore ? last.page + 1 : undefined),
    });
    const categories = curation?.enabled ? (curation.roots || []).filter((root) => root.enabled).map((root) => ({ value: "root:" + root.id, label: root.name })) : fallbackSkillCategories;
    const items = rankStudioSkills(query.data?.pages.flatMap((page) => page.skills) ?? [], keyword);
    return (
        <>
            <AppModal
                open
                centered
                width={1080}
                footer={null}
                title={
                    <div className="flex gap-5">
                        {tabs.map(([id, title]) => (
                            <button
                                type="button"
                                key={id}
                                className="cursor-pointer font-medium opacity-60 aria-pressed:opacity-100"
                                aria-pressed={scope === id}
                                onClick={() => {
                                    setScope(id);
                                    setCategory("");
                                }}
                            >
                                {title}
                            </button>
                        ))}
                    </div>
                }
                onCancel={() => {
                    if (!installing && !importing) onClose();
                }}
            >
                <div className="flex flex-wrap-reverse items-center justify-between gap-3 py-3">
                    {scope !== "mine" && (
                        <div className="flex flex-wrap gap-1">
                            {[{ value: "", label: "推荐" }, ...categories].map(({ value, label }) => (
                                <button type="button" key={value} aria-pressed={category === value} className="cursor-pointer rounded-full px-3 py-1.5 hover:bg-surface-hover aria-pressed:bg-surface-active" onClick={() => setCategory(value)}>
                                    {label}
                                </button>
                            ))}
                        </div>
                    )}
                    <Input allowClear prefix={<Search size={15} />} aria-label="搜索技能" placeholder="搜索技能…" value={search} onChange={(e) => setSearch(e.target.value)} style={{ width: 230 }} />
                    {scope === "mine" && (
                        <Dropdown
                            trigger={["click"]}
                            placement="bottomRight"
                            menu={{
                                items: [
                                    {
                                        key: "create",
                                        label: (
                                            <div>
                                                创建新的 Skill<p className="text-xs text-muted-foreground">通过与 Agent 对话创建</p>
                                            </div>
                                        ),
                                        icon: <MessageSquarePlus size={16} />,
                                        onClick: onCreate,
                                    },
                                    {
                                        key: "import",
                                        label: (
                                            <div>
                                                导入已有 Skill<p className="text-xs text-muted-foreground">上传 .md、ZIP 或文件夹</p>
                                            </div>
                                        ),
                                        icon: <Upload size={16} />,
                                        onClick: () => setImporting(true),
                                    },
                                ],
                            }}
                        >
                            <Button type="primary" icon={<Plus size={16} />} disabled={!!installing}>
                                创建
                                <ChevronDown size={14} />
                            </Button>
                        </Dropdown>
                    )}
                </div>
                <div className="h-[min(56vh,580px)] overflow-y-auto overscroll-contain" key={JSON.stringify([scope, category, keyword])}>
                    <div className="grid gap-3 md:grid-cols-2">
                        {query.isPending && Array.from({ length: 6 }, (_, i) => <Skeleton key={i} active avatar={{ shape: "square", size: 88 }} paragraph={{ rows: 2 }} />)}
                        {items.map((skill) => (
                            <button
                                type="button"
                                key={skill.skillId}
                                disabled={!!installing}
                                onClick={() => onChoose(skill)}
                                className="flex cursor-pointer items-center gap-4 rounded-2xl border border-foreground/10 p-2 text-left hover:bg-surface-hover disabled:cursor-wait"
                            >
                                <span className="relative grid aspect-video w-1/3 shrink-0 place-items-center overflow-hidden rounded-lg bg-surface-active text-2xl text-muted-foreground">
                                    {skillGlyph(skill.skillName)}
                                    <span className="absolute inset-0">
                                        <SkillShowcaseCover media={skill.showcaseMedia ?? []} variant="card" />
                                    </span>
                                </span>
                                <span className="min-w-0">
                                    <strong className="block truncate">{skill.skillName}</strong>
                                    <span className="mt-1 line-clamp-2 text-xs text-muted-foreground">{skill.description}</span>
                                    <span className="mt-2 block text-xs">{installing === skill.skillId ? "正在添加…" : skill.isAdded ? "使用技能" : "添加并使用"}</span>
                                </span>
                            </button>
                        ))}
                    </div>
                    <div className="flex justify-center py-6" role="status">
                        {query.isError ? (
                            <Button onClick={() => void (query.isFetchNextPageError ? query.fetchNextPage() : query.refetch())}>加载失败，重试</Button>
                        ) : query.hasNextPage ? (
                            <Button loading={query.isFetchingNextPage} onClick={() => void query.fetchNextPage()}>
                                加载更多
                            </Button>
                        ) : !query.isPending && !items.length ? (
                            scope === "mine" && !keyword ? (
                                <div className="mt-10 flex flex-col items-center gap-3 text-muted-foreground">
                                    <FolderOpen size={52} />
                                    当前暂无 Skill
                                </div>
                            ) : (
                                "暂无匹配的技能"
                            )
                        ) : null}
                    </div>
                </div>
            </AppModal>
            {importing && (
                <StudioSkillImport
                    onClose={() => setImporting(false)}
                    onImported={() => {
                        setImporting(false);
                        setSearch("");
                        void client.invalidateQueries({ queryKey: ["studio-skills", getActiveUserScope()] });
                    }}
                />
            )}
        </>
    );
}
