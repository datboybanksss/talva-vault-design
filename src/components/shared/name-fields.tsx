import { useId } from "react";

/**
 * First name and Surname, side by side (stacked on a phone). Used by every single
 * invitation form so they match the bulk list columns and self sign-up.
 */
export function NameFields({
  first,
  surname,
  onFirst,
  onSurname,
  required = false,
  prefix,
}: {
  first: string;
  surname: string;
  onFirst: (value: string) => void;
  onSurname: (value: string) => void;
  required?: boolean;
  /** For a contact rather than the invited person, e.g. "Main contact". */
  prefix?: string;
}) {
  const id = useId();
  const mark = required ? " *" : "";
  return (
    <div className="tvp-name-row" style={{ gridColumn: "1 / -1" }}>
      <div className="tvp-form-group">
        <label htmlFor={`${id}-first`}>
          {prefix ? `${prefix} first name` : "First name"}
          {mark}
        </label>
        <input
          id={`${id}-first`}
          value={first}
          onChange={(e) => onFirst(e.target.value)}
          required={required}
          maxLength={80}
          autoComplete="off"
          placeholder="e.g. Thandi"
        />
      </div>
      <div className="tvp-form-group">
        <label htmlFor={`${id}-surname`}>
          {prefix ? `${prefix} surname` : "Surname"}
          {mark}
        </label>
        <input
          id={`${id}-surname`}
          value={surname}
          onChange={(e) => onSurname(e.target.value)}
          required={required}
          maxLength={80}
          autoComplete="off"
          placeholder="e.g. Mokoena"
        />
      </div>
    </div>
  );
}
