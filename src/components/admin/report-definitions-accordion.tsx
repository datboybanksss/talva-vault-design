import { useState } from "react";
import { ChevronDown, Search } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  REPORTS_DEFINITIONS,
  REPORTS_DEFINITIONS_DATE,
  REPORTS_DEFINITIONS_VERSION,
  REPORTS_DEFINITION_GROUPS,
} from "@/lib/reports-definitions";

/**
 * Definitions at the foot of Reports: closed until asked for, grouped, searchable.
 * The full list beside it is for print only, so a printed report always carries every definition.
 */
export function ReportDefinitionsAccordion() {
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const groups = REPORTS_DEFINITION_GROUPS.map((g) => ({
    title: g.title,
    terms: g.terms
      .map((key) => ({ key, ...REPORTS_DEFINITIONS[key] }))
      .filter((t) => !q || t.title.toLowerCase().includes(q) || t.text.toLowerCase().includes(q)),
  })).filter((g) => g.terms.length > 0);
  return (
    <>
      <details className="report-definitions" id="report-definitions">
        <summary>
          <span>
            <strong>Definitions</strong>
            <span className="report-meta">
              {REPORTS_DEFINITIONS_VERSION} · {REPORTS_DEFINITIONS_DATE}
            </span>
          </span>
          <ChevronDown aria-hidden />
        </summary>
        <div className="report-definitions-body">
          <label className="report-definitions-search">
            <span className="sr-only">Search definitions</span>
            <Search aria-hidden />
            <input
              type="search"
              placeholder="Search definitions"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          {groups.length === 0 && <p className="report-meta">No definitions match “{query}”.</p>}
          <div className="report-definition-groups">
            {groups.map((g) => (
              <section key={g.title}>
                <h3 className="report-definition-group-title">{g.title}</h3>
                <Accordion type="single" collapsible>
                  {g.terms.map((t) => (
                    <AccordionItem key={t.key} value={t.key} className="report-definition-item">
                      <AccordionTrigger className="report-definition-term">
                        {t.title}
                      </AccordionTrigger>
                      <AccordionContent className="report-definition-text">
                        {t.text}
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </section>
            ))}
          </div>
        </div>
      </details>
      <section className="report-definitions-print">
        <h2>Definitions and data dictionary</h2>
        <p className="report-meta my-3">
          {REPORTS_DEFINITIONS_VERSION} · {REPORTS_DEFINITIONS_DATE}
        </p>
        <dl className="grid grid-cols-1 lg:grid-cols-2 gap-x-8 gap-y-4">
          {Object.entries(REPORTS_DEFINITIONS).map(([key, d]) => (
            <div key={key}>
              <dt className="font-semibold">{d.title}</dt>
              <dd className="report-meta mt-1">{d.text}</dd>
            </div>
          ))}
        </dl>
      </section>
    </>
  );
}
