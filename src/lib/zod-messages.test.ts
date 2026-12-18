import { describe, expect, it } from "vitest";
import { z } from "zod";
import { z as before } from "zod/v3";
import "./zod-messages";
import { parseInput } from "./admin.functions";

type Lib = typeof z | typeof before;
type Case = {
  name: string;
  build: (lib: Lib) => { safeParse: (v: unknown) => unknown };
  input: unknown;
};

// Each case is built twice: once with the previous major version of the
// library (shipped inside the new package) and once with the current one.
const l = (lib: Lib) => lib as typeof z;
const CASES: Case[] = [
  { name: "missing text", build: (b) => l(b).object({ name: l(b).string() }), input: {} },
  { name: "wrong type", build: (b) => l(b).object({ name: l(b).string() }), input: { name: 4 } },
  {
    name: "null for text",
    build: (b) => l(b).object({ name: l(b).string() }),
    input: { name: null },
  },
  { name: "text too short", build: (b) => l(b).string().min(2), input: "a" },
  { name: "text empty", build: (b) => l(b).string().trim().min(1), input: "  " },
  { name: "text too long", build: (b) => l(b).string().max(3), input: "abcd" },
  { name: "text exact length", build: (b) => l(b).string().length(3), input: "ab" },
  { name: "email", build: (b) => l(b).string().email(), input: "nope" },
  { name: "url", build: (b) => l(b).string().url(), input: "nope" },
  { name: "datetime", build: (b) => l(b).string().datetime(), input: "nope" },
  { name: "pattern", build: (b) => l(b).string().regex(/^\d+$/), input: "x" },
  { name: "number too small", build: (b) => l(b).number().min(1), input: 0 },
  { name: "number too big", build: (b) => l(b).number().max(5), input: 6 },
  { name: "number positive", build: (b) => l(b).number().positive(), input: 0 },
  { name: "whole number", build: (b) => l(b).number().int(), input: 1.5 },
  { name: "number from text", build: (b) => l(b).number(), input: "1" },
  { name: "boolean", build: (b) => l(b).boolean(), input: "yes" },
  { name: "list too short", build: (b) => l(b).array(l(b).string()).min(1), input: [] },
  { name: "list too long", build: (b) => l(b).array(l(b).string()).max(1), input: ["a", "b"] },
  { name: "list expected", build: (b) => l(b).array(l(b).string()), input: "a" },
  { name: "choice", build: (b) => l(b).enum(["real", "test", "all"]), input: "other" },
  { name: "fixed value", build: (b) => l(b).literal("yes"), input: "no" },
  { name: "either type", build: (b) => l(b).union([l(b).string(), l(b).number()]), input: true },
  {
    name: "refine",
    build: (b) =>
      l(b)
        .string()
        .refine((v) => v === "ok"),
    input: "no",
  },
  { name: "own message wins", build: (b) => l(b).string().min(1, "Enter a name"), input: "" },
  {
    name: "own refine message",
    build: (b) =>
      l(b)
        .string()
        .refine(() => false, "Not allowed"),
    input: "x",
  },
  {
    name: "nested path",
    build: (b) => l(b).object({ a: l(b).object({ n: l(b).number().int().min(0) }) }),
    input: { a: { n: -1 } },
  },
];

type Result = { success: boolean; error?: { issues: { message: string; path: PropertyKey[] }[] } };
const messages = (r: unknown) =>
  ((r as Result).error?.issues ?? []).map((i) => `${i.path.join(".")}|${i.message}`);

describe("input-check wording after the library upgrade", () => {
  it.each(CASES)("$name reads exactly as before", ({ build, input }) => {
    const was = messages(build(before).safeParse(input));
    const now = messages(build(z).safeParse(input));
    expect(was.length).toBeGreaterThan(0);
    expect(now).toEqual(was);
  });

  it("ids: accepts and refuses the same values as before", () => {
    const ids = [
      "a0e01a39-0000-4000-8000-000000000001",
      "00000000-0000-0000-0000-000000000001",
      "A0E01A39-1111-2222-3333-444444444444",
      "not-an-id",
      "a0e01a39000040008000000000000001",
      "",
    ];
    for (const id of ids) {
      expect(z.guid().safeParse(id).success).toBe(before.string().uuid().safeParse(id).success);
    }
    expect(messages(z.guid().safeParse("x"))).toEqual(
      messages(before.string().uuid().safeParse("x")),
    );
  });

  it("email addresses: accepts and refuses the same values as before", () => {
    for (const email of [
      "a@b.co",
      "A.B+c@Example.COM",
      "a@b",
      "a..b@c.com",
      ".a@b.com",
      "a@-b.com",
      "a b@c.com",
      "o'neil@x.org",
    ]) {
      expect(z.string().email().safeParse(email).success).toBe(
        before.string().email().safeParse(email).success,
      );
    }
  });

  it("parseInput gives the same sentences people saw before", () => {
    const schema = z.object({
      email: z.string().email(),
      full_name: z.string().min(2),
      agency_id: z.guid(),
    });
    expect(() => parseInput(schema, {})).toThrow(
      "Email is required. Full name is required. Agency id is required.",
    );
    expect(() => parseInput(schema, { email: "x", full_name: "a", agency_id: "1" })).toThrow(
      "Invalid email address. Full name: must contain at least 2 character(s). Agency id: invalid uuid.",
    );
  });
});
