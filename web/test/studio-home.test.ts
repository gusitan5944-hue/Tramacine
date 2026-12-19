import { expect, test } from "bun:test";
import { toolRailEdges } from "../src/pages/create/studio-tool-rail";
import { featuredLink, recommendationList, sampleEntries } from "../src/pages/create/featured-entries";
import { catalogIdOf } from "../src/lib/inspirations/catalog";
import { canvasColumns, matchesChatTheme, films, previewFor, studioWorks } from "../src/pages/create/studio-works";
import { createStudioTemplate } from "../src/pages/create/studio-template";
import { prepareStudioEntry, takeStudioEntry } from "../src/lib/canvas/studio-entry";
import { insertStudioSkill, rankStudioSkills, studioSkillSearch } from "../src/pages/create/studio-skill-search";
import { studioSkillFile } from "../src/pages/create/studio-skill-file";
import { unzipSync } from "fflate";

test("slash search ranks exact and partial titles ahead of body matches", () => {
    const all = ["剧本", "电影分镜", "分镜表", "分镜"].map((skillName) => ({ skillName, description: "含分镜" }));
    expect(rankStudioSkills(all, "分镜").map((s) => s.skillName)).toEqual(["分镜", "分镜表", "电影分镜", "剧本"]);
    expect(rankStudioSkills(all, "")[0].skillName).toBe("剧本");
});

test("slash searches at the caret and leaves ordinary paths and URLs alone", () => {
    expect(studioSkillSearch("/", 1)).toEqual({ start: 0, end: 1, keyword: "" });
    expect(studioSkillSearch("前文/海报后文", 5)).toEqual({ start: 2, end: 5, keyword: "海报" });
    for (const value of ["https://example.org/", "a/b", "/海报生成器 ", "16/9", "C:/", "/海报\n"]) expect(studioSkillSearch(value, value.length)).toBeNull();
});

test("skill selection replaces only the query and keeps a boundary for Agent mentions", () => {
    expect(insertStudioSkill("前文/海报后文", 2, 5, "海报设计")).toEqual({ value: "前文 /海报设计 后文", caret: 9 });
    expect(insertStudioSkill("/a", 0, 2, "A B")).toEqual({ value: "/A B ", caret: 5 });
});

test("local skill imports keep relative resources, omit hidden files and require an entry", async () => {
    const file = (path: string) => Object.defineProperty(new File(["# Test\n\nDescription."], path.split("/").pop()!), "webkitRelativePath", { value: path });
    const doc = new File(["# Skill\n\nDemo."], "SKILL.md");
    expect(await studioSkillFile([doc])).toBe(doc);
    const bundle = await studioSkillFile([file("demo/SKILL.md"), file("demo/refs/story.md"), file("demo/.env"), file("demo/.git/config")]);
    expect(Object.keys(unzipSync(new Uint8Array(await bundle.arrayBuffer())))).toEqual(["SKILL.md", "refs/story.md"]);
    await expect(studioSkillFile([file("demo/notes.md")])).rejects.toThrow("SKILL.md");
    await expect(studioSkillFile([new File(["?"], "test.txt")])).rejects.toThrow("Markdown");
});

test("recent projects leave one to four grid columns for the new canvas", () => {
    expect([0, 1, 2, 3, 4, 12].map(canvasColumns)).toEqual([4, 3, 2, 1, 1, 1]);
});

test("featured links open the requested work without copying private query parameters", () => {
    for (const key of [sampleEntries[0].key, "published:a+b&x=1"]) {
        const url = new URL(featuredLink(key), "https://example.org/?conversation=private#secret");
        expect([...url.searchParams.entries()]).toEqual([
            ["studio", "featured"],
            ["work", key],
        ]);
        expect(url.hash).toBe("");
    }
});

test("featured recommendations keep a single current selection and fill a filtered strip", () => {
    const current = sampleEntries[3];
    const result = recommendationList([sampleEntries[0], sampleEntries[0]], current);
    expect(result.slice(0, 2)).toEqual([sampleEntries[0], current]);
    expect(result.length).toBeGreaterThanOrEqual(8);
    expect(new Set(result.map((e) => e.key)).size).toBe(result.length);
    expect(recommendationList(sampleEntries, current)).toEqual(sampleEntries);
});

test("tool rail fades only the remaining scrollable sides and clamps fractional endpoints", () => {
    expect(toolRailEdges(0, 600, 600)).toEqual({ left: 0, right: 0 });
    expect(toolRailEdges(-4, 700, 600)).toEqual({ left: 0, right: 72 });
    expect(toolRailEdges(24, 700, 600)).toEqual({ left: 24, right: 72 });
    expect(toolRailEdges(99.5, 700, 600)).toEqual({ left: 72, right: 0 });
    expect(toolRailEdges(120, 700, 600)).toEqual({ left: 72, right: 0 });
    expect(toolRailEdges(100, 700, 705)).toEqual({ left: 0, right: 0 });
});

test("tool rail keeps a clear centre at phone widths and limits fading on large monitors", () => {
    expect(toolRailEdges(60, 520, 350)).toEqual({ left: 42, right: 42 });
    expect(toolRailEdges(140, 1450, 1100)).toEqual({ left: 88, right: 88 });
});

test("remix previews distinguish examples without references from one or more real files", async () => {
    expect(films.map((film) => film.referenceImages?.length ?? 0)).toEqual([0, 2, 0, 1]);
    for (const film of films) {
        for (const image of film.referenceImages || []) {
            expect(image.name).toBeTruthy();
            expect(await Bun.file("public" + image.url).exists()).toBe(true);
        }
    }
});

test("movie previews use the matching poster, and ship with the frontend", async () => {
    expect(new Set(studioWorks.map(catalogIdOf)).size).toBe(studioWorks.length);
    for (const film of films) {
        expect(previewFor(film)).toBe(film.video);
        expect(previewFor({ ...film, image: "local-file" })).toBeUndefined();
        for (const path of [film.video, film.image]) {
            expect(await Bun.file("public" + path).exists()).toBe(true);
        }
    }
});

test("copying a sample creates distinct editable connected nodes and does not reuse output", () => {
    const first = createStudioTemplate(films[0], 1447);
    const second = createStudioTemplate(films[0], 390);
    const [a, b] = first.nodes!;
    expect(first.connections?.[0]).toMatchObject({ fromNodeId: a.id, toNodeId: b.id });
    expect(a.metadata.content).toBe(films[0].prompt);
    expect(b.metadata.prompt).toBe(films[0].prompt);
    expect(b.metadata.seconds).toBe(films[0].seconds);
    expect(b.metadata.size).toBe("16:9");
    expect(b.metadata.content).toBeFalsy();
    expect(second.nodes?.[0].id).not.toBe(a.id);
    expect(second.nodes?.[1].id).not.toBe(b.id);
    expect(second.viewport!.k).toBeLessThan(first.viewport!.k);
});

test("only the intended draft can consume an Agent prompt once", () => {
    const data = { kind: "agent" as const, prompt: "夜间车站", assets: [], files: [] };
    prepareStudioEntry("new", data);
    expect(takeStudioEntry("unrelated", true)).toBeUndefined();
    expect(takeStudioEntry("new", false)).toBeUndefined();
    expect(takeStudioEntry("new", true)).toEqual(data);
    expect(takeStudioEntry("new", true)).toBeUndefined();
});

test("chat filters accept overlapping topics while leaving all prompts searchable", () => {
    const item = { ...films[0], title: "咖啡品牌产品海报", description: "新品宣传图" };
    expect(matchesChatTheme(item, "营销推广")).toBe(true);
    expect(matchesChatTheme(item, "电商种草")).toBe(true);
    expect(matchesChatTheme(item, "音乐玩法")).toBe(false);
    expect(matchesChatTheme(item, "全部")).toBe(true);
});
