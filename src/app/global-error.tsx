"use client";

export default function GlobalError({ reset }: { error: Error; reset: () => void }) {
  return (
    <html lang="en-NG">
      <body style={{ fontFamily: "system-ui, sans-serif", background: "#0D0809", color: "#EDE4E5", display: "grid", placeItems: "center", minHeight: "100vh", margin: 0, padding: 16 }}>
        <main style={{ maxWidth: 420, textAlign: "center" }}>
          <h1 style={{ fontWeight: 600, letterSpacing: "-0.025em" }}>Something went wrong</h1>
          <p style={{ color: "#A8979A" }}>Sorry about that. Your information is safe. Please try again.</p>
          <button onClick={reset} style={{ minHeight: 44, padding: "0 20px", borderRadius: 10, border: 0, background: "#B8233A", color: "#fff", fontWeight: 500 }}>
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
