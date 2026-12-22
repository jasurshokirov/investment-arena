import { publicAppUrl } from "./owner";

export type AccessNotification = {
  requestId: string;
  displayName: string;
  email: string;
  requestedAt: string;
  status: string;
};

export async function sendOwnerAccessEmail(input: AccessNotification): Promise<{ ok: true } | { ok: false; error: string }> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.ARENA_NOTIFICATION_FROM?.trim();
  const to = process.env.ARENA_OWNER_EMAIL?.trim();
  if (!apiKey || !from || !to) {
    return { ok: false, error: "Email delivery is not configured." };
  }

  const adminUrl = `${publicAppUrl()}/admin/access`;
  const requestedAt = new Date(input.requestedAt).toISOString();
  const text = [
    "A new Google account requested access to AI Investment Arena.",
    "",
    `Applicant: ${input.displayName || "Unknown"}`,
    `Verified Google email: ${input.email}`,
    `Request ID: ${input.requestId}`,
    `Requested at: ${requestedAt}`,
    `Current status: ${input.status}`,
    "",
    `Review the request after signing in: ${adminUrl}`,
    "Opening that link does not approve or reject anyone. Approval requires an authenticated owner action.",
  ].join("\n");

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [to],
        subject: "New AI Investment Arena access request",
        text,
      }),
    });
    if (!response.ok) {
      return { ok: false, error: `Email provider returned ${response.status}.` };
    }
    return { ok: true };
  } catch (error) {
    const message = error instanceof Error ? error.name : "unknown";
    return { ok: false, error: `Email delivery failed: ${message}` };
  }
}
