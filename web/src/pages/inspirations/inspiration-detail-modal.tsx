import { StudioModeMenu, type StudioMode, type RemixOptions } from "../create/studio-mode-menu";
import { ReferenceStrip, type StudioReference } from "../create/studio-references";
import { useEffectiveConfig, modelDisplayName, selectableModelsByCapability } from "@/stores/use-config-store";
import { fillablePrompt } from "@/lib/inspirations/resolve";
import { previewFor } from "../create/studio-works";
import { Button } from "antd";
import { Copy, ExternalLink, Heart, Pencil, Trash2, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { Tooltip } from "@/components/ui/base/tooltip";
import { AppModal } from "@/components/ui/product/app-modal";
import { MediaPlaceholder } from "@/components/ui/product/media-placeholder";
import { catalogIdOf, inspirationSourceOf, type CreationInspiration } from "@/lib/inspirations/catalog";
import { isCustomInspiration } from "@/lib/inspirations/resolve";
import { modeLabels } from "@/pages/create/creation-types";
import { useUserStore } from "@/stores/use-user-store";

function MetaRow({ label, children }: { label: string; children: React.ReactNode }) {
    return (
        <div className="flex min-w-0 items-baseline gap-3 text-xs leading-5">
            <span className="w-12 shrink-0 text-foreground/45">{label}</span>
            <span className="min-w-0 flex-1 text-foreground/78">{children}</span>
        </div>
    );
}

export function InspirationDetailModal({
    item,
    categoryLabel,
    favorite,
    onClose,
    onUse,
    onStep,
    onEdit,
    onDelete,
    onToggleFavorite,
    onCopy,
}: {
    item: CreationInspiration | null;
    categoryLabel: (item: CreationInspiration) => string;
    favorite: boolean;
    onClose: () => void;
    onUse: (item: CreationInspiration, options: RemixOptions) => void;
    onStep?: (delta: number) => void;
    onEdit: (item: CreationInspiration) => void;
    onDelete: (item: CreationInspiration) => void;
    onToggleFavorite: (item: CreationInspiration) => void;
    onCopy: (text: string, label: string) => void;
}) {
    const showSources = useUserStore((state) => state.features.inspirationSourcesVisible);
    const [usingPrompt, setUsingPrompt] = useState(false);
    const config = useEffectiveConfig();
    const [images, setImages] = useState<StudioReference[]>([]);
    const [draft, setDraft] = useState("");
    const [mode, setMode] = useState<StudioMode>("video");
    const [model, setModel] = useState("");
    useEffect(() => {
        setImages(item?.referenceImages || []);
        setDraft(item ? fillablePrompt(item) : "");
        setMode(item?.mode || "video");
        setModel("");
    }, [item]);
    const models = mode === "agent" ? [] : selectableModelsByCapability(config, mode);
    const source = item ? inspirationSourceOf(item) : null;
    const custom = item ? isCustomInspiration(catalogIdOf(item)) : false;

    return (
        <AppModal
            open={Boolean(item)}
            onCancel={onClose}
            width="min(1440px, calc(100vw - clamp(24px, 10vw, 160px)))"
            centered
            rootClassName="studio-preview"
            title={null}
            footer={null}
            flush
            focusTriggerAfterClose={!usingPrompt}
            afterOpenChange={(visible) => {
                if (visible) setUsingPrompt(false);
            }}
        >
            {item ? (
                <div className="inspiration-detail-layout">
                    <div className="inspiration-detail-cover" key={catalogIdOf(item)}>
                        {previewFor(item) && <img className="studio-preview-blur" src={item.image} alt="" />}
                        {onStep && (
                            <>
                                <button className="studio-step" type="button" aria-label="上一个灵感" onClick={() => onStep(-1)}>
                                    <ChevronLeft />
                                </button>
                                <button className="studio-step next" type="button" aria-label="下一个灵感" onClick={() => onStep(1)}>
                                    <ChevronRight />
                                </button>
                            </>
                        )}
                        {previewFor(item) ? <video className="size-full object-contain" controls loop muted autoPlay playsInline src={previewFor(item)} poster={item.image} /> : <InspirationCover key={item.image} image={item.image} />}
                    </div>

                    <div className="inspiration-detail-panel">
                        <div className="inspiration-detail-content" key={catalogIdOf(item)}>
                            <div className="inspiration-detail-heading">
                                <div className="min-w-0">
                                    <strong>创作灵感</strong>
                                </div>
                            </div>
                            {images.length > 0 && (
                                <section className="studio-ref-area">
                                    <h3>参考素材</h3>
                                    <ReferenceStrip images={images} onChange={setImages} />
                                </section>
                            )}
                            <section className="studio-prompt">
                                <div>
                                    <h3>提示词</h3>
                                    <button type="button" aria-label="复制提示词" onClick={() => onCopy(draft, "提示词")}>
                                        <Copy size={14} />
                                    </button>
                                </div>
                                <textarea aria-label="编辑提示词" value={draft} onChange={(event) => setDraft(event.target.value)} />
                            </section>
                            <details className="studio-meta">
                                <summary>{item.title}</summary>
                                <div className="inspiration-detail-heading">
                                    <div className="min-w-0">
                                        <h2 className="text-[var(--fs-heading,16px)] font-semibold leading-6 text-foreground">{item.title}</h2>
                                        {item.description ? <p className="mt-1 text-xs leading-5 text-foreground/58">{item.description}</p> : null}
                                    </div>
                                    <div className="inspiration-detail-actions flex shrink-0 items-center gap-2">
                                        <Tooltip title={favorite ? "取消收藏" : "收藏"}>
                                            <button type="button" data-icon-only className="inspiration-icon-button" aria-label={favorite ? "取消收藏灵感" : "收藏灵感"} aria-pressed={favorite} onClick={() => onToggleFavorite(item)}>
                                                <span aria-hidden="true">
                                                    <Heart className="size-4" fill={favorite ? "currentColor" : "none"} />
                                                </span>
                                            </button>
                                        </Tooltip>
                                        <Tooltip title="编辑">
                                            <button type="button" data-icon-only className="inspiration-icon-button" aria-label="编辑灵感" onClick={() => onEdit(item)}>
                                                <span aria-hidden="true">
                                                    <Pencil className="size-4" />
                                                </span>
                                            </button>
                                        </Tooltip>
                                        <Tooltip title={custom ? "删除" : "从库中隐藏"}>
                                            <button type="button" data-icon-only className="inspiration-icon-button" aria-label={custom ? "删除灵感" : "隐藏灵感"} onClick={() => onDelete(item)}>
                                                <span aria-hidden="true">
                                                    <Trash2 className="size-4" />
                                                </span>
                                            </button>
                                        </Tooltip>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2">
                                    {showSources ? (
                                        <MetaRow label="来源">
                                            {source?.name ?? (item.sourceId && item.sourceId !== "original" ? (source?.label ?? "未标注来源") : "原创")}
                                            {item.credit ? ` · ${item.credit}` : ""}
                                        </MetaRow>
                                    ) : null}
                                    <MetaRow label="分类">{categoryLabel(item)}</MetaRow>
                                    <MetaRow label="类型">
                                        {modeLabels[item.mode]}
                                        {item.ratio ? ` · ${item.ratio}` : ""}
                                    </MetaRow>
                                    {item.tags?.length ? (
                                        <MetaRow label="标签">
                                            <span className="flex flex-wrap gap-2">
                                                {item.tags.map((tag) => (
                                                    <span key={tag} className="inspiration-chip">
                                                        {tag}
                                                    </span>
                                                ))}
                                            </span>
                                        </MetaRow>
                                    ) : null}
                                    {showSources && item.sourceUrl ? (
                                        <MetaRow label="原页">
                                            <a className="inline-flex items-center gap-1 text-primary hover:underline" href={item.sourceUrl} target="_blank" rel="noreferrer">
                                                查看上游内容 <ExternalLink className="size-3" />
                                            </a>
                                        </MetaRow>
                                    ) : null}
                                </div>

                                {item.promptZh && item.prompt !== item.promptZh ? <PromptSection label="提示词 · 原文" text={item.prompt} onCopy={onCopy} /> : null}
                            </details>
                        </div>
                        <div className="inspiration-detail-footer">
                            <div className="studio-preview-settings">
                                <StudioModeMenu
                                    mode={mode}
                                    onChange={(next) => {
                                        setMode(next);
                                        setModel("");
                                    }}
                                />
                                {mode !== "agent" && (
                                    <select aria-label="生成模型" value={model} onChange={(event) => setModel(event.target.value)}>
                                        <option value="">自定义</option>
                                        {models.map((name) => (
                                            <option key={name} value={name}>
                                                {modelDisplayName(config, name)}
                                            </option>
                                        ))}
                                    </select>
                                )}
                            </div>
                            <button
                                type="button"
                                className="studio-confirm"
                                disabled={!draft.trim()}
                                onClick={() => {
                                    setUsingPrompt(true);
                                    onUse({ ...item, prompt: draft, promptZh: undefined }, { images, mode, model });
                                }}
                            >
                                做同款
                            </button>
                        </div>
                    </div>
                </div>
            ) : null}
        </AppModal>
    );
}

export function InspirationCover({ image, defer = false }: { image: string; defer?: boolean }) {
    const imgRef = useRef<HTMLImageElement>(null);
    const [nearViewport, setNearViewport] = useState(false);
    const [failed, setFailed] = useState(false);
    const shouldLoad = !defer || nearViewport || typeof IntersectionObserver === "undefined";

    useEffect(() => {
        const target = imgRef.current;
        if (shouldLoad || !target) return;
        // Assign src near the card so the browser's larger native prefetch window
        // doesn't request distant covers before the user reaches them.
        const observer = new IntersectionObserver(
            (entries) => {
                if (entries.some((entry) => entry.isIntersecting)) {
                    setNearViewport(true);
                    observer.disconnect();
                }
            },
            { rootMargin: "120px 0px" },
        );
        observer.observe(target);
        return () => observer.disconnect();
    }, [shouldLoad]);

    return failed ? <MediaPlaceholder failed /> : <img ref={imgRef} src={shouldLoad ? image : undefined} alt="" loading={defer ? "lazy" : "eager"} decoding="async" referrerPolicy="no-referrer" onError={() => setFailed(true)} />;
}

function PromptSection({ label, text, onCopy }: { label: string; text: string; onCopy: (text: string, label: string) => void }) {
    return (
        <section className="flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-medium text-foreground/58">{label}</h3>
                <Button size="small" icon={<Copy className="size-3.5" />} onClick={() => onCopy(text, label)}>
                    复制
                </Button>
            </div>
            <div className="inspiration-prompt-block">{text}</div>
        </section>
    );
}
