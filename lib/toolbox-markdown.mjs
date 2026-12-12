import { createHash } from "node:crypto";

const sections = new Map([["做过", "done"], ["已完成", "done"], ["在做", "doing"], ["想做", "want"]]);
const fields = new Map([["简介", "description"], ["链接", "link"], ["标签", "tags"], ["日期", "date"]]);

export function parseToolboxMarkdown(markdown) {
  return parseToolboxDocument(markdown).entries;
}

export function parseToolboxDocument(markdown) {
  const eol = markdown.includes("\r\n") ? "\r\n" : "\n";
  const lines = markdown.replace(/^\uFEFF/, "").split(/\r?\n/);
  let start = 0;
  if (lines[0].trim() === "---") {
    const end = lines.findIndex((line, index) => index > 0 && line.trim() === "---");
    if (end < 0) throw new Error("笔记属性缺少结束分隔线。");
    start = end + 1;
  }

  const entries = [];
  const headings = new Map();
  const blocks = new Map();
  let section;
  let entry;
  let blockStart;
  let activeField;
  let seenFields;

  function finishBlock(index) {
    if (entry) blocks.set(entry.id, lines.slice(blockStart, index).join(eol).trimEnd());
  }

  for (let index = start; index < lines.length; index += 1) {
    const line = lines[index];
    const value = line.trim();
    const invalid = (message) => new Error(`第 ${index + 1} 行：${message}`);
    if (entry && activeField === "description" && line.startsWith("  ")) {
      entry.description += "\n" + value;
      continue;
    }
    if (!value) continue;
    if (!section && /^#\s+我的工具箱$/.test(value)) continue;

    const heading = /^##\s+(.+)$/.exec(line.trimEnd());
    if (heading) {
      finishBlock(index);
      section = sections.get(heading[1]);
      if (!section || headings.has(section)) throw invalid("分区未知或重复。");
      headings.set(section, { line, index });
      entry = undefined;
      continue;
    }

    const title = /^###\s+(.+)$/.exec(line.trimEnd());
    if (title && section) {
      finishBlock(index);
      const id = "md-" + createHash("sha256").update(section + "\n" + title[1]).digest("hex").slice(0, 20);
      if (entries.some((item) => item.id === id)) throw invalid("同一分区有重名工具。");
      entry = {
        id, section, title: title[1], description: "", link: "",
        tags: [], date: "", sortOrder: entries.length + 1
      };
      entries.push(entry);
      blockStart = index;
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

    throw invalid("应使用分区标题、工具标题或固定字段。");
  }

  finishBlock(lines.length);
  if (headings.size !== 3) throw new Error("笔记须包含「做过」「在做」「想做」三个分区。");
  const prefix = (markdown.startsWith("\uFEFF") ? "\uFEFF" : "") +
    lines.slice(0, headings.values().next().value.index).join(eol).trimEnd();
  return { entries, prefix, headings, blocks, eol };
}

export function renderToolboxDocument(document, entries) {
  const { prefix, headings, blocks, eol } = document;
  const parts = prefix ? [prefix] : [];
  for (const [section, heading] of headings) {
    parts.push(heading.line);
    for (const entry of entries.filter((item) => item.section === section)) {
      if (blocks.has(entry.id)) {
        parts.push(blocks.get(entry.id));
        continue;
      }
      const lines = ["### " + entry.title, ""];
      if (entry.description) {
        const [first, ...rest] = entry.description.split(/\r\n|\r|\n/);
        lines.push("- 简介：" + first, ...rest.map((line) => "  " + line));
      }
      if (entry.link) lines.push("- 链接：" + entry.link);
      if (entry.tags.length) lines.push("- 标签：" + entry.tags.join(", "));
      if (entry.date) lines.push("- 日期：" + entry.date);
      parts.push(lines.join(eol).trimEnd());
    }
  }
  return parts.join(eol + eol) + eol;
}
