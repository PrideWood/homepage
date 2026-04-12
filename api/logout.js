import { clearOwnerSessionCookie } from "./_auth.js";

export default function handler(request, response) {
  if (request.method !== "POST") {
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  response.setHeader("Set-Cookie", clearOwnerSessionCookie());
  response.status(200).json({ isOwner: false });
}
