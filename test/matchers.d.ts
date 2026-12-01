// jest-dom's matchers on `vite-plus/test`'s `expect`, which jest-dom only
// declares for `vitest`.
import type { TestingLibraryMatchers } from "@testing-library/jest-dom/matchers";
import "vite-plus/test";

declare module "vite-plus/test" {
	interface Assertion<T = any> extends TestingLibraryMatchers<any, T> {}
	interface AsymmetricMatchersContaining extends TestingLibraryMatchers<any, any> {}
}
