import { useRef, useState } from "react";
import { App, Button } from "antd";
import { FileUp, FolderOpen } from "lucide-react";
import { AppModal } from "@/components/ui/product/app-modal";
import { importPrivateSkill } from "@/services/api/skills";
import { studioSkillFile } from "./studio-skill-file";

export function StudioSkillImport({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
    const picker = useRef<HTMLInputElement>(null);
    const folder = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const { message } = App.useApp();
    async function select(input: HTMLInputElement) {
        const files = Array.from(input.files || []);
        input.value = "";
        if (!files.length) return;
        setFile(null);
        setError("");
        setBusy(true);
        try {
            setFile(await studioSkillFile(files));
        } catch (e) {
            setError(e instanceof Error ? e.message : "读取技能文件失败");
        } finally {
            setBusy(false);
        }
    }
    async function submit() {
        if (!file || busy) return;
        setBusy(true);
        setError("");
        try {
            const { skill } = await importPrivateSkill(file);
            message.success("已导入「" + skill.skillName + "」");
            onImported();
        } catch (e) {
            setError(e instanceof Error ? e.message : "导入失败，请重试");
        } finally {
            setBusy(false);
        }
    }
    return (
        <AppModal
            open
            centered
            width={490}
            title="导入已有 Skill"
            okText="确认导入"
            onOk={() => void submit()}
            confirmLoading={busy}
            okButtonProps={{ disabled: !file || busy }}
            onCancel={() => {
                if (!busy) onClose();
            }}
            cancelButtonProps={{ disabled: busy }}
        >
            <p className="mt-4 text-sm text-muted-foreground">导入 Markdown、ZIP 或包含 SKILL.md 的文件夹。技能仅自己可见，使用时输入 / 调用。</p>
            <div className="my-4 flex flex-wrap gap-3">
                <Button disabled={busy} icon={<FileUp size={16} />} onClick={() => picker.current?.click()}>
                    选择文件
                </Button>
                <Button disabled={busy} icon={<FolderOpen size={16} />} onClick={() => folder.current?.click()}>
                    选择文件夹
                </Button>
                <input type="file" hidden ref={picker} accept=".md,.markdown,.zip" onChange={(e) => void select(e.currentTarget)} />
                <input type="file" hidden multiple ref={folder} {...{ webkitdirectory: "" }} onChange={(e) => void select(e.currentTarget)} />
            </div>
            <p className="text-xs text-muted-foreground">技能包上限 20 MB。文件夹内的非隐藏文件会一起上传，请先移除无关或敏感文件。</p>
            {file && (
                <p className="mt-3 break-all" role="status">
                    {file.name} · {Math.ceil(file.size / 1024)} KB
                </p>
            )}
            {error && (
                <p role="alert" className="mt-3 text-red-500">
                    {error}
                </p>
            )}
        </AppModal>
    );
}
