/**
 * @fileoverview Tailwind CSS can express the same utility in several ways, e.g. an arbitrary
 * variant which has a first-class equivalent (`[&>*]:flex-1` vs `*:flex-1`) or a spelling which
 * was renamed in v4 (`bg-gradient-to-r` vs `bg-linear-to-r`).
 * Since v4.3.0 the compiler knows the canonical form of every candidate, so we ask it.
 */

import { TSESTree } from "@typescript-eslint/utils";
import { RuleCreator } from "@typescript-eslint/utils/eslint-utils";
import { RuleContext as TSESLintRuleContext } from "@typescript-eslint/utils/ts-eslint";

import urlCreator from "../url-creator";
import { joiner } from "../utils/joiner";
import {
  parsePluginSettings,
  PluginSettings,
} from "../utils/parse-plugin-settings";
import {
  dissectAtomicNode,
  generateLocForClassname,
  getClassnamesFromValue,
} from "../utils/parser/node";
import { defineVisitors, GenericRuleContext } from "../utils/parser/visitors";
import {
  AtomicNode,
  createScriptVisitors,
  createTemplateVisitors,
} from "../utils/rule";
import {
  canonicalizeCandidatesWorker,
  type CanonicalizeOptions,
  collapseCandidatesWorker,
} from "../utils/tailwindcss-api";

export const RULE_NAME = "enforces-canonical-classname";

export type MessageIds =
  | "issue:non-canonical-classname"
  | "issue:collapsible-classnames";

export type RuleOptions = CanonicalizeOptions;

type Options = [RuleOptions];

type RuleContext = TSESLintRuleContext<MessageIds, Options>;

export const createRule = RuleCreator(urlCreator);

const nonCanonicalClassnames = (
  context: RuleContext,
  settings: PluginSettings,
  options: RuleOptions,
  literals: Array<AtomicNode>,
) => {
  const genericContext = context as unknown as GenericRuleContext;

  for (const node of literals) {
    const {
      originalClassNamesValue,
      start,
      end,
      prefix,
      suffix,
      ignoreFirst,
      ignoreLast,
    } = dissectAtomicNode(node, genericContext);

    // Early escape if the value is falsy
    if (!originalClassNamesValue) continue;

    const { classNames, whitespaces, headSpace, tailSpace } =
      getClassnamesFromValue(originalClassNamesValue);

    const { collapse, ...perClassnameOptions } = options;

    // A single round trip per node, the worker caches each classname
    const canonicalClassNames = canonicalizeCandidatesWorker(
      settings.cssConfigPath,
      context.filename,
      classNames,
      perClassnameOptions,
    );

    const fixable = node.type !== TSESTree.AST_NODE_TYPES.Identifier;

    // Both edges of a template literal can hold a fragment of a "dynamic" classname
    const ignoredIndexes = new Set<number>();
    if (ignoreFirst) ignoredIndexes.add(0);
    if (ignoreLast) ignoredIndexes.add(classNames.length - 1);

    if (collapse) {
      reportCollapsibleClassnames({
        context,
        settings,
        options,
        node,
        classNames,
        canonicalClassNames,
        ignoredIndexes,
        fixable,
        originalClassNamesValue,
        start,
        end,
        prefix,
        suffix,
        whitespaces,
        headSpace,
        tailSpace,
      });
    }

    const nonCanonicalClassesInNode: Array<{
      index: number; // Keep track of its position for surgical fixing
      classname: string;
      patched: string;
    }> = [];

    const classNamesLength = classNames.length;
    for (let index = 0; index < classNamesLength; index++) {
      if (ignoredIndexes.has(index)) continue;

      const targetClassName = classNames[index];
      const patched = canonicalClassNames[index];

      if (patched === targetClassName) continue;

      nonCanonicalClassesInNode.push({
        index,
        classname: targetClassName,
        patched,
      });
    }

    if (nonCanonicalClassesInNode.length === 0) continue;

    for (const nonCanonicalClass of nonCanonicalClassesInNode) {
      const patchedLoc = generateLocForClassname(
        node,
        nonCanonicalClass.classname,
        originalClassNamesValue,
        genericContext,
      );

      context.report({
        loc: patchedLoc,
        messageId: "issue:non-canonical-classname",
        data: {
          className: nonCanonicalClass.classname,
          patchedClassName: nonCanonicalClass.patched,
        },
        fix: fixable
          ? (fixer) => {
              // Create a fresh clone of the classNames array for THIS specific fix
              const localPatchedClassNames = [...classNames];
              localPatchedClassNames[nonCanonicalClass.index] =
                nonCanonicalClass.patched;

              const patchedValue =
                prefix +
                joiner({
                  classNames: localPatchedClassNames,
                  whitespaces,
                  headSpace,
                  tailSpace,
                }) +
                suffix;

              return fixer.replaceTextRange([start, end], patchedValue);
            }
          : undefined,
      });
    }
  }
};

const COLLAPSED = Symbol("collapsed");

/**
 * Collapsing turns several classnames into fewer (`w-4 h-4` → `size-4`), so it is reported
 * once per node: the merged classnames are removed and the shorthand takes the place of the
 * first one, every other classname keeps its position and whitespace.
 */
const reportCollapsibleClassnames = ({
  context,
  settings,
  options,
  node,
  classNames,
  canonicalClassNames,
  ignoredIndexes,
  fixable,
  originalClassNamesValue,
  start,
  end,
  prefix,
  suffix,
  whitespaces,
  headSpace,
  tailSpace,
}: {
  context: RuleContext;
  settings: PluginSettings;
  options: RuleOptions;
  node: AtomicNode;
  classNames: Array<string>;
  canonicalClassNames: Array<string>;
  ignoredIndexes: Set<number>;
  fixable: boolean;
  originalClassNamesValue: string;
  start: number;
  end: number;
  prefix: string;
  suffix: string;
  whitespaces: Array<string>;
  headSpace: boolean;
  tailSpace: boolean;
}) => {
  const candidateIndexes = classNames
    .map((_, index) => index)
    .filter((index) => !ignoredIndexes.has(index));
  const candidates = [
    ...new Set(candidateIndexes.map((index) => canonicalClassNames[index])),
  ];
  if (candidates.length < 2) return;

  const collapsed = new Set(
    collapseCandidatesWorker(
      settings.cssConfigPath,
      context.filename,
      candidates,
      options,
    ),
  );
  const added = [...collapsed].filter(
    (className) => !candidates.includes(className),
  );
  if (added.length === 0) return;

  const mergedIndexes = candidateIndexes.filter(
    (index) => !collapsed.has(canonicalClassNames[index]),
  );
  if (mergedIndexes.length === 0) return;

  const mergedClassNames = [
    ...new Set(mergedIndexes.map((index) => classNames[index])),
  ];

  context.report({
    loc: generateLocForClassname(
      node,
      classNames[mergedIndexes[0]],
      originalClassNamesValue,
      context as unknown as GenericRuleContext,
    ),
    messageId: "issue:collapsible-classnames",
    data: {
      classNames: mergedClassNames.join(" "),
      patchedClassNames: added.join(" "),
    },
    fix: fixable
      ? (fixer) => {
          const patchedClassNames: Array<string | typeof COLLAPSED> =
            canonicalClassNames.map((canonical, index) =>
              ignoredIndexes.has(index) ? classNames[index] : canonical,
            );
          for (const index of mergedIndexes)
            patchedClassNames[index] = COLLAPSED;
          patchedClassNames[mergedIndexes[0]] = added.join(" ");

          const patchedValue =
            prefix +
            joiner({
              classNames: patchedClassNames as Array<string>,
              whitespaces,
              headSpace,
              tailSpace,
              validator: (className) =>
                (className as string | typeof COLLAPSED) !== COLLAPSED,
            }) +
            suffix;

          return fixer.replaceTextRange([start, end], patchedValue);
        }
      : undefined,
  });
};

export const enforcesCanonicalClassname = createRule<Options, MessageIds>({
  name: RULE_NAME,
  meta: {
    docs: {
      description:
        "Enforces the canonical spelling of a classname, as resolved by the Tailwind CSS compiler.",
    },
    messages: {
      "issue:non-canonical-classname":
        "Class '{{className}}' can be written as '{{patchedClassName}}'",
      "issue:collapsible-classnames":
        "Classes '{{classNames}}' can be collapsed into '{{patchedClassNames}}'",
    },
    fixable: "code",
    // Schema is also parsed by `eslint-doc-generator`
    schema: [
      {
        type: "object",
        properties: {
          rem: {
            description:
              "Root font size in pixels, lets `px` arbitrary values resolve to the theme (e.g. `gap-[6px]` → `gap-1.5` with `16`).",
            type: "number",
            minimum: 1,
          },
          collapse: {
            description:
              "Collapse several classnames into a shorthand (e.g. `w-4 h-4` → `size-4`).",
            type: "boolean",
          },
          logicalToPhysical: {
            description:
              "Treat logical and physical utilities as equivalent when collapsing (e.g. `pl-4 pr-4` → `px-4`).",
            type: "boolean",
          },
        },
        additionalProperties: false,
      },
    ],
    defaultOptions: [{}],
    type: "problem",
  },
  defaultOptions: [{}],
  create: (context, options) => {
    // Merged settings
    const settings = parsePluginSettings(context.settings);

    return defineVisitors(
      context as unknown as Readonly<GenericRuleContext>,
      // Template visitor is only used within Vue SFC files (inside <template> section).
      createTemplateVisitors(
        context,
        settings,
        options[0],
        nonCanonicalClassnames,
      ),
      // Script visitor is used within both JSX and Vue SFC files (inside <script> section).
      createScriptVisitors(
        context,
        settings,
        options[0],
        nonCanonicalClassnames,
      ),
    );
  },
});
