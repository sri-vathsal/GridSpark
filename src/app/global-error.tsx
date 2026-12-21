"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#07091b",
          color: "#ffffff",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "24px",
        }}
      >
        <div
          style={{
            maxWidth: "460px",
            width: "100%",
            textAlign: "center",
            borderRadius: "24px",
            border: "1px solid rgba(253, 230, 138, 0.35)",
            backgroundColor: "rgba(14, 16, 48, 0.92)",
            padding: "32px",
          }}
        >
          <h1 style={{ fontSize: "24px", margin: "0 0 12px" }}>
            GridSpark encountered an error
          </h1>
          <p
            style={{
              fontSize: "14px",
              lineHeight: 1.6,
              color: "#d8d4f2",
              margin: "0 0 20px",
            }}
          >
            Please try refreshing the page. Your saved workspaces and data are
            safe.
          </p>
          {error.digest ? (
            <p
              style={{
                fontSize: "11px",
                color: "#b4afd6",
                fontFamily: "monospace",
                margin: "0 0 20px",
              }}
            >
              Reference: {error.digest}
            </p>
          ) : null}
          <button
            type="button"
            onClick={reset}
            style={{
              cursor: "pointer",
              borderRadius: "9999px",
              border: "none",
              padding: "10px 22px",
              fontWeight: 600,
              fontSize: "14px",
              background: "linear-gradient(90deg, #fde68a, #d9ae55)",
              color: "#07091b",
            }}
          >
            Reload View
          </button>
        </div>
      </body>
    </html>
  );
}
