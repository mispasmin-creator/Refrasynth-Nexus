import { spawn } from "node:child_process";
import {
	mkdirSync,
	cpSync,
	writeFileSync,
	existsSync,
	readdirSync,
	statSync,
	readFileSync,
} from "node:fs";
import { join, resolve } from "node:path";
import { featureRoot } from "./feature-paths.mjs";
import catalog from "../backend/navigation/catalog.mjs";
import { settingsAssets } from "./settings-assets.mjs";

const names = Object.keys(catalog);
const mode = process.argv[2] || "all";
if (!["all", "fast", "shell", ...names].includes(mode))
	throw new Error(`Unknown development mode: ${mode}`);
const selected = mode === "all" ? names : names.includes(mode) ? [mode] : [];
const children = new Set();
let stopping = false,
	timer,
	syncing = false;
function stop(code = 0) {
	if (stopping) return;
	stopping = true;
	clearInterval(timer);
	process.exitCode = code;
	for (const child of children) child.kill();
}
process.on("SIGINT", () => stop());
process.on("SIGTERM", () => stop());
function run(args, cwd = process.cwd(), persistent = false) {
	return new Promise((resolve, reject) => {
		const child = spawn(process.execPath, args, { cwd, stdio: "inherit" });
		children.add(child);
		child.once("error", reject);
		child.once("exit", (code, signal) => {
			children.delete(child);
			if (stopping) return resolve();
			if (code !== 0 || signal || persistent)
				return reject(new Error(`Process exited: ${code ?? signal}`));
			resolve();
		});
	});
}
const revision = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;
async function syncShell() {
	mkdirSync("dist", { recursive: true });
	cpSync("frontend/src/workspace", "dist", { recursive: true });
	cpSync("frontend/public/favicon.png", "dist/favicon.png");
	const settings = await settingsAssets();
	writeFileSync("dist/features/settings/Settings.js", settings.js);
	writeFileSync("dist/features/settings/settings-tailwind.css", settings.css);
	writeFileSync("dist/catalog.json", JSON.stringify(catalog, null, 2));
	// Development-only script, injected into the generated HTML, never source shell.
	const html = readFileSync("frontend/src/workspace/index.html", "utf8");
	writeFileSync(
		"dist/index.html",
		html.replace(
			"</body>",
			'<script src="/dev-shell-reload.js" defer></script></body>',
		),
	);
	writeFileSync(
		"dist/dev-shell-reload.js",
		`let previous; let busy=false; setInterval(async()=>{if(busy)return;busy=true;try{const r=await fetch('/dev-shell-revision.json',{cache:'no-store'});if(!r.ok)return;const {revision}=await r.json();if(previous&&previous!==revision)location.reload();previous=revision;}catch{}finally{busy=false;}},1000);`,
	);
	writeFileSync(
		"dist/dev-shell-revision.json",
		JSON.stringify({ revision: revision() }),
	);
}
function fingerprint(dir) {
	return readdirSync(dir, { withFileTypes: true })
		.sort((a, b) => a.name.localeCompare(b.name))
		.map((entry) => {
			const p = join(dir, entry.name);
			return entry.isDirectory()
				? fingerprint(p)
				: entry.isFile()
					? `${p}:${statSync(p).mtimeMs}:${statSync(p).size}`
					: "";
		})
		.join("|");
}
function shellStamp() {
	return fingerprint("frontend/src/workspace");
}
function buildArgs(name, watch) {
	return [
		resolve("node_modules/vite/bin/vite.js"),
		"build",
		"--config",
		resolve("vite.config.js"),
		...(watch ? ["--watch"] : []),
		"--mode",
		"development",
		"--minify",
		"false",
		"--base",
		`/${name}/`,
		"--outDir",
		resolve("dist", name),
		watch ? "--no-emptyOutDir" : "--emptyOutDir",
	];
}
try {
	await syncShell();
	let stamp = shellStamp();
	// Populate only missing outputs. Existing working builds stay available.
	for (const name of names) {
		if (!existsSync(`dist/${name}/index.html`)) {
			console.log(`Preparing missing build: ${name}`);
			await run(buildArgs(name, false), featureRoot(name));
			if (stopping) break;
		}
	}
	if (!stopping) {
		console.log(
			`Mode: ${mode}; watching: ${selected.join(", ") || "shell only"}`,
		);
		run(["backend/serve.mjs"], process.cwd(), true).catch((e) => {
			console.error(e);
			stop(1);
		});
		for (const name of selected)
			run(buildArgs(name, true), featureRoot(name), true).catch((e) => {
				console.error(e);
				stop(1);
			});
		timer = setInterval(async () => {
			if (syncing) return;
			syncing = true;
			try {
				const next = shellStamp();
				if (next !== stamp) {
					await syncShell();
					stamp = next;
					console.log("Shell updated.");
				}
			} catch (e) {
				console.warn("Shell sync retry:", e.message);
			} finally {
				syncing = false;
			}
		}, 750);
		console.log(
			"Shell auto-reloads; refresh browser after a module build completes.",
		);
		console.log("Restart after navigation catalog or server changes.");
	}
} catch (e) {
	console.error(e);
	stop(1);
}
