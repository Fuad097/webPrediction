// Spec "Proqnoz zolağı": three parts — home, draw, away chance. The bright part is the
// model's pick. Once a match is graded the pick turns green (correct) or red (wrong);
// the ✓ / ✕ next to it carries the same meaning for anyone who cannot tell the colours.
export default function PickBar({ home, draw, away, pick, correct = null, className = "" }) {
  const parts = [
    { key: "1", value: home },
    { key: "X", value: draw },
    { key: "2", value: away },
  ];
  const strong =
    correct === true ? "bg-good" : correct === false ? "bg-live" : "bg-ink";
  return (
    <div className={`flex h-1.5 w-full gap-0.5 ${className}`} aria-hidden="true">
      {parts.map((p) => (
        <span
          key={p.key}
          className={`h-full rounded-full ${p.key === pick ? strong : "bg-line"}`}
          style={{ flexGrow: Math.max(0.02, p.value ?? 0), flexBasis: 0 }}
        />
      ))}
    </div>
  );
}

export function Verdict({ correct }) {
  if (correct === true)
    return (
      <span className="text-good" aria-label="correct">
        ✓
      </span>
    );
  if (correct === false)
    return (
      <span className="text-live" aria-label="wrong">
        ✕
      </span>
    );
  return null;
}
