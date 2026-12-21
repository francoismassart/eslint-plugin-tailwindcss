import { expect, test } from "vitest";

import { canonicalizeCandidatesWorker, collapseCandidatesWorker } from "..";

const path = require.resolve("../../../../tests/stubs/css/normal.css");

const canonicalize = (classNames: Array<string>) =>
  canonicalizeCandidatesWorker(path, "", classNames);

test(`Canonicalize classnames based on "normal.css"`, () => {
  const cases: Array<[string, string]> = [
    ["[&>*]:flex-1", "*:flex-1"],
    ["[&_*]:stroke-2", "**:stroke-2"],
    ["[&:nth-child(n+3)]:hidden", "nth-[n+3]:hidden"],
    ["[.dropdown_&]:block", "in-[.dropdown]:block"],
    ["[transform:rotateY(180deg)]", "transform-[rotateY(180deg)]"],
    ["bg-gradient-to-r", "bg-linear-to-r"],
    ["break-words", "wrap-break-word"],
    ["-mt-[0.25em]", "mt-[-0.25em]"],
    ["bg-[var(--anything)]", "bg-(--anything)"],
    // `--color-primary` is declared by "normal.css"
    ["text-[#123456]", "text-primary"],
  ];

  expect(canonicalize(cases.map(([className]) => className))).toEqual(
    cases.map(([, canonical]) => canonical),
  );
});

test(`Leaves canonical and unknown classnames untouched`, () => {
  // `no-marker` is a custom utility declared by "normal.css"
  const classNames = ["flex", "nth-[n+3]:hidden", "no-marker", "not-tailwind"];

  expect(canonicalize(classNames)).toEqual(classNames);
});

test(`Preserves the input order when the batch repeats classnames`, () => {
  expect(canonicalize(["break-words", "flex", "break-words"])).toEqual([
    "wrap-break-word",
    "flex",
    "wrap-break-word",
  ]);
});

test(`Options are forwarded and cached separately`, () => {
  expect(canonicalize(["gap-[6px]"])).toEqual(["gap-[6px]"]);
  expect(
    canonicalizeCandidatesWorker(path, "", ["gap-[6px]"], { rem: 16 }),
  ).toEqual(["gap-1.5"]);
  expect(canonicalize(["gap-[6px]"])).toEqual(["gap-[6px]"]);
});

test(`Collapses a list of classnames`, () => {
  expect(collapseCandidatesWorker(path, "", ["flex", "w-4", "h-4"])).toEqual([
    "flex",
    "size-4",
  ]);
  expect(collapseCandidatesWorker(path, "", ["pl-4", "pr-4"])).toEqual([
    "pl-4",
    "pr-4",
  ]);
  expect(
    collapseCandidatesWorker(path, "", ["pl-4", "pr-4"], {
      logicalToPhysical: true,
    }),
  ).toEqual(["px-4"]);
});
