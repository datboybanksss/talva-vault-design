import { useState } from "react";
import { MoreVertical } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { isWriteLabel, useAgencyReadOnly } from "@/components/agency/agency-read-only";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

/**
 * One action inside the overflow ("kebab") menu.
 *
 * Menus are state-driven: build the array from the item's real status and the
 * caller's permissions, or set `hidden` — never render a fixed list of every
 * possible action.
 */
export type RowAction = {
  key: string;
  label: string;
  icon?: LucideIcon;
  onSelect?: () => void;
  /** Internal route — renders the item as a link instead of a button. */
  to?: string;
  params?: Record<string, string>;
  search?: Record<string, unknown>;
  /** Red styling for Delete / Revoke / Suspend and similar. */
  destructive?: boolean;
  disabled?: boolean;
  /** Convenience so callers can inline conditions without filtering. */
  hidden?: boolean;
  /** Optional hint shown on hover, e.g. why an action is disabled. */
  title?: string;
  /**
   * Why the action can't be used. Shown as helper text under the label (so it
   * is visible on touch screens too) and as the hover hint; implies disabled.
   */
  disabledReason?: string | null;
  /** Draws a divider above this item. */
  separatorBefore?: boolean;
};

/**
 * Platform-wide overflow menu for table rows, list rows and cards.
 *
 * This is the single source of truth for the pattern: keep at most one or two
 * primary actions inline in the row and pass every secondary action here.
 * Changing the trigger or panel styling here changes it everywhere.
 */
export function RowActionsMenu({
  actions,
  label = "More actions",
  align = "end",
  className,
}: {
  actions: Array<RowAction | false | null | undefined>;
  label?: string;
  align?: "start" | "end" | "center";
  className?: string;
}) {
  // Suspended agency: only view/download-type actions remain.
  const readOnly = useAgencyReadOnly();
  const items = actions.filter(
    (a): a is RowAction =>
      Boolean(a) && !(a as RowAction).hidden && !(readOnly && isWriteLabel((a as RowAction).label)),
  );
  // The menu closes before its action runs: left open, it sits over the dialog the action opens
  // and takes every click meant for that dialog.
  const [open, setOpen] = useState(false);
  if (items.length === 0) return null;

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={`tvp-kebab-btn${className ? ` ${className}` : ""}`}
          aria-label={label}
          title={label}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreVertical className="h-4 w-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} sideOffset={6} className="tvp-kebab-menu">
        {items.map((a) => {
          const Icon = a.icon;
          const inner = (
            <>
              {Icon ? <Icon className="h-4 w-4 shrink-0" /> : <span className="h-4 w-4 shrink-0" />}
              <span className="tvp-kebab-text">
                <span>{a.label}</span>
                {a.disabledReason && <span className="tvp-kebab-reason">{a.disabledReason}</span>}
              </span>
            </>
          );
          const itemClass = `tvp-kebab-item${a.destructive ? " tvp-kebab-danger" : ""}`;
          return (
            <div key={a.key}>
              {a.separatorBefore && <DropdownMenuSeparator className="tvp-kebab-sep" />}
              <DropdownMenuItem
                className={itemClass}
                disabled={a.disabled || Boolean(a.disabledReason)}
                title={a.disabledReason ?? a.title}
                onSelect={(e) => {
                  if (a.to) return;
                  e.preventDefault();
                  setOpen(false);
                  // After the menu has let go of focus, so a dialog the action opens keeps it.
                  window.setTimeout(() => a.onSelect?.(), 0);
                }}
                asChild={Boolean(a.to && !a.disabled && !a.disabledReason)}
              >
                {a.to && !a.disabled && !a.disabledReason ? (
                  <Link to={a.to} params={a.params} search={a.search} className={itemClass}>
                    {inner}
                  </Link>
                ) : (
                  <span className="inline-flex items-start gap-2">{inner}</span>
                )}
              </DropdownMenuItem>
            </div>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
