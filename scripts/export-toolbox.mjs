import { readFile } from "node:fs/promises";
import { parseToolboxMarkdown } from "../lib/toolbox-markdown.mjs";

const source = process.argv[2];
if (!source) {
  console.error("用法：node scripts/export-toolbox.mjs <现有 /api/entries URL 或 JSON 文件>");
  process.exit(1);
}

try {
  let records;
  if (/^https?:\/\//.test(source)) {
    const response = await fetch(source, { signal: AbortSignal.timeout(15000) });
    if (!response.ok) throw new Error(`现有工具列表返回 HTTP ${response.status}。`);
    records = await response.json();
  } else {
    records = JSON.parse(await readFile(source, "utf8"));
  }
  if (!Array.isArray(records)) throw new Error("输入应为 /api/entries 返回的工具数组。");

  const published = records.filter((entry) => entry.isPublished !== false && entry.is_published !== false);
  const lines = ["---", "title: 我的工具箱", "---", "", "# 我的工具箱", ""];
  const sectionNames = { done: "做过", doing: "在做", want: "想做" };
  const oneLine = (value) => String(value ?? "").replace(/\s*\r?\n\s*/g, " ").trim();
  for (const [section, label] of Object.entries(sectionNames)) {
    lines.push("## " + label, "");
    const entries = published.filter((entry) => entry.section === section)
      .sort((a, b) => (b.date || "").localeCompare(a.date || "") ||
        (a.sortOrder || 0) - (b.sortOrder || 0) || String(a.id).localeCompare(String(b.id)));
    for (const entry of entries) {
      lines.push("### " + oneLine(entry.title), "");
      const description = String(entry.description || "").trim().split(/\r?\n/);
      if (description[0]) {
        lines.push("- 简介：" + description[0], ...description.slice(1).map((line) => "  " + line));
      }
      if (entry.link) lines.push("- 链接：" + oneLine(entry.link));
      if (entry.tags?.length) lines.push("- 标签：" + entry.tags.map(oneLine).join(", "));
      if (entry.date) lines.push("- 日期：" + oneLine(entry.date));
      lines.push("");
    }
  }
  const markdown = lines.join("\n");
  if (parseToolboxMarkdown(markdown).length !== published.length) {
    throw new Error("有工具无法归入现有分区，导出已停止。");
  }
  process.stdout.write(markdown);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
