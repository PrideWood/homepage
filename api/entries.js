import { requireOwner } from "./_auth.js";
import { readMarkdownEntries, usesMarkdownEntries } from "./_toolbox.js";

const fields = {
  title: process.env.BASEROW_FIELD_TITLE || "title",
  description: process.env.BASEROW_FIELD_DESCRIPTION || "description",
  section: process.env.BASEROW_FIELD_SECTION || "section",
  date: process.env.BASEROW_FIELD_DATE || "date",
  tags: process.env.BASEROW_FIELD_TAGS || "tags",
  link: process.env.BASEROW_FIELD_LINK || "link",
  sortOrder: process.env.BASEROW_FIELD_SORT_ORDER || "sort_order",
  isPublished: process.env.BASEROW_FIELD_IS_PUBLISHED || "is_published"
};

const fieldTypes = {
  tags: process.env.BASEROW_FIELD_TYPE_TAGS || "text"
};

function rowValue(row, key) {
  return row[fields[key]];
}

function fieldValue(value) {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return value.value || value.name || value.id || "";
  }
  return value;
}

function normalizeBaserowDateToInputValue(value) {
  const raw = fieldValue(value);
  if (!raw) return "";
  const match = String(raw).trim().match(/^\d{4}-\d{2}-\d{2}/);
  return match ? match[0] : "";
}

function normalizeInputDateToBaserowValue(value) {
  return normalizeBaserowDateToInputValue(value) || null;
}

function normalizeSection(value) {
  const map = {
    want: "want",
    doing: "doing",
    done: "done",
    "想做": "want",
    "在做": "doing",
    "做过": "done"
  };
  return map[String(fieldValue(value) || "").trim()] || "want";
}

function sectionToBaserow(value) {
  const map = {
    want: "想做",
    doing: "在做",
    done: "做过",
    "想做": "想做",
    "在做": "在做",
    "做过": "做过"
  };
  return map[String(value || "").trim()] || "想做";
}

function tagsToArray(value) {
  if (Array.isArray(value)) {
    return value.map(fieldValue).filter(Boolean);
  }
  return String(fieldValue(value) || "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

function tagsToBaserow(entry) {
  const tags = Array.isArray(entry.tags) ? entry.tags : [];
  return fieldTypes.tags === "multiple_select" ? tags : tags.join(", ");
}

function setPayloadValue(payload, key, value) {
  payload[fields[key]] = value;
}

function entryFromRow(row) {
  return {
    id: String(row.id),
    title: rowValue(row, "title") || "",
    description: rowValue(row, "description") || "",
    section: normalizeSection(rowValue(row, "section")),
    date: normalizeBaserowDateToInputValue(rowValue(row, "date")),
    tags: tagsToArray(rowValue(row, "tags")),
    link: rowValue(row, "link") || "",
    sortOrder: Number(rowValue(row, "sortOrder") || 0),
    isPublished: rowValue(row, "isPublished") !== false
  };
}

function normalizeSortOrder(value) {
  const order = Number(value);
  return Number.isFinite(order) && order > 0 ? order : 0;
}

function entryToRow(entry) {
  const payload = {};
  setPayloadValue(payload, "title", entry.title || "");
  setPayloadValue(payload, "description", entry.description || "");
  setPayloadValue(payload, "section", sectionToBaserow(entry.section));
  setPayloadValue(payload, "date", normalizeInputDateToBaserowValue(entry.date));
  setPayloadValue(payload, "tags", tagsToBaserow(entry));
  setPayloadValue(payload, "link", entry.link || "");
  setPayloadValue(payload, "sortOrder", normalizeSortOrder(entry.sortOrder ?? entry.sort_order));
  setPayloadValue(payload, "isPublished", entry.isPublished !== false);
  return payload;
}

export default async function handler(request, response) {
  if (!["GET", "POST", "PATCH", "DELETE"].includes(request.method)) {
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  if (request.method !== "GET" && !requireOwner(request, response)) {
    return;
  }

  if (usesMarkdownEntries()) {
    if (request.method !== "GET") {
      response.status(409).json({ error: "请在工具箱 Markdown 笔记中修改工具。" });
      return;
    }
    try {
      const entries = await readMarkdownEntries();
      response.setHeader("Vercel-CDN-Cache-Control", "public, s-maxage=300");
      response.status(200).json(entries);
    } catch (error) {
      console.error("Failed to load toolbox Markdown:", error.message);
      response.status(502).json({ error: "工具箱笔记暂时无法读取。" });
    }
    return;
  }

  const tableId = process.env.BASEROW_ENTRIES_TABLE_ID;
  const token = process.env.BASEROW_TOKEN;
  const baseUrl = process.env.BASEROW_API_BASE_URL || "https://api.baserow.io/api";
  if (!tableId || !token) {
    response.status(500).json({ error: "Missing Baserow environment variables." });
    return;
  }

  const rowId = request.query?.id || request.body?.id;
  if (["PATCH", "DELETE"].includes(request.method) && !rowId) {
    response.status(400).json({ error: "Missing row id for " + request.method + "." });
    return;
  }

  const rowPath = ["PATCH", "DELETE"].includes(request.method) ? `${encodeURIComponent(rowId)}/` : "";
  const upstream = await fetch(`${baseUrl}/database/rows/table/${tableId}/${rowPath}?user_field_names=true`, {
    method: request.method,
    headers: {
      Authorization: `Token ${token}`,
      "Content-Type": "application/json"
    },
    body: request.method === "POST" || request.method === "PATCH" ? JSON.stringify(entryToRow(request.body || {})) : undefined
  });

  if (!upstream.ok) {
    const detail = await upstream.text();
    response.status(upstream.status).json({ error: "Baserow request failed.", detail });
    return;
  }

  if (request.method === "DELETE") {
    response.status(200).json({ ok: true });
    return;
  }

  const payload = await upstream.json();
  if (request.method === "POST" || request.method === "PATCH") {
    response.status(request.method === "POST" ? 201 : 200).json(entryFromRow(payload));
    return;
  }

  response.status(200).json((payload.results || []).map(entryFromRow));
}
