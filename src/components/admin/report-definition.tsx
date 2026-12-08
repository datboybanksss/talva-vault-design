import { useState, type ReactNode } from "react";
import { Info } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  REPORTS_DEFINITIONS,
  REPORTS_DEFINITIONS_DATE,
  REPORTS_DEFINITIONS_VERSION,
  type ReportDefinitionKey,
} from "@/lib/reports-definitions";
export function ReportDefinition({
  definition,
  notes,
}: {
  definition: ReportDefinitionKey;
  /** Longer notes and caveats for one section, kept off the page itself. */
  notes?: ReactNode;
}) {
  const [open, setOpen] = useState(false),
    d = REPORTS_DEFINITIONS[definition];
  return (
    <>
      <Button
        variant="ghost"
        size="icon"
        className="h-11 w-11 shrink-0"
        title={`How this is calculated: ${d.title}`}
        aria-label={`How this is calculated: ${d.title}`}
        onClick={() => setOpen(true)}
      >
        <Info />
      </Button>
      <ReportDefinitionDialog
        definition={definition}
        open={open}
        onOpenChange={setOpen}
        {...(notes ? { notes } : {})}
      />
    </>
  );
}

/** The definition dialog on its own, for controls that open it themselves (a section menu). */
export function ReportDefinitionDialog({
  definition,
  notes,
  open,
  onOpenChange,
}: {
  definition: ReportDefinitionKey;
  notes?: ReactNode;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const d = REPORTS_DEFINITIONS[definition];
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{d.title}</DialogTitle>
          <DialogDescription>
            {REPORTS_DEFINITIONS_VERSION} · {REPORTS_DEFINITIONS_DATE}
          </DialogDescription>
        </DialogHeader>
        <p className="text-sm leading-relaxed">{d.text}</p>
        {notes && (
          <div className="report-definition-notes">
            <h3>About this section</h3>
            {notes}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
