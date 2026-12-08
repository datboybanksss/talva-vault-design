import { useEffect, type RefObject } from "react";

/**
 * Labels every Reports table cell with its column heading, so a narrow screen can show each row
 * as a card of "label: value" pairs (see the "stacked tables" block in src/styles.css).
 */
export function useStackedTables(root: RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const label = () => {
      el.querySelectorAll<HTMLTableElement>(".report-table-scroll table").forEach((table) => {
        const heads = [...table.querySelectorAll("thead th")].map(
          (th) => th.textContent?.trim() ?? "",
        );
        table.querySelectorAll("tbody tr").forEach((tr) => {
          [...tr.children].forEach((td, i) => {
            const text = heads[i] ?? "";
            if (td instanceof HTMLElement && td.dataset["label"] !== text)
              td.dataset["label"] = text;
          });
        });
      });
    };
    label();
    const observer = new MutationObserver(label);
    observer.observe(el, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [root]);
}
