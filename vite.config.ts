import torpor from "@torpor/unplugin/vite";
import { readdirSync } from "node:fs";
import { defineConfig, type UserConfig } from "vite-plus";

// Every entry in src, like `tabs.ts`, which package.json exports.
const entries = readdirSync("src").filter(
	(file) => file.endsWith(".ts") && !file.endsWith(".d.ts"),
);

export default defineConfig({
	plugins: [torpor()],
	resolve: { conditions: ["browser"] },
	test: {
		environment: "jsdom",
		include: ["test/**/*.test.ts"],
		setupFiles: ["./test/setup.ts"],
	},
	/**
	 * `.torp` component files are copied to the output folder as-is, and their
	 * imports are kept external so that consumers compile them with
	 * @torpor/unplugin, as @torpor/ui does.
	 */
	pack: {
		entry: {
			...Object.fromEntries(entries.map((file) => [file.slice(0, -3), `src/${file}`])),
			// Imported by SchemaPart.torp, which consumers compile.
			"create-parts/schema": "src/create-parts/schema.ts",
		},
		format: "esm",
		platform: "neutral",
		sourcemap: true,
		exports: false,
		dts: false,
		deps: { neverBundle: [/\.torp$/, /^@ui-sdk\/core/, /^@torpor\/view/] },
		copy: [{ from: ["src/**/*.torp"], flatten: false }],
		onSuccess: "node scripts/postbuild.mjs",
	},
	fmt: {
		useTabs: true,
		printWidth: 100,
		trailingComma: "all",
		importOrder: ["^[../]", "^[./]"],
		importOrderSortSpecifiers: true,
		sortPackageJson: false,
		ignorePatterns: ["pnpm-lock.yaml"],
	},
}) satisfies UserConfig as UserConfig;
