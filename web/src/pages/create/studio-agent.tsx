import { referenceFile, type StudioReference } from "./studio-references";
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { App, Dropdown, Tooltip } from "antd";
import { ArrowUp, AtSign, Folder, Plus, Slash, X, Check, FilePlus2, FolderOpen, Hand, WandSparkles, Upload } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import type { AgentMediaModels } from "@/services/api/agent";
import { StudioModelPicker } from "./studio-model-picker";
import { insertStudioSkill, studioSkillSearch, type SkillSearch } from "./studio-skill-search";
import { Link, useLocation } from "react-router";
import type { InsertAssetPayload } from "@/components/canvas/asset-picker-modal";
import { AGENT_ATTACHMENT_MAX, checkAgentAttachmentFiles, agentAttachmentFileKey } from "@/lib/canvas/agent-composer-attachments";
import type { StudioEntry, StudioGenerationMode } from "@/lib/canvas/studio-entry";
import { AGENT_PROMPT_MAX_CHARS, agentTextLength } from "@/lib/canvas/agent-outbox";
import { useAuthEntry } from "@/hooks/use-auth-entry";
import { addSkill, type Skill } from "@/services/api/skills";
import { useUserStore } from "@/stores/use-user-store";
const Assets = lazy(() => import("@/components/canvas/asset-picker-modal").then((m) => ({ default: m.AssetPickerModal })));
const SkillPicker = lazy(() => import("./studio-skill-picker"));
const SkillMenu = lazy(() => import("./studio-skill-menu"));

const generationModes = [
    { key: "request_approval", label: "手动生成", description: "修改画布前先询问", icon: Hand },
    { key: "auto", label: "自动生成", description: "预算内自动执行，图片和视频仍需确认", icon: WandSparkles },
] as const;

function AgentHint({ skills }: { skills: boolean }) {
    return (
        <>
            描述想法、上传参考图
            {skills && (
                <>
                    或输入 <kbd>/</kbd> 调用技能
                </>
            )}
            ，让 Agent 帮你开始画布创作
        </>
    );
}

function CanvasTools({
    mode,
    setMode,
    upload,
    browse,
    models,
    setModels,
    skills,
}: {
    mode: StudioGenerationMode;
    setMode: (mode: StudioGenerationMode) => void;
    upload: () => void;
    browse: () => void;
    models: AgentMediaModels;
    setModels: (models: AgentMediaModels) => void;
    skills?: () => void;
}) {
    const [menu, setMenu] = useState<"files" | "mode" | "models" | null>(null);
    const current = generationModes[mode === "auto" ? 1 : 0];
    return (
        <>
            <Dropdown
                trigger={["click"]}
                placement="top"
                open={menu === "files"}
                onOpenChange={(show) => setMenu(show ? "files" : null)}
                menu={{
                    items: [
                        { key: "upload", icon: <Upload size={16} />, label: "上传文件", onClick: upload },
                        { key: "assets", icon: <FolderOpen size={16} />, label: "从资产库添加", onClick: browse },
                    ],
                    style: { minWidth: 190 },
                }}
            >
                <button type="button" aria-label="添加附件" aria-haspopup="menu" aria-expanded={menu === "files"}>
                    <Tooltip title={menu ? null : "添加附件"}>
                        <Plus />
                    </Tooltip>
                </button>
            </Dropdown>
            <StudioModelPicker open={menu === "models"} onOpenChange={(show) => setMenu(show ? "models" : null)} value={models} onChange={setModels} />
            {skills && (
                <Tooltip title="Skill">
                    <button type="button" aria-label="技能" aria-haspopup="dialog" onClick={skills}>
                        <FilePlus2 />
                    </button>
                </Tooltip>
            )}
            <Dropdown
                trigger={["click"]}
                placement="top"
                open={menu === "mode"}
                onOpenChange={(show) => setMenu(show ? "mode" : null)}
                menu={{
                    items: generationModes.map(({ key, icon: Icon, label, description }) => ({
                        key,
                        onClick: () => setMode(key),
                        label: (
                            <div className="studio-generation-option">
                                <Icon size={16} />
                                <span>{label}</span>
                                {mode === key && <Check size={15} aria-label="已选中" />}
                                <small>{description}</small>
                            </div>
                        ),
                    })),
                }}
            >
                <button type="button" aria-label={current.label} aria-haspopup="menu" aria-expanded={menu === "mode"}>
                    <Tooltip title={menu ? null : current.label}>
                        <current.icon />
                    </Tooltip>
                </button>
            </Dropdown>
        </>
    );
}

function FileThumb({ file }: { file: File }) {
    const [url, setUrl] = useState("");
    useEffect(() => {
        const src = URL.createObjectURL(file);
        setUrl(src);
        return () => URL.revokeObjectURL(src);
    }, [file]);
    return url ? <img src={url} alt={file.name} /> : null;
}
export function StudioAgent({
    open,
    skills,
    loadSkills,
    canUseSkills,
    expanded = false,
    chat,
}: {
    chat?: { text: string; setText: (s: string) => void; menu: React.ReactNode; refs: StudioReference[]; setRefs: (refs: StudioReference[]) => void; history: React.ReactNode };
    open: (entry: StudioEntry) => void;
    skills: Skill[];
    loadSkills: () => void;
    canUseSkills: boolean;
    expanded?: boolean;
}) {
    const user = useUserStore((s) => s.user);
    const location = useLocation();
    const [active, setActive] = useState(expanded);
    // 首页可能重新挂载多次。仅记住来源历史记录，直到用户收起输入框，不存提示词和文件。
    const returnKey = !chat && user ? "studio.returnToComposer." + user.id : "";
    const source = location.pathname + ":" + location.key;
    useEffect(() => {
        if (!returnKey) return;
        try {
            if (sessionStorage.getItem(returnKey) === source) setActive(true);
        } catch {
            // 禁用会话存储时仍可点击展开。
        }
    }, [returnKey, source]);
    const collapseComposer = useCallback(() => {
        setActive(false);
        if (!returnKey) return;
        try {
            if (sessionStorage.getItem(returnKey) === source) sessionStorage.removeItem(returnKey);
        } catch {
            // 存储不可用时仍可收起。
        }
    }, [returnKey, source]);
    const [localText, setLocalText] = useState("");
    const text = chat?.text ?? localText;
    const setText = chat?.setText ?? setLocalText;
    const [preparing, setPreparing] = useState(false);
    const [files, setFiles] = useState<File[]>([]);
    const [assets, setAssets] = useState<InsertAssetPayload[]>([]);
    const [library, setLibrary] = useState(false);
    const [skillRange, setSkillRange] = useState<SkillSearch | null>(null);
    const [search, setSearch] = useState<SkillSearch | null>(null);
    const [installing, setInstalling] = useState("");
    const [models, setModels] = useState<AgentMediaModels>({});
    const [chatSettingsOpen, setChatSettingsOpen] = useState(false);
    const queryClient = useQueryClient();
    const keyboard = useRef<((key: string) => boolean) | null>(null);
    const [generationMode, setGenerationMode] = useState<StudioGenerationMode>("request_approval");
    const { openAuth } = useAuthEntry();
    const root = useRef<HTMLDivElement>(null);
    const input = useRef<HTMLTextAreaElement>(null);
    const picker = useRef<HTMLInputElement>(null);
    const { message } = App.useApp();
    const showSkills = canUseSkills || !user;
    const focusInput = () => requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
    useEffect(() => {
        const el = picker.current;
        el?.addEventListener("cancel", focusInput);
        return () => el?.removeEventListener("cancel", focusInput);
    }, []);
    const empty = !text.trim() && !files.length && !assets.length && !chat?.refs.length;
    useEffect(() => {
        if (!active || expanded || !empty || library || skillRange) return;
        const collapse = (event: PointerEvent) => {
            const target = event.target;
            if (!(target instanceof Element) || root.current?.contains(target) || target.closest(".ant-dropdown, .ant-modal-root, .ant-popover, .ant-select-dropdown, [role=dialog]")) return;
            collapseComposer();
        };
        document.addEventListener("pointerdown", collapse);
        return () => document.removeEventListener("pointerdown", collapse);
    }, [active, expanded, empty, library, skillRange, collapseComposer]);
    const expand = () => {
        setActive(true);
        loadSkills();
        focusInput();
    };
    function addFiles(list: FileList | null) {
        if (!list?.length) return;
        expand();
        const check = checkAgentAttachmentFiles(Array.from(list), {
            existingCount: files.length + assets.length + (chat?.refs.length ?? 0),
            existingKeys: new Set([...files, ...(chat?.refs.flatMap((ref) => (ref.file ? [ref.file] : [])) ?? [])].map(agentAttachmentFileKey)),
            maxBytes: Math.max(1, useUserStore.getState().runtimeLimits.resourceUploadMB || 50) * 1024 * 1024,
        });
        if (check.problems.length) message.warning(check.problems.join("；"));
        if (chat) chat.setRefs([...chat.refs, ...check.accepted.map((file) => ({ file, name: file.name, url: "" }))]);
        else setFiles([...files, ...check.accepted]);
    }
    const submit = async () => {
        if (preparing || empty || installing) return;
        if (!chat && text.trim() === "/") return openSkills();
        if (!chat && agentTextLength(text.trim()) > AGENT_PROMPT_MAX_CHARS) {
            message.warning(`单条消息最多 ${AGENT_PROMPT_MAX_CHARS} 字`);
            return;
        }
        if (files.length + assets.length + (chat?.refs.length ?? 0) > AGENT_ATTACHMENT_MAX) {
            message.warning("参考素材过多，请移除部分素材");
            return;
        }
        setPreparing(true);
        try {
            const references = chat ? await Promise.all(chat.refs.map(referenceFile)) : [];
            if (returnKey) {
                try {
                    sessionStorage.setItem(returnKey, source);
                } catch {
                    // 展开偏好不可写不影响创建画布。
                }
            }
            const mediaModels = models.image || models.video ? models : undefined;
            // 画布仅在确认草稿时读取指定的媒体模型。默认对话仍沿用原来的提示词预填。
            open({ kind: "agent", prompt: text.trim() || "请根据这些参考素材设计画布创作方案", files: [...references, ...files], assets, ...((!chat || mediaModels) && { generationMode, mediaModels }) });
        } catch (error) {
            message.error(error instanceof Error ? error.message : "无法添加参考素材");
        } finally {
            setPreparing(false);
        }
    };
    const names = [...files.map((f) => f.name), ...assets.map((a) => a.title)];
    const slash = chat && canUseSkills && text.endsWith("/");
    const mention = text.endsWith("@");
    function insert(label: string) {
        setText(text.slice(0, -1) + label + " ");
        input.current?.focus();
    }
    function browse() {
        if (!user) openAuth({ preferDialog: true });
        else setLibrary(true);
    }
    function openSkills() {
        if (!canUseSkills) return openAuth({ preferDialog: true });
        const start = input.current?.selectionStart ?? text.length;
        setSkillRange(search ?? studioSkillSearch(text, start) ?? { start, end: input.current?.selectionEnd ?? start, keyword: "" });
        setSearch(null);
    }
    function applyText(value: string, caret: number) {
        setText(value);
        setSkillRange(null);
        setSearch(null);
        requestAnimationFrame(() => {
            input.current?.focus();
            input.current?.setSelectionRange(caret, caret);
        });
    }
    async function chooseSkill(skill: Skill) {
        const range = skillRange || search;
        if (!range || installing) return;
        try {
            if (!skill.isAdded) {
                setInstalling(skill.skillId);
                skill = (await addSkill(skill.skillId)).skill;
                void queryClient.invalidateQueries({ queryKey: ["studio-skills"] });
            }
            const { value, caret } = insertStudioSkill(text, range.start, range.end, skill.skillName);
            applyText(value, caret);
        } catch (error) {
            message.error(error instanceof Error ? error.message : "添加技能失败");
        } finally {
            setInstalling("");
        }
    }
    function updateSearch(el: HTMLTextAreaElement) {
        if (!chat && showSkills) setSearch(el.selectionStart === el.selectionEnd ? studioSkillSearch(el.value, el.selectionStart) : null);
    }
    return (
        <div
            ref={root}
            className={"studio-agent" + (active ? " is-open" : "")}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
                e.preventDefault();
                addFiles(e.dataTransfer.files);
            }}
        >
            {!active ? (
                <button type="button" className="studio-ask" onClick={expand} aria-label="展开 Agent 生成器">
                    <i className="studio-orb" />
                    <span>{text || names.join("、") || <AgentHint skills={showSkills} />}</span>
                    <ArrowUp />
                </button>
            ) : (
                <>
                    {names.length > 0 && (
                        <div className="studio-files">
                            {names.map((name, i) => (
                                <span key={i}>
                                    {files[i] && <FileThumb file={files[i]} />}
                                    <small>{name}</small>
                                    <button aria-label={"移除 " + name} onClick={() => (i < files.length ? setFiles(files.filter((_, n) => n !== i)) : setAssets(assets.filter((_, n) => n !== i - files.length)))}>
                                        <X />
                                    </button>
                                </span>
                            ))}
                        </div>
                    )}
                    <div className="studio-agent-editor">
                        {!chat && !text && (
                            <span aria-hidden="true" className="studio-agent-hint">
                                <AgentHint skills={showSkills} />
                            </span>
                        )}
                        <textarea
                            ref={input}
                            value={text}
                            aria-label="画布创作想法"
                            aria-controls={search ? "studio-skill-list" : undefined}
                            aria-autocomplete={chat ? undefined : "list"}
                            readOnly={!!installing}
                            placeholder={chat ? "一句话描述你的需求或创意，让 Agent 帮你创作" : undefined}
                            onChange={(e) => {
                                setText(e.target.value);
                                updateSearch(e.currentTarget);
                            }}
                            onSelect={(e) => {
                                if (search) updateSearch(e.currentTarget);
                            }}
                            onClick={(e) => updateSearch(e.currentTarget)}
                            onFocus={loadSkills}
                            onPaste={(e) => {
                                if (e.clipboardData.files.length) {
                                    e.preventDefault();
                                    addFiles(e.clipboardData.files);
                                }
                            }}
                            onKeyDown={(e) => {
                                if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                                if (search && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey) {
                                    if (keyboard.current?.(e.key) || ["ArrowUp", "ArrowDown", "Enter", "Tab", "Escape"].includes(e.key)) {
                                        e.preventDefault();
                                        if (e.key === "Escape") setSearch(null);
                                        return;
                                    }
                                }
                                if (e.key === "Escape" && !expanded) {
                                    collapseComposer();
                                    requestAnimationFrame(() => root.current?.querySelector<HTMLButtonElement>(".studio-ask")?.focus());
                                }
                                if (e.key === "Enter" && !e.shiftKey) {
                                    e.preventDefault();
                                    void submit();
                                }
                            }}
                        />
                    </div>
                    {search && input.current && !skillRange && (
                        <Suspense fallback={null}>
                            <SkillMenu input={input.current} search={search} keyboard={keyboard} installed={skills} canUseSkills={canUseSkills} busy={!!installing} close={() => setSearch(null)} showAll={openSkills} choose={chooseSkill} />
                        </Suspense>
                    )}
                    {slash && (
                        <div className="studio-choices">
                            {skills.map((s) => (
                                <button key={s.skillId} onClick={() => insert("请使用「" + s.skillName + "」技能")}>
                                    {s.skillName}
                                </button>
                            ))}
                            <Link to="/skills">浏览技能库</Link>
                        </div>
                    )}
                    {mention && (
                        <div className="studio-choices">
                            {names.map((n, i) => (
                                <button key={i} onClick={() => insert("参考素材 " + (i + 1) + "「" + n + "」")}>
                                    {n}
                                </button>
                            ))}
                            {!names.length && <button onClick={() => picker.current?.click()}>添加参考图</button>}
                        </div>
                    )}
                    <div className="studio-agent-foot">
                        {chat ? (
                            <>
                                <button aria-label="添加参考图" onClick={() => picker.current?.click()}>
                                    <Plus />
                                </button>
                                {chat.menu}
                                <StudioModelPicker chat open={chatSettingsOpen} onOpenChange={setChatSettingsOpen} value={models} onChange={setModels} />
                                {chat.history}
                                {user && (
                                    <button aria-label="素材库" title="素材库" onClick={() => setLibrary(true)}>
                                        <Folder />
                                    </button>
                                )}
                                {canUseSkills && (
                                    <button
                                        aria-label="技能"
                                        title="技能"
                                        onClick={() => {
                                            setText(text + "/");
                                            input.current?.focus();
                                        }}
                                    >
                                        <Slash />
                                    </button>
                                )}
                                <button
                                    aria-label="引用参考素材"
                                    title="引用参考素材"
                                    onClick={() => {
                                        setText(text + "@");
                                        input.current?.focus();
                                    }}
                                >
                                    <AtSign />
                                </button>
                            </>
                        ) : (
                            <CanvasTools mode={generationMode} setMode={setGenerationMode} upload={() => picker.current?.click()} browse={browse} skills={showSkills ? openSkills : undefined} models={models} setModels={setModels} />
                        )}
                        <button className="studio-send" aria-label="进入画布继续创作" title="进入画布，确认后发送" disabled={preparing || empty || !!installing} onClick={submit}>
                            <ArrowUp />
                        </button>
                    </div>
                </>
            )}
            <input
                hidden
                ref={picker}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp,image/gif"
                onChange={(e) => {
                    addFiles(e.target.files);
                    e.target.value = "";
                }}
            />
            {skillRange && canUseSkills && (
                <Suspense fallback={null}>
                    <SkillPicker
                        installing={installing}
                        initialSearch={skillRange.keyword}
                        onChoose={chooseSkill}
                        onCreate={() => {
                            const prefix = text.slice(0, skillRange.start) + "请和我一起创建一个新技能，先了解我的需求，最后输出可导入的 SKILL.md。";
                            applyText(prefix + text.slice(skillRange.end), prefix.length);
                        }}
                        onClose={() => {
                            setSkillRange(null);
                            focusInput();
                        }}
                    />
                </Suspense>
            )}
            {library && user && (
                <Suspense fallback={null}>
                    <Assets
                        open
                        onClose={() => {
                            setLibrary(false);
                            focusInput();
                        }}
                        onInsert={(a) => {
                            if (names.length + a.length + (chat?.refs.length ?? 0) > AGENT_ATTACHMENT_MAX) {
                                message.warning("最多添加 9 个参考素材");
                                return;
                            }
                            setAssets([...assets, ...a]);
                            setLibrary(false);
                            focusInput();
                        }}
                    />
                </Suspense>
            )}
        </div>
    );
}
