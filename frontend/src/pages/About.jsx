import { Link } from "react-router-dom";
import { BRAND_NAME } from "../lib/brand";

// Honest, generic description of the product — no invented claims or numbers.
export default function About() {
  return (
    <section className="shell py-12">
      <div className="max-w-2xl">
        <h1 className="text-3xl font-bold tracking-tight text-ink">About {BRAND_NAME}</h1>

        <p className="mt-4 text-base leading-relaxed text-muted">
          {BRAND_NAME} publishes model-driven football predictions. Two models — one
          statistical, one machine-learning — call each fixture: the likely score, the
          winner, goals, both-teams-to-score, corners and cards.
        </p>

        <p className="mt-4 text-base leading-relaxed text-muted">
          The model's track record is kept in the open, so you can see how often its calls
          have been right rather than taking them on trust. Predictions are estimates, not
          certainties.
        </p>

        <h2 className="mt-8 text-lg font-bold text-ink">Access</h2>
        <p className="mt-2 text-base leading-relaxed text-muted">
          Fixtures and scores are open to everyone. The full prediction report for each
          match — every market and probability — is available on a trial and to
          subscribers. No card is needed to start the trial.
        </p>

        <h2 className="mt-8 text-lg font-bold text-ink">Responsible use</h2>
        <p className="mt-2 text-base leading-relaxed text-muted">
          This site is for information only. Please gamble responsibly; 18+.
        </p>

        <div className="mt-8 flex gap-3">
          <Link to="/pricing" className="btn-outline">
            See pricing
          </Link>
          <Link to="/register" className="btn-accent">
            Start 3 days free
          </Link>
        </div>
      </div>
    </section>
  );
}
