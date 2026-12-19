import { useState } from "react";
import { Popover, Select, Switch, Tooltip } from "antd";
import { Box, Check, Image, Plus, Proportions, RectangleHorizontal, Video } from "lucide-react";
import type { AgentMediaModels } from "@/services/api/agent";
import { resolveGenerationSelection, selectionForConfig } from "@/lib/canvas/generation-contract";
import { modelCapabilityConfigFor } from "@/lib/model-capabilities";
import { modelDisplayName, modelOptionName, resolveModelChannel, selectableModelsByCapability, useEffectiveConfig } from "@/stores/use-config-store";

const kinds = { video: "视频", image: "图片" } as const;

export function StudioModelPicker({ value, onChange, open, onOpenChange }: { value: AgentMediaModels; onChange: (next: AgentMediaModels) => void; open: boolean; onOpenChange: (open: boolean) => void }) {
    const config = useEffectiveConfig();
    const [kind, setKind] = useState<keyof typeof kinds>("video");
    const current = value[kind];
    const selected = resolveGenerationSelection(config, current?.selection);
    const choices = selectableModelsByCapability(config, kind).flatMap((model) => {
        const channel = resolveModelChannel(config, model);
        const cost = channel.modelCosts?.find((item) => item.model === modelOptionName(model));
        if (channel.enabled === false || channel.scope !== "system" || cost?.available === false || (kind === "video" && cost?.capabilityConfig?.video?.processing)) return [];
        const selection = selectionForConfig({ ...config, model });
        return selection ? [{ model, selection, name: modelDisplayName(config, model), description: cost?.description }] : [];
    });
    const caps = selected ? modelCapabilityConfigFor(config, selected) : undefined;
    const sizes = kind === "image" ? caps?.image?.size.values : caps?.video?.ratios;
    const resolutions = kind === "image" ? (caps?.image?.resolution.supported ? caps.image.resolution.values : []) : caps?.video?.resolutions;
    const Icon = kind === "video" ? Video : Image;
    function toggleAuto(auto: boolean) {
        const next = { ...value };
        if (auto) delete next[kind];
        else if (choices[0]) next[kind] = { selection: choices[0].selection };
        onChange(next);
    }
    function option(key: "size" | "resolution", options: string[] | undefined, label: string) {
        const values = Array.from(new Set(options?.filter((item) => item && item !== "auto")));
        return (
            <Select
                aria-label={label}
                variant="borderless"
                disabled={!selected || !values.length}
                value={current?.[key] || ""}
                getPopupContainer={(el) => el.parentElement!}
                onChange={(choice) => {
                    if (current) onChange({ ...value, [kind]: { ...current, [key]: choice || undefined } });
                }}
                options={[{ label: "自动", value: "" }, ...values.map((v) => ({ label: v, value: v }))]}
            />
        );
    }
    return (
        <Popover
            open={open}
            onOpenChange={onOpenChange}
            placement="top"
            trigger="click"
            arrow={false}
            content={
                <section className="studio-model-panel" aria-label="生成模型设置">
                    <header>
                        <strong>生成模型设置</strong>
                        <label>
                            智能匹配
                            <Switch size="small" aria-label="智能匹配" checked={!current} disabled={!choices.length && !current} onChange={toggleAuto} />
                        </label>
                    </header>
                    <div className="studio-model-tabs">
                        {(["video", "image"] as const).map((key) => (
                            <button type="button" key={key} aria-pressed={kind === key} onClick={() => setKind(key)}>
                                {kinds[key]}
                            </button>
                        ))}
                    </div>
                    <div className="studio-model-list" key={kind}>
                        {choices.map(({ model, selection, name, description }) => (
                            <button
                                type="button"
                                key={model}
                                aria-pressed={selected === model}
                                onClick={() => {
                                    if (model !== selected) onChange({ ...value, [kind]: { selection } });
                                }}
                            >
                                <span>
                                    <Icon size={17} />
                                </span>
                                <div>
                                    {name}
                                    {description && <small>{description}</small>}
                                </div>
                                {selected === model && <Check size={16} />}
                            </button>
                        ))}
                        {!choices.length && <p role="status">暂无可用的{kinds[kind]}生成模型</p>}
                    </div>
                    <footer>
                        <label>
                            <RectangleHorizontal size={16} />
                            {option("size", sizes, "画面尺寸")}
                        </label>
                        <label>
                            <Proportions size={16} />
                            {option("resolution", resolutions, "分辨率")}
                        </label>
                    </footer>
                </section>
            }
        >
            <button type="button" aria-label="选择模型" aria-expanded={open} aria-haspopup="dialog" className="studio-model-trigger" data-custom={!!(value.image || value.video)}>
                <Tooltip title={open ? null : "选择模型"}>
                    <Box />
                </Tooltip>
                {value.image || value.video ? <Check /> : <Plus />}
            </button>
        </Popover>
    );
}
