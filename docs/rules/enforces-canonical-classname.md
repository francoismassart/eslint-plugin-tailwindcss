# Enforces the canonical spelling of a classname, as resolved by the Tailwind CSS compiler

⚠️ This rule _warns_ in the ✅ `recommended` config.

🔧 This rule is automatically fixable by the [`--fix` CLI option](https://eslint.org/docs/latest/user-guide/command-line-interface#--fix).

<!-- end auto-generated rule header -->

Tailwind CSS can express the very same utility in more than one way. An arbitrary variant often has a first-class equivalent, an arbitrary value may match something already declared in your theme, and a few `v3` spellings were renamed in `v4` while remaining supported.

Since `v4.3.0` the compiler can tell you the canonical form of any candidate, so this rule asks it rather than maintaining its own list of equivalences. It reports the classnames whose canonical spelling differs from the one you wrote, and autofixes them.

## Rule Details

Examples of **incorrect** code for this rule:

```html
<!-- Arbitrary variants which have a first-class equivalent -->
<ul class="[&>*]:flex-1 [&_*]:stroke-2 [&:nth-child(n+3)]:hidden">
  <li class="[.dropdown_&]:block">Demo</li>
</ul>

<!-- Arbitrary property which has a first-class equivalent -->
<div class="[transform:rotateY(180deg)]">Demo</div>

<!-- Spellings renamed in v4 -->
<div class="bg-gradient-to-r break-words">Demo</div>

<!-- Arbitrary value matching the theme, or expressible more simply -->
<div class="text-[#123456] -mt-[0.25em] bg-[var(--brand)]">Demo</div>
```

Examples of **correct** code for this rule:

```html
<ul class="*:flex-1 **:stroke-2 nth-[n+3]:hidden">
  <li class="in-[.dropdown]:block">Demo</li>
</ul>

<div class="transform-[rotateY(180deg)]">Demo</div>

<div class="bg-linear-to-r wrap-break-word">Demo</div>

<div class="text-primary mt-[-0.25em] bg-(--brand)">Demo</div>
```

Classnames which do not belong to Tailwind CSS are left untouched, they are the business of [`no-custom-classname`](./no-custom-classname.md).

### Why enforce the canonical classname?

- 👀 **Consistency**: the same utility is spelled the same way everywhere, so it is greppable
- 🤓 Move **away from deprecated** spellings before they are removed
- 🎨 **Reuse the theme** instead of hardcoding a value which already has a name
- 🪶 Shorter, more **idiomatic** classnames

### Requirements

The canonicalization comes from the Tailwind CSS compiler and needs **Tailwind CSS `>=4.3.0`**. On older `v4` releases the rule stays silent instead of failing.

### Relation to the other rules

[`no-unnecessary-arbitrary-value`](./no-unnecessary-arbitrary-value.md) also reports arbitrary values which match a preset, and both rules make the same suggestion in that case. This rule covers a wider range, notably the arbitrary variants and the renamed `v4` spellings, which the compiler resolves on its own.

## Options

<!-- begin auto-generated rule options list -->

| Name                | Description                                                                                                         | Type    |
| :------------------ | :------------------------------------------------------------------------------------------------------------------ | :------ |
| `collapse`          | Collapse several classnames into a shorthand (e.g. `w-4 h-4` → `size-4`).                                           | Boolean |
| `logicalToPhysical` | Treat logical and physical utilities as equivalent when collapsing (e.g. `pl-4 pr-4` → `px-4`).                     | Boolean |
| `rem`               | Root font size in pixels, lets `px` arbitrary values resolve to the theme (e.g. `gap-[6px]` → `gap-1.5` with `16`). | Number  |

<!-- end auto-generated rule options list -->

All options are passed to Tailwind CSS' `canonicalizeCandidates` and are off by default.

### `rem`

Without it, the compiler cannot relate `px` to the `rem` based theme, so `px` arbitrary values are never reported. Use the root font size of your project, `16` is also the default of the Tailwind CSS IntelliSense extension.

```js
"tailwindcss/enforces-canonical-classname": ["warn", { rem: 16 }]
```

```html
<!-- Reported with `{ rem: 16 }` -->
<div class="gap-[6px] p-[1px]">Demo</div>
<!-- Fixed -->
<div class="gap-1.5 p-px">Demo</div>
```

### `collapse`

Merges several classnames into a shorthand. It is reported once per class list, and the fix puts the shorthand in place of the first merged classname.

```html
<!-- Reported with `{ collapse: true }` -->
<div class="flex w-4 p-2 h-4">Demo</div>
<!-- Fixed -->
<div class="flex size-4 p-2">Demo</div>
```

### `logicalToPhysical`

Lets `collapse` treat physical utilities as their logical equivalent, so `pl-4 pr-4` collapses into `px-4`. It is meant to be used together with `collapse`.

This rule also uses the general [settings](../../README.md#settings).
