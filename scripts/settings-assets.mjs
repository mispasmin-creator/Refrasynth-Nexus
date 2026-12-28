import { readFileSync, statSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";
import { compile } from "@tailwindcss/node";
import { Scanner } from "@tailwindcss/oxide";

const source = new URL(
	"../frontend/src/workspace/features/settings/Settings.jsx",
	import.meta.url,
);
let cached;
let stamp;
export function settingsAssets() {
	const current = statSync(source).mtimeMs;
	if (cached && stamp === current) return cached;
	stamp = current;
	cached = (async () => {
		const code = readFileSync(source, "utf8");
		const scanner = new Scanner({ sources: [] });
		const candidates = scanner.scanFiles([{ content: code, extension: "jsx" }]);
		const css = await compile(
			'@import "tailwindcss/theme" layer(theme);\n@import "tailwindcss/utilities" layer(utilities) important;',
			{
				base: fileURLToPath(new URL("../", import.meta.url)),
				onDependency: () => {},
			},
		);
		const result = await build({
			entryPoints: [fileURLToPath(source)],
			bundle: true,
			write: false,
			format: "esm",
			platform: "browser",
			jsx: "automatic",
			external: ["../../shared/account.js", "../../shared/access.js", "../../shared/notifications.js"],
			define: { "process.env.NODE_ENV": '"production"' },
			minify: true,
			logLevel: "silent",
		});
		return { js: result.outputFiles[0].text, css: css.build(candidates) };
	})().catch((error) => {
		cached = undefined;
		throw error;
	});
	return cached;
}
