/**
 * App icon: a little polaroid (sky, sun and hill, the system's empty-print picture) taped onto cream paper.
 * Plain divs with inline styles so it renders inside ImageResponse too. Colours are the Daylight tokens.
 */
export function Mark({ size, inset = 0.78 }: { size: number; inset?: number }) {
  const w = size * inset * 0.74;
  const h = w * 1.16;
  const pad = w * 0.1;
  const photo = w - pad * 2;
  return (
    <div style={{ width: size, height: size, background: "#fbf6ec", display: "flex", alignItems: "center", justifyContent: "center", position: "relative" }}>
      <div
        style={{
          width: w,
          height: h,
          background: "#ffffff",
          borderRadius: size * 0.02,
          display: "flex",
          flexDirection: "column",
          padding: pad,
          transform: "rotate(-4deg)",
          boxShadow: `0 ${size * 0.03}px ${size * 0.06}px rgba(45,42,50,0.25)`,
          position: "relative",
        }}
      >
        <div style={{ width: photo, height: photo, background: "#dbeaff", borderRadius: size * 0.01, position: "relative", overflow: "hidden", display: "flex" }}>
          <div style={{ position: "absolute", width: photo * 0.28, height: photo * 0.28, right: photo * 0.16, top: photo * 0.16, borderRadius: photo, background: "#ffc94a" }} />
          <div style={{ position: "absolute", width: photo * 1.3, height: photo * 1.3, left: -photo * 0.15, top: photo * 0.62, borderRadius: photo, background: "#6cc8a1" }} />
        </div>
        <div style={{ position: "absolute", width: w * 0.5, height: w * 0.17, left: w * 0.25, top: -w * 0.08, background: "#ff6b4a", opacity: 0.85, transform: "rotate(-6deg)", borderRadius: size * 0.006 }} />
      </div>
    </div>
  );
}
