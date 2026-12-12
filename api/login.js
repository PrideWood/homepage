import { createOwnerSessionCookie, readJsonBody, verifyOwnerPassword } from "./_auth.js";
import { markdownEntriesReadOnly } from "./_toolbox.js";

export default function handler(request, response) {
  if (request.method !== "POST") {
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  const body = readJsonBody(request);
  if (!verifyOwnerPassword(body.password)) {
    response.status(401).json({ error: "Owner password is incorrect." });
    return;
  }

  try {
    response.setHeader("Set-Cookie", createOwnerSessionCookie());
    response.status(200).json({ isOwner: true, entriesReadOnly: markdownEntriesReadOnly() });
  } catch (error) {
    response.status(500).json({ error: error.message || "Failed to create owner session." });
  }
}
