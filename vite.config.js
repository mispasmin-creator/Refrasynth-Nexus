import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react, { reactCompilerPreset } from "@vitejs/plugin-react";
import babel from "@rolldown/plugin-babel";
import tailwindcss from "@tailwindcss/vite";
import { featureRoot } from "./scripts/feature-paths.mjs";

const workspace = fileURLToPath(new URL(".", import.meta.url));

export function featureViteConfig(feature, { compileReact = true } = {}) {
	const root = resolve(workspace, featureRoot(feature));
	const alias =
		feature === "store"
			? { "@": resolve(root, "src") }
			: feature === "purchase"
				? { "@": root }
				: {};
	const hmrDisabled =
		feature === "purchase" && process.env.DISABLE_HMR === "true";

	return {
		root,
    	// publicDir: resolve(workspace, "frontend", "public"),
		cacheDir: resolve(workspace, "node_modules", ".vite", feature),
		plugins: [
			react(),
			...(compileReact ? [babel({ presets: [reactCompilerPreset()] })] : []),
			tailwindcss(),
		],
		resolve: {
			alias,
			// PDFKit's standard-font registry is module scoped. The font loader
			// and renderer must use one instance, including during pre-bundling.
			...(feature === "store" ? { dedupe: ["pdfkit"] } : {}),
		},
		// Purchase loads chart code on first dashboard navigation. Pre-bundle it with the shell.
		...(feature === "purchase"
			? { optimizeDeps: { include: ["recharts"] } }
			: {}),
		server: hmrDisabled ? { hmr: false, watch: null } : {},
	};
}

export default defineConfig(() => {
	const feature = ["orders", "purchase", "store"].find(
		(name) => resolve(workspace, featureRoot(name)) === process.cwd(),
	);
	if (!feature)
		throw new Error(
			"Use npm run dev or npm run build from the workspace root.",
		);
	return featureViteConfig(feature);
});
