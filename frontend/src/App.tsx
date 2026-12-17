import type { DataMode } from "@fog-mode/shared";

const ACTIVE_DATA_MODE: DataMode = "DEMO_SIMULATED";

export function App(): React.JSX.Element {
  return (
    <main style={{ padding: "1.5rem", maxWidth: "48rem", margin: "0 auto" }}>
      <p
        style={{
          fontFamily: "var(--fm-font-mono)",
          fontSize: "0.75rem",
          color: "var(--fm-accent)",
          margin: "0 0 0.5rem"
        }}
      >
        MODE: {ACTIVE_DATA_MODE}
      </p>
      <h1 style={{ margin: "0 0 0.5rem", textWrap: "balance" }}>Fog Mode</h1>
      <p style={{ margin: 0, color: "var(--fm-ink-secondary)", textWrap: "pretty" }}>
        Milestone 1 React + TypeScript foundation ready.
      </p>
    </main>
  );
}
