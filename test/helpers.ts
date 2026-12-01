import { mount, unmount } from "@torpor/view";

/** Mounts a component into a container in the document, and returns how to unmount it. */
export function render(component: any, props?: Record<string, unknown>) {
	const container = document.body.appendChild(document.createElement("div"));
	mount(container, component, props);
	return {
		container,
		cleanup: () => {
			unmount(container);
			container.remove();
		},
	};
}
