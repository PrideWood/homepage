import { parseToolboxMarkdown } from "../lib/toolbox-markdown.mjs";

export function usesMarkdownEntries() {
  return Boolean(process.env.TOOLBOX_GITHUB_REPOSITORY || process.env.TOOLBOX_GITHUB_PATH);
}

export async function readMarkdownEntries() {
  const repository = process.env.TOOLBOX_GITHUB_REPOSITORY || "";
  const path = (process.env.TOOLBOX_GITHUB_PATH || "").split("/");
  if (!/^[\w-]+\/[\w.-]+$/.test(repository) || !/\.md$/i.test(path.at(-1)) ||
      path.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Missing or invalid TOOLBOX_GITHUB_REPOSITORY / TOOLBOX_GITHUB_PATH.");
  }

  const url = new URL(`https://api.github.com/repos/${repository}/contents/${path.map(encodeURIComponent).join("/")}`);
  const ref = process.env.TOOLBOX_GITHUB_REF;
  if (ref) url.searchParams.set("ref", ref);
  const headers = { Accept: "application/vnd.github+json" };
  const token = process.env.TOOLBOX_GITHUB_TOKEN;
  if (token) headers.Authorization = `Bearer ${token}`;

  const upstream = await fetch(url, { headers, signal: AbortSignal.timeout(8000) });
  if (!upstream.ok) throw new Error(`GitHub returned HTTP ${upstream.status}.`);

  const file = await upstream.json();
  if (file.type !== "file" || file.encoding !== "base64" || typeof file.content !== "string") {
    throw new Error("GitHub did not return a Markdown file that fits in the Contents API response.");
  }
  return parseToolboxMarkdown(Buffer.from(file.content, "base64").toString("utf8"));
}
