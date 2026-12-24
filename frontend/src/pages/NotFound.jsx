import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="shell py-28 text-center">
      <div className="tnum font-mono text-6xl font-bold text-faint">404</div>
      <h1 className="mt-3 text-xl font-bold text-ink">Page not found</h1>
      <p className="mt-1 text-sm text-muted">That page doesn’t exist.</p>
      <Link to="/" className="btn-accent mt-6">Back to fixtures</Link>
    </div>
  );
}
