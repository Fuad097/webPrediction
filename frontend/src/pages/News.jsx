import AppToolbar from "../components/AppToolbar";

// News section. The Scores/News tabs route here; the feed itself is wired once the news
// data source is connected. No placeholder articles are invented.
export default function News() {
  return (
    <>
      <AppToolbar showSports={false} />
      <section className="shell py-10">
        <h1 className="text-lg font-bold text-ink">News</h1>
        <div className="card mt-4 flex flex-col items-center gap-1 px-6 py-16 text-center">
          <p className="font-semibold text-ink">No news yet</p>
          <p className="max-w-sm text-sm text-muted">
            The news feed will appear here once its data source is connected.
          </p>
        </div>
      </section>
    </>
  );
}
