import { z } from "zod";

/**
 * Wording for input-check failures.
 *
 * The checking library's own sentences changed between major versions. People
 * see these sentences (parseInput turns them into the message on screen), so
 * this keeps the exact wording the app has always used. A message written on a
 * schema itself (`.min(1, "Enter a name")`) still wins over anything here.
 */

type RawIssue = {
  readonly code?: string | undefined;
  readonly input?: unknown;
  readonly [key: string]: unknown;
};

function typeName(value: unknown): string {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  if (value instanceof Date) return "date";
  if (value instanceof Map) return "map";
  if (value instanceof Set) return "set";
  if (typeof value === "number") return Number.isNaN(value) ? "nan" : "number";
  if (typeof value === "function") return "function";
  return typeof value;
}

const quoted = (values: readonly unknown[]) =>
  values.map((v) => (typeof v === "string" ? `'${v}'` : String(v))).join(" | ");

const FORMAT_NAMES: Record<string, string> = { guid: "uuid" };

function sizeMessage(issue: RawIssue, tooSmall: boolean): string | undefined {
  const origin = String(issue["origin"] ?? "");
  const limit = issue[tooSmall ? "minimum" : "maximum"];
  const inclusive = issue["inclusive"] !== false;
  const exact = issue["exact"] === true;
  if (origin === "string") {
    const how = exact
      ? "exactly"
      : tooSmall
        ? inclusive
          ? "at least"
          : "over"
        : inclusive
          ? "at most"
          : "under";
    return `String must contain ${how} ${String(limit)} character(s)`;
  }
  if (origin === "array" || origin === "set") {
    const how = exact
      ? "exactly"
      : tooSmall
        ? inclusive
          ? "at least"
          : "more than"
        : inclusive
          ? "at most"
          : "less than";
    return `${origin === "set" ? "Set" : "Array"} must contain ${how} ${String(limit)} element(s)`;
  }
  if (origin === "number" || origin === "int" || origin === "bigint") {
    const how = exact
      ? "exactly equal to"
      : tooSmall
        ? inclusive
          ? "greater than or equal to"
          : "greater than"
        : inclusive
          ? "less than or equal to"
          : "less than";
    return `${origin === "bigint" ? "BigInt" : "Number"} must be ${how} ${String(limit)}`;
  }
  return undefined;
}

/** Returns the long-standing sentence for an issue, or undefined to keep the library's own. */
export function inputIssueMessage(issue: RawIssue): string | undefined {
  switch (issue.code) {
    case "invalid_type": {
      if (issue.input === undefined) return "Required";
      const expected = String(issue["expected"] ?? "");
      const received = typeName(issue.input);
      if (expected === "int") {
        return received === "number"
          ? "Expected integer, received float"
          : `Expected number, received ${received}`;
      }
      return `Expected ${expected}, received ${received}`;
    }
    case "too_small":
      return sizeMessage(issue, true);
    case "too_big":
      return sizeMessage(issue, false);
    case "invalid_format": {
      const format = String(issue["format"] ?? "");
      if (format === "regex") return "Invalid";
      if (format === "starts_with")
        return `Invalid input: must start with "${String(issue["prefix"])}"`;
      if (format === "ends_with")
        return `Invalid input: must end with "${String(issue["suffix"])}"`;
      if (format === "includes")
        return `Invalid input: must include "${String(issue["includes"])}"`;
      return `Invalid ${FORMAT_NAMES[format] ?? format}`;
    }
    case "invalid_value": {
      const values = Array.isArray(issue["values"]) ? (issue["values"] as unknown[]) : [];
      if (values.length === 1)
        return `Invalid literal value, expected ${JSON.stringify(values[0])}`;
      const received = typeof issue.input === "string" ? `'${issue.input}'` : String(issue.input);
      return `Invalid enum value. Expected ${quoted(values)}, received ${received}`;
    }
    case "unrecognized_keys": {
      const keys = Array.isArray(issue["keys"]) ? (issue["keys"] as unknown[]) : [];
      return `Unrecognized key(s) in object: ${quoted(keys)}`;
    }
    case "not_multiple_of":
      return `Number must be a multiple of ${String(issue["divisor"])}`;
    case "invalid_union":
    case "custom":
      return "Invalid input";
    default:
      return undefined;
  }
}

/** True when the issue means a value was left out altogether. */
export function isMissingValue(issue: { code?: string | undefined; message: string }): boolean {
  return issue.code === "invalid_type" && issue.message === "Required";
}

z.config({ customError: (issue) => inputIssueMessage(issue as RawIssue) });
