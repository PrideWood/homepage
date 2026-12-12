import { createHash } from "node:crypto";

const sections = new Map([["做过", "done"], ["已完成", "done"], ["在做", "doing"], ["想做", "want"]]);
const fields = new Map([["简介", "description"], ["链接", "link"], ["标签", "tags"], ["日期", "date"]]);

export function parseToolboxMarkdown(markdown) {
  const lines = markdown.replace(/^\uFEFF/, "").split(/\r?\n/);
  let start = 0;
  if (lines[0].trim() === "---") {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (end < 0) throw new Error("笔记属性缺少结束分隔线。");
    start = end + 1;
  }

  const entries = [];
  const seenSections = new Set();
  let section;
  let entry;
  let activeField;
  let seenFields;

  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index];
    const value = line.trim();
    const invalid = (message) => new Error(`第 ${index + 1} 行：${message}`);
    if (!value) continue;
    if (!section && /^#\s+我的工具箱$/.test(value)) continue;

    const heading = /^##\s+(.+)$/.exec(line.trimEnd());
    if (heading) {
      section = sections.get(heading[1]);
      if (!section || seenSections.has(section)) throw invalid("分区未知或重复。");
      seenSections.add(section);
      entry = undefined;
      continue;
    }

    const title = /^###\s+(.+)$/.exec(line.trimEnd());
    if (title && section) {
      const id = "md-" + createHash("sha256").update(section + "\n" + title[1]).digest("hex").slice(0, 20);
      if (entries.some((item) => item.id === id)) throw invalid("同一分区有重名工具。");
      entry = {
        id, section, title: title[1], description: "", link: "",
        tags: [], date: "", sortOrder: entries.length + 1
      };
      entries.push(entry);
      activeField = undefined;
      seenFields = new Set();
      continue;
    }

    const field = /^-\s+([^:：]+)[:：]\s*(.*)$/.exec(line.trimEnd());
    if (field && entry) {
      const key = fields.get(field[1].trim());
      if (!key || seenFields.has(key)) throw invalid("字段未知或重复。");
      seenFields.add(key);
      activeField = key;
      const content = field[2];
      if (key === "date" && content) {
        const date = new Date(content + "T00:00:00Z");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(content) || !Number.isFinite(date.getTime()) ||
            date.toISOString().slice(0, 10) !== content) {
          throw invalid("日期须使用有效的 YYYY-MM-DD。");
        }
      }
      if (key === "link" && content) {
        const url = URL.parse(content);
        const relative = /^\/(?![\\/])/.test(content) && !content.includes("\\");
        if (!relative && (!url || !["https:", "http:"].includes(url.protocol))) {
          throw invalid("链接须使用 http、https 或站内路径。");
        }
      }
      entry[key] = key === "tags" ? content.split(/[,，]/).map((tag) => tag.trim()).filter(Boolean) : content;
      continue;
    }

    if (entry && activeField === "description" && line.startsWith("  ")) {
      entry.description += (entry.description ? "\n" : "") + value;
      continue;
    }
    throw invalid("应使用分区标题、工具标题或固定字段。");
  }

  if (seenSections.size !== 3) throw new Error("笔记须包含「做过」「在做」「想做」三个分区。");
  return entries;
}
