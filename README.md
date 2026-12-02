# @ui-sdk/torpor

A [Torpor](https://github.com/andrewjk/torpor) port of [UI SDK](https://ui-sdk.dev/)
([source](https://github.com/vercel-labs/ui)), ported from its Svelte adapter,
`@ui-sdk/svelte` (upstream commit `941398e`, 2026-12-01, version
`0.1.0-beta.23`).

UI SDK keeps every behavior (keyboard navigation, focus, selection, dismissal,
popups, ARIA, forms) in the framework-agnostic `@ui-sdk/core`. Each framework
adapter is a renderer that makes a core instance, subscribes its parts and
writes their attributes onto elements. This package is that renderer for
Torpor, plus the components built on it. It depends on the published
`@ui-sdk/core` and `@torpor/view`.

```torp
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/torpor/tabs";

export default function Settings() {
	let $state = $watch({ tab: "account" });

	@render {
		<Tabs &value={$state.tab}>
			<TabsList aria-label="Settings">
				<TabsTab value="account">Account</TabsTab>
				<TabsTab value="billing">Billing</TabsTab>
			</TabsList>
			<TabsPanel value="account">…</TabsPanel>
			<TabsPanel value="billing">…</TabsPanel>
		</Tabs>
	}
}
```

## Commands

- `pnpm build`: type checks (`tsgo`, `torp-check`), packs `dist` with `vp pack`
  (with `.d.ts` files), then runs `torp-check --emit src dist`, which copies
  the `.torp` files for consumers to compile with `@torpor/unplugin`, as
  `@torpor/ui` does, each with a `.d.torp.ts` declaration of its props
- `pnpm check`: `tsgo --noEmit && torp-check`
- `pnpm test`: vitest with jsdom
- `pnpm format`: `vp fmt`

## What's ported

Everything in `@ui-sdk/svelte`: all 395 components, in the same entries and
with the same names (`@ui-sdk/torpor/dialog` exports `Dialog`,
`DialogTrigger`, `DialogContent` and so on), the hooks (`usePrimitive`,
`usePart`, `useShortcut`, `usePreference`, `useAsyncOptions`…), the shared
context (groups, fields, toolbars, popup containers, controllers) and the
utility entries re-exported from the core.

- **The renderer** (`src/use-primitive.ts`, `src/instance.ts`,
  `src/part/`) is the equivalent of Svelte's `use-primitive.svelte.ts`,
  `instance.ts` and `part.svelte`, written with `$watch`, `$run`, `$peek` and
  `$context`. Core instances are kept out of Torpor's deep proxies with
  `opaque()`, since proxying them breaks their internals.
- **Components** were converted from the Svelte sources with
  `scripts/svelte2torp.py`, then fixed by hand where the conversion couldn't
  follow (item lists, calendars, toasts, token inputs, preferences…).
  `python3 scripts/svelte2torp.py` only rewrites files that still carry its
  `// converted` marker, so hand-edited components are left alone.

## Differences from the Svelte version

These follow from Torpor's syntax, not from missing behavior:

- `bind:value` is `&value={$state.value}`.
- A part's `render` snippet is a `render` fill, which receives
  `$slot.props` to spread on your element, `$slot.attach` for its `onmount`,
  and `$slot.state`:

  ```torp
  <Button>
  	<fill name="render">
  		<a href="/home" {...$slot.props} onmount={$slot.attach}>Home</a>
  	</fill>
  </Button>
  ```

- Content receives the part's state as `$slot.state`, not as a snippet
  argument.
- Torpor can't forward a component's slots in a template, so components pass
  theirs to `<Part>` as `slots={$slots}`, and to components they wrap the same
  way.

## Tests

The upstream tests are written against Svelte (`mount`, `flushSync`, Svelte
apps and SSR output), so they were rewritten, not ported: tests over the
renderer and representative families (button, tabs, accordion, collapsible,
switch, checkbox, radio group, toggle and checkbox groups, dialog, popover,
progress, slider, forms), covering roles and ARIA wiring, keyboard behavior,
two-way `&` bindings, controlled values, hidden form inputs, group
membership, `render` fills and `$slot.state`. A smoke test mounts and
unmounts every exported component. Server rendering and hydration are tested
with tabs, the button and a switch: `test/hydrate.test.ts` renders a
component with a Vite SSR server and hydrates it with the client build.

Torpor shortcomings found while porting are recorded in
`~/Source/torpor/FOLLOWUP.md`.
