import { useEffect, useState } from "react";
import { App } from "antd";
import { X } from "lucide-react";
import { useUserStore } from "@/stores/use-user-store";

export type StudioReference = { name: string; url: string; file?: File };

export function referenceImageIssue(file: File) {
    const maxMB = useUserStore.getState().runtimeLimits.resourceUploadMB || 50;
    if (!/^image\/(png|jpeg|webp)$/.test(file.type) || !file.size || file.size > maxMB * 1048576) return "请选择不超过 " + maxMB + " MB 的 JPG、PNG 或 WebP 图片";
}

export async function referenceFile(ref: StudioReference) {
    if (ref.file) return ref.file;
    if (!/^\/(?:welcome|home-films)\/[\w/-]+\.(?:webp|jpe?g|png)$/i.test(ref.url)) throw new Error("请先替换无法读取的参考图");
    const response = await fetch(ref.url, { redirect: "error" });
    if (!response.ok) throw new Error("参考图加载失败，请重试或替换图片");
    const blob = await response.blob();
    if (!blob.type.startsWith("image/")) throw new Error("参考图格式不正确");
    return new File([blob], ref.name, { type: blob.type });
}

function Thumb({ image }: { image: StudioReference }) {
    const [src, setSrc] = useState("");
    useEffect(() => {
        if (!image.file) return;
        const url = URL.createObjectURL(image.file);
        setSrc(url);
        return () => URL.revokeObjectURL(url);
    }, [image.file]);
    return <img src={(image.file ? src : image.url) || undefined} alt={image.name} />;
}

export function ReferenceStrip({ images, onChange, disabled = false }: { images: StudioReference[]; onChange: (next: StudioReference[]) => void; disabled?: boolean }) {
    const { message } = App.useApp();
    if (!images.length) return null;
    return (
        <div className="studio-refs" role="group" aria-label="参考素材">
            {images.map((image, index) => (
                <div className="studio-ref" key={index}>
                    <label title={image.name}>
                        <Thumb image={image} />
                        <b>{index + 1}</b>
                        <span>替换</span>
                        <input
                            type="file"
                            disabled={disabled}
                            aria-label={"替换 " + image.name}
                            accept="image/png,image/jpeg,image/webp"
                            onChange={(event) => {
                                const file = event.target.files?.[0];
                                event.target.value = "";
                                if (!file) return;
                                const issue = referenceImageIssue(file);
                                if (issue) {
                                    message.warning(issue);
                                    return;
                                }
                                onChange(images.map((current, i) => (i === index ? { name: file.name, url: "", file } : current)));
                            }}
                        />
                    </label>
                    <button type="button" aria-label={"移除 " + image.name} disabled={disabled} onClick={() => onChange(images.filter((_, i) => i !== index))}>
                        <X size={12} />
                    </button>
                </div>
            ))}
        </div>
    );
}
