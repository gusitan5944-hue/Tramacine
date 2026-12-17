import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { App } from "antd";
import { ArrowUp, AtSign, Folder, Plus, Slash, X, Minimize2 } from "lucide-react";
import { Link } from "react-router";
import type { InsertAssetPayload } from "@/components/canvas/asset-picker-modal";
import { AGENT_ATTACHMENT_MAX, checkAgentAttachmentFiles, agentAttachmentFileKey } from "@/lib/canvas/agent-composer-attachments";
import type { StudioEntry } from "@/lib/canvas/studio-entry";
import type { Skill } from "@/services/api/skills";
import { useUserStore } from "@/stores/use-user-store";
const Assets = lazy(() => import("@/components/canvas/asset-picker-modal").then((m) => ({ default: m.AssetPickerModal })));
function FileThumb({ file }: { file: File }) {
    const [url, setUrl] = useState("");
    useEffect(() => {
        const src = URL.createObjectURL(file);
        setUrl(src);
        return () => URL.revokeObjectURL(src);
    }, [file]);
    return url ? <img src={url} alt={file.name} /> : null;
}
export function StudioAgent({ open, skills, loadSkills, canUseSkills, expanded = false }: { open: (entry: StudioEntry) => void; skills: Skill[]; loadSkills: () => void; canUseSkills: boolean; expanded?: boolean }) {
    const [active, setActive] = useState(expanded);
    const [text, setText] = useState("");
    const [files, setFiles] = useState<File[]>([]);
    const [assets, setAssets] = useState<InsertAssetPayload[]>([]);
    const [library, setLibrary] = useState(false);
    const input = useRef<HTMLTextAreaElement>(null);
    const picker = useRef<HTMLInputElement>(null);
    const { message } = App.useApp();
    const user = useUserStore((s) => s.user);
    const expand = () => {
        setActive(true);
        loadSkills();
        requestAnimationFrame(() => input.current?.focus());
    };
    function addFiles(list: FileList | null) {
        if (!list?.length) return;
        expand();
        const check = checkAgentAttachmentFiles(Array.from(list), {
            existingCount: files.length + assets.length,
            existingKeys: new Set(files.map(agentAttachmentFileKey)),
            maxBytes: Math.max(1, useUserStore.getState().runtimeLimits.resourceUploadMB || 50) * 1024 * 1024,
        });
        if (check.problems.length) message.warning(check.problems.join("；"));
        setFiles([...files, ...check.accepted]);
    }
    const submit = () => {
        if (text.trim() || files.length + assets.length) open({ kind: "agent", prompt: text.trim() || "请根据这些参考素材设计画布创作方案", files, assets });
    };
    const names = [...files.map((f) => f.name), ...assets.map((a) => a.title)];
    const slash = canUseSkills && text.endsWith("/");
    const mention = text.endsWith("@");
    function insert(label: string) {
        setText(text.slice(0, -1) + label + " ");
        input.current?.focus();
    }
    return (
        <div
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
                    <span>
                        {text || names.join("、") || (
                            <>
                                描述想法、上传参考图
                                {canUseSkills && (
                                    <>
                                        或输入 <kbd>/</kbd> 调用技能
                                    </>
                                )}
                                ，让 Agent 帮你开始画布创作
                            </>
                        )}
                    </span>
                    <ArrowUp />
                </button>
            ) : (
                <>
                    <div className="studio-agent-head">
                        <i className="studio-orb" />
                        画布 Agent
                        {!expanded && (
                            <button aria-label="收起生成器" onClick={() => setActive(false)}>
                                <Minimize2 />
                            </button>
                        )}
                    </div>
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
                    <textarea
                        ref={input}
                        value={text}
                        aria-label="画布创作想法"
                        placeholder="描述你想制作的画面、镜头或故事…"
                        onChange={(e) => setText(e.target.value)}
                        onFocus={loadSkills}
                        onPaste={(e) => {
                            if (e.clipboardData.files.length) {
                                e.preventDefault();
                                addFiles(e.clipboardData.files);
                            }
                        }}
                        onKeyDown={(e) => {
                            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                                e.preventDefault();
                                submit();
                            }
                        }}
                    />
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
                        <button onClick={() => picker.current?.click()}>
                            <Plus />
                            参考图
                        </button>
                        {user && (
                            <button onClick={() => setLibrary(true)}>
                                <Folder />
                                素材库
                            </button>
                        )}
                        {canUseSkills && (
                            <button
                                onClick={() => {
                                    setText(text + "/");
                                    input.current?.focus();
                                }}
                            >
                                <Slash />
                                技能
                            </button>
                        )}
                        <button
                            aria-label="引用参考素材"
                            onClick={() => {
                                setText(text + "@");
                                input.current?.focus();
                            }}
                        >
                            <AtSign />
                        </button>
                        <button className="studio-send" aria-label="进入画布继续创作" title="进入画布，确认后发送" disabled={!text.trim() && !names.length} onClick={submit}>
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
            {library && (
                <Suspense fallback={null}>
                    <Assets
                        open
                        onClose={() => setLibrary(false)}
                        onInsert={(a) => {
                            if (names.length + a.length > AGENT_ATTACHMENT_MAX) {
                                message.warning("最多添加 9 个参考素材");
                                return;
                            }
                            setAssets([...assets, ...a]);
                            setLibrary(false);
                        }}
                    />
                </Suspense>
            )}
        </div>
    );
}
