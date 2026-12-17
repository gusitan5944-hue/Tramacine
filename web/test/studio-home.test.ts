import { expect, test } from "bun:test";
import { catalogIdOf } from "../src/lib/inspirations/catalog";
import { canvasColumns, matchesChatTheme, films, previewFor, studioWorks } from "../src/pages/create/studio-works";
import { createStudioTemplate } from "../src/pages/create/studio-template";
import { prepareStudioEntry, takeStudioEntry } from "../src/lib/canvas/studio-entry";

test("recent projects leave one to four grid columns for the new canvas", () => {
    expect([0, 1, 2, 3, 4, 12].map(canvasColumns)).toEqual([4, 3, 2, 1, 1, 1]);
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
