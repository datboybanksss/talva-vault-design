/** Opens the Definitions accordion at the foot of Reports and brings it into view. */
export function openReportDefinitions() {
  const el = document.getElementById("report-definitions");
  if (el instanceof HTMLDetailsElement) el.open = true;
  el?.scrollIntoView({ behavior: "smooth", block: "start" });
}
