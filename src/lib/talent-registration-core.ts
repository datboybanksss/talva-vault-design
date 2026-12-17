import { ageOn, MINIMUM_TALENT_AGE } from "./terms";

export function validBirthDate(value: string, today = new Date()): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value &&
    value <= today.toISOString().slice(0, 10)
  );
}

export function adultBirthDate(value: string, today = new Date()): boolean {
  return validBirthDate(value, today) && ageOn(value, today) >= MINIMUM_TALENT_AGE;
}

/** Talent invitations take no documents at all: no ID copy and, since Dec 2026, no proof of talent. */
export function talentOnboardingSlotAllowed(kind: string, _slot: string): boolean {
  return kind !== "talent";
}
