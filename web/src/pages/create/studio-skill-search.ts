export type SkillSearch = { start: number; end: number; keyword: string };

// 搜索接口还会匹配正文和作者，优先显示用户可以直接按名称识别的技能。
export function rankStudioSkills<T extends { skillName: string; description: string }>(items: T[], keyword: string): T[] {
    const query = keyword.trim().toLowerCase();
    if (!query) return items;
    function rank(skill: T) {
        const name = skill.skillName.toLowerCase();
        if (name === query) return 0;
        if (name.startsWith(query)) return 1;
        if (name.includes(query)) return 2;
        return skill.description.toLowerCase().includes(query) ? 3 : 4;
    }
    return items.slice().sort((a, b) => rank(a) - rank(b));
}

export function studioSkillSearch(text: string, caret: number): SkillSearch | null {
    const before = text.slice(0, caret);
    const start = before.lastIndexOf("/");
    if (start < 0 || /[a-zA-Z0-9_./:\\-]/u.test(before[start - 1] || "")) return null;
    const keyword = before.slice(start + 1);
    if (keyword.length > 80 || /[\s/，。！？、；：]/u.test(keyword)) return null;
    return { start, end: caret, keyword };
}

export function insertStudioSkill(text: string, start: number, end: number, name: string) {
    const left = text.slice(0, start);
    const prefix = left + (left && !/\s$/u.test(left) ? " " : "") + "/" + name + " ";
    return { value: prefix + text.slice(end), caret: prefix.length };
}
