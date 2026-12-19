const maxBytes = 20 * 1024 * 1024;
export async function studioSkillFile(files: File[]): Promise<File> {
    const first = files[0];
    if (!first) throw new Error("请选择技能文件");
    if (!first.webkitRelativePath) {
        if (files.length !== 1 || !/\.(md|markdown|zip)$/i.test(first.name)) throw new Error("请选择一个 Markdown 或 ZIP 文件");
        if (!first.size || first.size > maxBytes) throw new Error("技能文件不能为空或超过 20 MB");
        return first;
    }
    const root = first.webkitRelativePath.split("/")[0] + "/";
    const entries = new Map<string, File>();
    let total = 0;
    for (const file of files) {
        const path = file.webkitRelativePath.slice(root.length);
        if (!file.webkitRelativePath.startsWith(root) || !path || path.includes("\\") || path.split("/").some((part) => !part || part === ".." || part === ".")) throw new Error("技能目录路径无效");
        if (path.split("/").some((part) => part.startsWith("."))) continue;
        total += file.size;
        if (total > maxBytes || entries.size >= 512 || file.size > 8 * 1024 * 1024) throw new Error("技能包最多 512 个文件，单个文件不超过 8 MB，合计不超过 20 MB");
        entries.set(path, file);
    }
    if (!entries.has("SKILL.md")) throw new Error("请直接选择包含 SKILL.md 的文件夹");
    const { zipSync } = await import("fflate");
    const data: Record<string, Uint8Array> = Object.create(null);
    for (const [path, file] of entries) data[path] = new Uint8Array(await file.arrayBuffer());
    const bytes = zipSync(data, { level: 1 });
    if (bytes.length > maxBytes) throw new Error("打包后的文件超过 20 MB");
    return new File([new Uint8Array(bytes)], root.slice(0, -1) + ".zip", { type: "application/zip" });
}
