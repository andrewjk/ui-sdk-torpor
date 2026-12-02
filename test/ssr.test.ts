// @vitest-environment node
import { expect, test } from "vite-plus/test";
import TabsApp from "./components/TabsApp.torp";

// The HTML without Torpor's hydration comments.
const render = async (component: any) => {
	const { body } = await component({}, undefined, undefined);
	return { body: body as string, html: (body as string).replace(/<!.*?>/g, "") };
};

test("the server renders the parts' attributes", async () => {
	const { html } = await render(TabsApp);
	expect(html).toContain(`<div aria-label="Sections" data-slot="tabs-list" role="tablist"`);
	expect(html).toMatch(
		/<button data-slot="tabs-tab" role="tab" id="ui-sdk-t-s\d+-tab-b"[^>]* aria-selected="true"/,
	);
	expect(html).toMatch(/<button [^>]*aria-selected="false" aria-disabled="true"[^>]*>\s*Tab C/);
	expect(html).toMatch(
		/<div data-slot="tabs-panel" role="tabpanel" id="ui-sdk-t-s\d+-panel-b" aria-labelledby="ui-sdk-t-s\d+-tab-b"/,
	);
	expect(html).not.toContain("Panel A");
	// Props the parts take for themselves aren't attributes.
	expect(html).not.toMatch(/ value="/);
});

test("the server writes each instance's id for hydration to read back", async () => {
	const { body } = await render(TabsApp);
	const [, id] = body.match(/<!--t-id:(t-s\d+)-->/)!;
	expect(body).toContain(`id="ui-sdk-${id}-tab-a"`);
});
