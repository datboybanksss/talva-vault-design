/** Loading placeholders shaped like the cards and charts they stand in for. */
export function ReportSkeleton({
  cards = 5,
  chart = true,
  label = "Loading figures",
}: {
  cards?: number;
  chart?: boolean;
  label?: string;
}) {
  return (
    <div role="status" aria-label={label} className="report-skeleton-wrap">
      <span className="sr-only">{label}</span>
      {cards > 0 && (
        <div className="report-kpi-grid">
          {Array.from({ length: cards }, (_, i) => (
            <span key={i} className="report-skeleton report-skeleton-card" />
          ))}
        </div>
      )}
      {chart && <span className="report-skeleton report-skeleton-chart" />}
      <div className="report-skeleton-list">
        {Array.from({ length: 4 }, (_, i) => (
          <span key={i} className="report-skeleton report-skeleton-row" />
        ))}
      </div>
    </div>
  );
}
