import { useEffect, useRef, useState } from "react";
import { App, InputNumber, Select, Switch } from "antd";
import { Info } from "lucide-react";
import { AppModal } from "@/components/ui/product/app-modal";
import type { StudioGenerationMode } from "@/lib/canvas/studio-entry";
import type { AgentMediaModels, AgentRun } from "@/services/api/agent";
import { resolveGenerationSelection } from "@/lib/canvas/generation-contract";
import { modelDisplayName, useEffectiveConfig } from "@/stores/use-config-store";

export type StudioSettings = {
    mediaModels?: AgentMediaModels;
    mode: StudioGenerationMode;
    reminder: number | null;
    notify: boolean;
};

export function StudioAgentConfirmation({ mode, mediaModels, blocked, onCancel, onConfirm }: { mode: StudioGenerationMode; mediaModels?: AgentMediaModels; blocked: string | null; onCancel: () => void; onConfirm: (settings: StudioSettings) => void }) {
    const config = useEffectiveConfig();
    const [automatic, setAutomatic] = useState(mode === "auto");
    const [remind, setRemind] = useState(true);
    const [amount, setAmount] = useState<number | null>(1000);
    const [notify, setNotify] = useState(false);
    const { message } = App.useApp();
    const invalid = remind && (!amount || amount <= 0 || !Number.isSafeInteger(amount));
    const notificationsAvailable = typeof Notification !== "undefined" && Notification.permission !== "denied";
    const confirm = () => {
        if (blocked || invalid) return;
        if (notify && notificationsAvailable && Notification.permission === "default") {
            void Notification.requestPermission()
                .then((permission) => {
                    if (permission !== "granted") void message.info("未获得通知权限，完成时将在页面内提醒");
                })
                .catch(() => message.info("浏览器未开启通知，完成时将在页面内提醒"));
        }
        onConfirm({ mode: automatic ? "auto" : "request_approval", mediaModels, reminder: remind ? amount : null, notify });
    };
    return (
        <AppModal title="确认创作 Agent 设置" open centered width={600} okText="确认并发送" okButtonProps={{ disabled: !!blocked || invalid }} cancelButtonProps={{ hidden: true }} onCancel={onCancel} onOk={confirm}>
            <div className="mt-4 flex items-start gap-2 rounded-xl bg-surface-active p-3">
                <Info className="mt-0.5 size-4 shrink-0 text-status-loading" />
                对话按实际用量计费，图片和视频生成另计。
            </div>
            {mediaModels &&
                Object.entries(mediaModels).map(([kind, pref]) => {
                    const model = resolveGenerationSelection(config, pref.selection);
                    return (
                        <p className="mt-2 px-3 text-sm" key={kind}>
                            {[kind === "image" ? "本轮图片模型" : "本轮视频模型", model ? modelDisplayName(config, model) : "模型不可用", pref.size, pref.resolution].filter(Boolean).join(" · ")}
                        </p>
                    );
                })}
            <div className="mt-2 flex items-center justify-between gap-4 rounded-xl bg-[color-mix(in_srgb,var(--status-warning)_12%,transparent)] p-3">
                <div>
                    <strong>自动生成</strong>
                    <p className="mt-1 text-sm text-muted-foreground">开启后，Agent 可在预算内自动修改画布。生成图片和视频仍需确认。</p>
                </div>
                <Switch aria-label="自动生成" checked={automatic} onChange={setAutomatic} />
            </div>
            <div className="flex items-center justify-between gap-4 border-b border-foreground/10 px-3 py-5">
                <div>
                    <strong>积分预算提醒</strong>
                    {remind && (
                        <div className="mt-2 flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                            本次在此画布的 Agent 消耗累计达到
                            <InputNumber aria-label="提醒积分" size="small" min={1} precision={0} value={amount} onChange={setAmount} status={invalid ? "error" : undefined} />
                            积分时提醒
                        </div>
                    )}
                </div>
                <Switch aria-label="积分预算提醒" checked={remind} onChange={setRemind} />
            </div>
            <div className="flex items-center justify-between gap-4 px-3 py-5">
                <div>
                    <strong>完成通知</strong>
                    <p className="mt-1 text-sm text-muted-foreground">{notificationsAvailable ? "开启后，浏览器会在确认发送时请求通知权限。" : "当前浏览器仅支持页面内提醒。"}</p>
                </div>
                <Select
                    aria-label="完成通知"
                    value={notify ? "on" : "off"}
                    onChange={(value) => setNotify(value === "on")}
                    options={[
                        { label: "关闭", value: "off" },
                        { label: "开启", value: "on" },
                    ]}
                />
            </div>
            {blocked && (
                <div role="status" className="mb-2 text-sm text-muted-foreground">
                    {blocked}
                </div>
            )}
        </AppModal>
    );
}

// run_status 会重放同一轮的累计结算值，只计入每一轮最后一次报告的金额。
export function useStudioAgentAlerts(scope: string, canvasId: string, run: AgentRun | null) {
    const { message } = App.useApp();
    const session = useRef<{ settings: StudioSettings; costs: Map<string, number>; completed: Set<string> } | null>(null);
    useEffect(() => {
        session.current = null;
    }, [scope, canvasId]);
    useEffect(() => {
        const active = session.current;
        if (!active || !run || run.canvasId !== canvasId || !active.costs.has(run.id)) return;
        const { settings, costs, completed } = active;
        if (settings.reminder && run.spentCredits !== undefined) {
            costs.set(run.id, run.spentCredits);
            if (Array.from(costs.values()).reduce((total, cost) => total + cost, 0) >= settings.reminder) {
                void message.warning(`本次画布 Agent 消耗已达到 ${settings.reminder} 积分`, 8);
                settings.reminder = null;
            }
        }
        if (!settings.notify || run.status !== "completed" || completed.has(run.id)) return;
        completed.add(run.id);
        const title = "画布 Agent 已完成本轮创作";
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
            try {
                new Notification(title);
                return;
            } catch {
                // 部分移动浏览器只支持通过 Service Worker 发送通知。
            }
        }
        void message.success(title);
    }, [run?.id, run?.status, run?.spentCredits, run?.canvasId, canvasId, message]);
    return (runId: string, settings?: StudioSettings) => {
        if (settings) session.current = { settings: { ...settings }, costs: new Map(), completed: new Set() };
        // 打开历史记录也会触发 run 更新，只监听实际从本页发出的轮次。
        session.current?.costs.set(runId, 0);
    };
}
