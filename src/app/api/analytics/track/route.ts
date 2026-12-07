import { NextRequest, NextResponse } from "next/server";

export async function POST(request: NextRequest) {
  const serverUrl = process.env.NEXT_PUBLIC_API_URL;
  if (!serverUrl) {
    return NextResponse.json({ tracked: false }, { status: 200 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const referrer = typeof body?.referrer === "string" ? body.referrer.slice(0, 500) : "";

    const forwardedFor = request.headers.get("x-forwarded-for");
    const realIp = request.headers.get("x-real-ip");
    const clientIp = forwardedFor ? forwardedFor.split(",")[0].trim() : realIp || "";
    const userAgent = request.headers.get("user-agent") || "Unknown";

    const payload = Buffer.from(
      JSON.stringify({
        ip: clientIp || undefined,
        referrer: referrer || undefined,
      }),
      "utf8"
    ).toString("base64");

    await fetch(`${serverUrl}/analytics/track-visit`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "user-agent": userAgent,
        ...(clientIp ? { "x-forwarded-for": clientIp } : {}),
      },
      body: JSON.stringify({ d: payload }),
      cache: "no-store",
    });

    return NextResponse.json({ tracked: true }, { status: 200 });
  } catch {
    return NextResponse.json({ tracked: false }, { status: 200 });
  }
}
