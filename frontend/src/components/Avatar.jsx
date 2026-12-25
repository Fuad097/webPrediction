// The account's picture, or its first letter on a quiet disc when there is none.
export default function Avatar({ user, size = 32, className = "" }) {
  const label = (user?.display_name || user?.email || "?").trim();
  const style = { width: size, height: size };
  if (user?.avatar) {
    return (
      <img
        src={user.avatar}
        alt=""
        width={size}
        height={size}
        style={style}
        className={`shrink-0 rounded-full object-cover ${className}`}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      style={{ ...style, fontSize: Math.round(size * 0.42) }}
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-line font-bold text-ink ${className}`}
    >
      {label.charAt(0).toUpperCase()}
    </span>
  );
}
