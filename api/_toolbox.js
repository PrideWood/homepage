import { parseToolboxDocument, parseToolboxMarkdown, renderToolboxDocument } from "../lib/toolbox-markdown.mjs";
import { readJsonBody } from "./_auth.js";

const revisionHeader = "X-Toolbox-Revision";
const conflictMessage = "笔记已更新。请重新加载页面，查看最新内容后再保存。";
const sectionIds = new Set(["want", "doing", "done"]);
const revisionPattern = /^[a-f0-9]{40}$/;

export function usesMarkdownEntries() {
  return Boolean(process.env.TOOLBOX_GITHUB_REPOSITORY || process.env.TOOLBOX_GITHUB_PATH);
}

export function markdownEntriesReadOnly() {
  return usesMarkdownEntries() && !process.env.TOOLBOX_GITHUB_WRITE_TOKEN;
}

function githubFile() {
  const repository = process.env.TOOLBOX_GITHUB_REPOSITORY || "";
  const path = (process.env.TOOLBOX_GITHUB_PATH || "").split("/");
  if (!/^[\w-]+\/[\w.-]+$/.test(repository) || !/\.md$/i.test(path.at(-1)) ||
      path.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Missing or invalid TOOLBOX_GITHUB_REPOSITORY / TOOLBOX_GITHUB_PATH.");
  }

  const url = new URL(`https://api.github.com/repos/${repository}/contents/${path.map(encodeURIComponent).join("/")}`);
  const ref = process.env.TOOLBOX_GITHUB_REF;
  return { url, ref };
}

function githubHeaders(token) {
  const headers = { Accept: "application/vnd.github+json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
}

async function readMarkdownFile({ url, ref }) {
  const readUrl = new URL(url);
  if (ref) readUrl.searchParams.set("ref", ref);
  const token = process.env.TOOLBOX_GITHUB_TOKEN || process.env.TOOLBOX_GITHUB_WRITE_TOKEN;
  const upstream = await fetch(readUrl, {
    headers: githubHeaders(token),
    signal: AbortSignal.timeout(8000)
  });
  if (!upstream.ok) throw new Error(`GitHub returned HTTP ${upstream.status}.`);

  const file = await upstream.json();
  if (file.type !== "file" || file.encoding !== "base64" || typeof file.content !== "string" ||
      !revisionPattern.test(file.sha)) {
    throw new Error("GitHub did not return a Markdown file that fits in the Contents API response.");
  }
  return { markdown: Buffer.from(file.content, "base64").toString("utf8"), sha: file.sha };
}

function submittedEntry(body) {
  const { section, title, description = "", date = "", link = "", tags = [] } = body;
  if (!sectionIds.has(section) || typeof title !== "string" || !title.trim() ||
      [title, date, link].some((value) => typeof value !== "string" || /[\r\n]/.test(value)) ||
      typeof description !== "string" || !Array.isArray(tags) ||
      tags.some((tag) => typeof tag !== "string" || /[\r\n]/.test(tag))) {
    throw new Error("请填写工具标题和分区，并检查字段格式。");
  }
  return {
    title: title.trim(), section, description: description.trim(),
    link: link.trim(), date: date.trim(),
    tags: tags.flatMap((tag) => tag.split(/[,，]/)).map((tag) => tag.trim()).filter(Boolean)
  };
}

function updateDocumentEntries(entries, request) {
  const body = readJsonBody(request) || {};
  if (request.method === "POST") return [...entries, submittedEntry(body)];
  if (request.method === "PATCH" && Array.isArray(body.order)) {
    const byId = new Map(entries.map((entry) => [entry.id, entry]));
    if (body.order.length !== entries.length || new Set(body.order).size !== entries.length ||
        body.order.some((id) => !byId.has(id))) {
      throw new Error("排序列表与当前笔记不一致，请重新加载后再调整。");
    }
    return body.order.map((id) => byId.get(id));
  }
  const index = entries.findIndex((entry) => entry.id === (request.query?.id || body.id));
  if (index < 0) throw new Error("未找到这条工具，请重新加载页面。");

  const updated = entries.slice();
  if (request.method === "DELETE") {
    updated.splice(index, 1);
    return updated;
  }
  const entry = submittedEntry(body);
  if (entries[index].section === entry.section) updated[index] = entry;
  else {
    updated.splice(index, 1);
    updated.push(entry);
  }
  return updated;
}

export async function handleMarkdownEntries(request, response) {
  const readOnly = markdownEntriesReadOnly();
  const writing = request.method !== "GET";
  if (writing && readOnly) {
    response.status(409).json({ error: "请在工具箱 Markdown 笔记中修改工具。" });
    return;
  }
  const revision = request.headers?.["if-match"];
  if (writing && (typeof revision !== "string" || !/^"[a-f0-9]{40}"$/.test(revision))) {
    response.status(428).json({ error: "请重新加载页面后再保存。" });
    return;
  }

  try {
    const config = githubFile();
    const file = await readMarkdownFile(config);
    const document = parseToolboxDocument(file.markdown);
    if (!writing) {
      if (readOnly) response.setHeader("Vercel-CDN-Cache-Control", "public, s-maxage=300");
      else response.setHeader("Cache-Control", "no-store");
      response.setHeader(revisionHeader, file.sha);
      response.status(200).json(document.entries);
      return;
    }
    if (revision !== `"${file.sha}"`) {
      response.status(409).json({ error: conflictMessage });
      return;
    }

    let markdown;
    let entries;
    try {
      const next = updateDocumentEntries(document.entries, request);
      markdown = renderToolboxDocument(document, next);
      entries = parseToolboxMarkdown(markdown);
    } catch (error) {
      response.status(400).json({ error: error.message });
      return;
    }

    let sha = file.sha;
    if (markdown !== file.markdown) {
      const upstream = await fetch(config.url, {
        method: "PUT",
        headers: { ...githubHeaders(process.env.TOOLBOX_GITHUB_WRITE_TOKEN), "Content-Type": "application/json" },
        signal: AbortSignal.timeout(8000),
        body: JSON.stringify({
          message: "Update toolbox from the homepage",
          branch: config.ref,
          sha,
          content: Buffer.from(markdown).toString("base64")
        })
      });
      if (upstream.status === 409) {
        response.status(409).json({ error: conflictMessage });
        return;
      }
      if (!upstream.ok) throw new Error(`GitHub write returned HTTP ${upstream.status}.`);
      sha = (await upstream.json()).content?.sha;
      if (!revisionPattern.test(sha)) throw new Error("GitHub did not return the saved file revision.");
    }

    response.setHeader(revisionHeader, sha);
    response.status(request.method === "POST" ? 201 : 200).json(entries);
  } catch (error) {
    console.error("Toolbox Markdown request failed:", error.message);
    response.status(502).json({ error: writing ? "无法确认笔记已保存，请重新加载后检查。" : "工具箱笔记暂时无法读取。" });
  }
}
