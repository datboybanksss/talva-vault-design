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
  signUp = false,
}: {
  first: string;
  surname: string;
  onFirst: (value: string) => void;
  onSurname: (value: string) => void;
  required?: boolean;
  /** For a contact rather than the invited person, e.g. "Main contact". */
  prefix?: string;
  /** On a sign-up screen: the person's own name, in that screen's field style. */
  signUp?: boolean;
}) {
  const id = useId();
  const mark = required && !signUp ? " *" : "";
  const field = signUp ? "tv-auth-field" : "tvp-form-group";
  return (
    <div
      className={signUp ? "tvp-name-row tvp-name-row-auth" : "tvp-name-row"}
      style={{ gridColumn: "1 / -1" }}
    >
      <div className={field}>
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
          autoComplete={signUp ? "given-name" : "off"}
          placeholder="e.g. Thandi"
        />
      </div>
      <div className={field}>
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
          autoComplete={signUp ? "family-name" : "off"}
          placeholder="e.g. Mokoena"
        />
      </div>
    </div>
  );
}
