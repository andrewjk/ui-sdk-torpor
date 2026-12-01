import "@testing-library/jest-dom/vitest";

// jsdom has no Web Animations API and no layout: nothing animates, and
// scrolling an element into view does nothing.
if (typeof Element !== "undefined") {
	Element.prototype.getAnimations ??= () => [];
	Element.prototype.scrollIntoView ??= () => {};
}
