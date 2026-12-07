import { ImageResponse } from "next/og";

export const runtime = "edge";
export const alt = "Blank Notes — Minimalist Online Notepad & Instant Note Publishing";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: "72px",
          background: "linear-gradient(135deg, #09090b 0%, #18181b 55%, #27272a 100%)",
          color: "#fafafa",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "16px",
            fontSize: "24px",
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "#a1a1aa",
          }}
        >
          <div
            style={{
              width: "16px",
              height: "16px",
              borderRadius: "4px",
              background: "#fafafa",
            }}
          />
          blanknotes.tech
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
          <div
            style={{
              fontSize: "68px",
              fontWeight: 700,
              lineHeight: 1.08,
              letterSpacing: "-0.03em",
            }}
          >
            Blank Notes
          </div>
          <div
            style={{
              fontSize: "30px",
              lineHeight: 1.4,
              color: "#d4d4d8",
              maxWidth: "920px",
            }}
          >
            Distraction-free online notepad with local autosave, instant link publishing,
            AI translation, and typing speed test.
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "16px",
            fontSize: "20px",
            color: "#a1a1aa",
          }}
        >
          <span>Local-First Editor</span>
          <span>•</span>
          <span>Instant Sharing</span>
          <span>•</span>
          <span>Protected Pages</span>
          <span>•</span>
          <span>Typing Test</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
