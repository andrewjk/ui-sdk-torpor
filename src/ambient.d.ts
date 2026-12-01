// Declares `.torp` files as ES modules for TypeScript, so that
// `import Component from "./App.torp"` gets the right type.
declare module "*.torp" {
	import { Component as ComponentType } from "@torpor/view";
	const Component: ComponentType;
	export default Component;
}
