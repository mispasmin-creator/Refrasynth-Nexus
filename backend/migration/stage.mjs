// Offline JSON Lines to CSV. No database driver, network calls or source writes.
import { createInterface } from "node:readline";
import { createReadStream, openSync, writeSync, closeSync } from "node:fs";
const [source, entity, key, input, output] = process.argv.slice(2);
if (
	!["orders", "purchase", "store"].includes(source) ||
	!/^[a-z][a-z0-9_]*$/.test(entity || "") ||
	/user|auth|profile|credential|secret/.test(entity) ||
	!key ||
	!input ||
	!output
)
	throw Error(
		"Provide source entity idField input.jsonl new.csv. Exclude all user and secret tables.",
	);
const file = openSync(output, "wx", 0o600);
const quote = (v) => '"' + String(v).replaceAll('"', '""') + '"';
let count = 0;
try {
	writeSync(file, "source,entity,legacy_id,payload\n");
	for await (const line of createInterface({
		input: createReadStream(input),
		crlfDelay: Infinity,
	})) {
		if (!line.trim()) continue;
		let row;
		try {
			row = JSON.parse(line);
		} catch {
			throw Error("Invalid JSON at record " + (count + 1));
		}
		if (
			!row ||
			typeof row !== "object" ||
			Array.isArray(row) ||
			!Object.hasOwn(row, key) ||
			!(typeof row[key] === "string" || Number.isSafeInteger(row[key])) ||
			!String(row[key]).trim()
		)
			throw Error("Invalid key at record " + (count + 1));
		if (
			/"(?:password|passwd|token|access_token|refresh_token|secret|api_key)"\s*:/i.test(
				line,
			)
		)
			throw Error("Sensitive field at record " + (count + 1));
		writeSync(
			file,
			[source, entity, row[key], line].map(quote).join(",") + "\n",
		);
		count++;
	}
	console.log("Complete records:", count);
} finally {
	closeSync(file);
}
