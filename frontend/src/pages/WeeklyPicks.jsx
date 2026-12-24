import { Link, useLocation } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { isoWeek, localToday, weekDays, weekRange } from "../lib/format";

// Spec "Weekly Picks": two hand-written coupons a week (PreSport Team) plus automatic
// coupons (PreSport Model); this week’s are Pro, finished ones are open to everyone.
// No coupon is published yet (the admin form and the model's coupon file are still to
// be built), so the page says so instead of showing sample picks.
export default function WeeklyPicks() {
  const { tier } = useAuth();
  const location = useLocation();
  const today = localToday();
  const week = weekDays(today);

  return (
    <div className="shell py-6">
      <h1 className="text-3xl font-extrabold tracking-tight">Weekly Picks, week {isoWeek(today)}</h1>
      <p className="mt-1 max-w-2xl text-sm text-mid">
        Coupons for {weekRange(week)} from two sources: our team writes two by hand, our model builds its own
        automatically. Each source keeps its own results.
      </p>

      <div className="mt-6 grid gap-4 m:grid-cols-2">
        <Source
          title="PreSport Team"
          sub="Written by hand by our team"
          body="No coupons have been published for this week yet."
        />
        <Source
          title="PreSport Model"
          sub="Built automatically from the ML predictions"
          body="No model coupons this week. When no match meets the rule, no coupon is built."
        />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3 text-sm text-mid">
        {tier !== "pro" && (
          <Link
            to={tier === "guest" ? "/register" : "/plans"}
            state={tier === "guest" ? { from: location } : undefined}
            className="btn-primary"
          >
            {tier === "guest" ? "Create free account" : "Get Pro to open them"}
          </Link>
        )}
        <span>This week’s coupons are for Pro. A coupon opens to everyone once its last match ends.</span>
      </div>

      <h2 className="mt-10 text-xl font-bold">Finished coupons</h2>
      <div className="card mt-3 px-4 py-8 text-center text-sm text-mid">
        No finished coupons yet. Each week’s coupons and their results are kept here by date.
      </div>
    </div>
  );
}

function Source({ title, sub, body }) {
  return (
    <div className="card p-4">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="text-sm text-dim">{sub}</p>
      <p className="mt-4 text-sm text-mid">{body}</p>
    </div>
  );
}
