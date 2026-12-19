import { Dropdown } from "antd";
import { Orbit, Video, ImagePlus, MessageSquareText, ChevronDown, Check } from "lucide-react";
import type { CreationMode } from "./creation-types";
import type { StudioReference } from "./studio-references";

export type StudioMode = CreationMode | "agent";
export type RemixOptions = { images: StudioReference[]; mode: StudioMode; model?: string };
const modes = [
    { key: "agent", label: "Agent", icon: Orbit },
    { key: "video", label: "视频生成", icon: Video },
    { key: "image", label: "图片生成", icon: ImagePlus },
    { key: "text", label: "文本生成", icon: MessageSquareText },
] as const;

export function StudioModeMenu({ mode, onChange, disabled = false }: { mode: StudioMode; onChange: (mode: StudioMode) => void; disabled?: boolean }) {
    const active = modes.find((option) => option.key === mode) ?? modes[0];
    return (
        <Dropdown
            trigger={["click"]}
            placement="topLeft"
            classNames={{ root: "studio-mode-popup" }}
            disabled={disabled}
            menu={{
                selectable: true,
                selectedKeys: [mode],
                items: [
                    {
                        type: "group",
                        label: "创作模式",
                        children: modes.map(({ key, label, icon: Icon }) => ({
                            key,
                            icon: <Icon size={16} />,
                            label: (
                                <span className="studio-option">
                                    {label}
                                    {key === mode && <Check size={14} />}
                                </span>
                            ),
                            onClick: () => onChange(key),
                        })),
                    },
                ],
            }}
        >
            <button type="button" className="studio-mode-trigger" aria-label={"创作模式 " + active.label} aria-haspopup="menu" disabled={disabled}>
                <active.icon size={17} />
                {active.label}
                <ChevronDown size={12} />
            </button>
        </Dropdown>
    );
}
