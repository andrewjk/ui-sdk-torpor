# ui-sdk-torpor

[UI SDK](https://ui-sdk.dev) for [Torpor](https://github.com/andrewjk/torpor). A library of behaviors for agents to build and drive the next generation of user interfaces.

Keyboard navigation, focus, selection, dismissal, popups, drag and drop and the ARIA they need live in [`@ui-sdk/core`](https://github.com/vercel-labs/ui). This package is its Torpor adapter, with every component of the official adapters, written as `.torp` components.

**[Read the docs](https://ui-sdk.dev/docs)**

## Install

UI SDK is in beta. Install core and the Torpor adapter:

```bash
npm install ui-sdk-torpor @ui-sdk/core
```

The components ship as `.torp` files, which your app compiles with Torpor's bundler plugin, like its own components:

```ts
// vite.config.ts
import torpor from "@torpor/unplugin/vite";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [torpor()],
});
```

Then give your agent the UI SDK skill:

```bash
npx skills@latest add vercel-labs/ui --skill ui-sdk
```

## Usage

Each family of components has its own entry, with the same names as the other adapters:

```torp
import { Tabs, TabsList, TabsPanel, TabsTab } from "ui-sdk-torpor/tabs";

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

The components are unstyled. Style them by their `data-*` attributes, like `[data-selected]`.

## Example

Every component in UI SDK is built from behaviors. You start by creating the primitive with behaviors.

Don't worry, you don't need to learn how to write this. Your agents will.

```ts
import { createFocusRecovery, definePrimitive } from "@ui-sdk/core";

const searchField = definePrimitive({
	name: "search-field",
	state: () => ({ value: "" }),
	api: (context) => ({
		set: (value: string) => context.store.set({ value }),
		recovery: createFocusRecovery({ fallback: () => context.element("input") }),
	}),
	slots: (slot) => ({
		input: slot({
			attrs: (state) => ({ value: state.value }),
			on: {
				input: (event, { api }) => api.set((event.target as HTMLInputElement).value),
			},
		}),
		clear: slot({
			present: (state) => state.value !== "",
			attrs: () => ({ type: "button" }),
			press: ({ api }) => api.set(""),
			bind: (el, part) => part.api.recovery.bind(el, part),
		}),
	}),
});

export { searchField };
```

Then make its parts with `createParts`. The parts are the same in every framework:

```ts
// search-field-parts.ts
import { createParts } from "ui-sdk-torpor/primitive";
import { searchField } from "./search-field";

const parts = createParts(searchField, { input: "input", clear: "button" });

export const SearchField = parts.Root;
export const SearchFieldInput = parts.Input;
export const SearchFieldClear = parts.Clear;
```

And render them in a component:

```torp
import { SearchField, SearchFieldClear, SearchFieldInput } from "./search-field-parts";

export default function Search() {
	@render {
		<SearchField>
			<SearchFieldInput placeholder="Search" />
			<SearchFieldClear>Clear</SearchFieldClear>
		</SearchField>
	}
}
```

## Coming from another adapter

The components and their props are the same as in the other adapters. What changes is Torpor's syntax:

- A bound value is `&value={$state.value}`, like Svelte's `bind:value`, or `&{$state.value}` when the names match.
- A part's `render` prop is a `render` fill. It receives `$slot.props` to spread on your own element, with an `onmount` that binds it, and `$slot.state`:

  ```torp
  <Button>
  	<fill name="render">
  		<a href="/home" {...$slot.props}>Home</a>
  	</fill>
  </Button>
  ```

- Content receives the part's state as `$slot.state`.

## Development

This adapter is ported from [`@ui-sdk/svelte`](https://github.com/vercel-labs/ui/tree/main/packages/svelte), at upstream version `0.1.0-beta.23`. `scripts/svelte2torp.py` converts its components, and only rewrites files that still carry its `// converted` marker, so components fixed by hand are left alone.

- `pnpm build`: type checks, packs `dist`, and copies the `.torp` files there for apps to compile, each with a `.d.torp.ts` declaration of its props
- `pnpm check`: type checks with `tsgo` and `torp-check`
- `pnpm test`: runs the tests with Vitest and jsdom, including server rendering and hydration
- `pnpm format`: formats with `vp fmt`

## License

Apache-2.0, like [UI SDK](https://github.com/vercel-labs/ui).

## Beta terms

UI SDK is currently in beta and subject to the [Vercel beta terms](https://vercel.com/docs/release-phases/public-beta-agreement); the framework, APIs, documentation, and behavior may change before general availability.
