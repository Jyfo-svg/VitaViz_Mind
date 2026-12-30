/**
 * VitaViz transparent brand mark derived strictly from the native launcher vector
 * (app/src/main/res/drawable/ic_reader.xml, viewBox 0 0 48 48):
 * - Preserves exact ECG polyline geometry & dot position/proportions
 * - Removes green background plate & container border completely
 * - Light mode: stroke #246761, dot #91C948
 * - Dark mode: CSS custom properties increase clarity without adding background plates
 */
export default function VitaVizMark({
  size = 76,
  className = "",
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      className={`vv-brand-mark ${className}`.trim()}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      role="img"
      aria-label="VitaViz"
    >
      <path
        d="M7,25H15L20,13L27,35L32,25H41"
        stroke="var(--vv-logo-line, #246761)"
        strokeWidth="3.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle
        cx="33"
        cy="14"
        r="3"
        fill="var(--vv-logo-dot, #91C948)"
      />
    </svg>
  );
}
