const viewKey = "rs_impersonation";
const viewToken = sessionStorage.getItem(viewKey);
window.workspaceSessionHeaders = Object.freeze(
	viewToken ? { "x-workspace-impersonation": viewToken } : {},
);
let extensionRequest;
const reads = new Map();
export function request(action, data) {
	if (!data && (action === "check" || action === "state")) {
		if (!reads.has(action)) reads.set(action, performRequest(action).finally(() => reads.delete(action)));
		return reads.get(action);
	}
	if (action !== "extend-impersonation") return performRequest(action, data);
	if (!extensionRequest) extensionRequest = performRequest(action, data).finally(() => { extensionRequest = undefined; });
	return extensionRequest;
}
async function performRequest(action, data) {
	const headers = {
		...window.workspaceSessionHeaders,
		...(data ? { "Content-Type": "application/json" } : {}),
	};
	const res = await fetch(
		"/workspace/" + action,
		data
			? { method: "POST", headers, body: JSON.stringify(data) }
			: { cache: "no-store", headers },
	);
	if (res.status === 401) {
		window.dispatchEvent(new CustomEvent('workspace:session-expired'));
	}
	if (!res.headers.get("Content-Type")?.includes("application/json"))
		throw Error("Restart the workspace server with npm start.");
	const result = await res.json();
	if (!res.ok) throw Object.assign(Error(result.error || "Unable to complete request."), {status: res.status});
	return result;
}
export const state = await request("state");
if (!state.id && viewToken) {
	sessionStorage.removeItem(viewKey);
	location.reload();
}
export async function save(action, data, onValidationError) {
	try {
		const result = await request(action, { ...data, version: state.version });
		state.version = result.version;
		return result;
	} catch (error) {
		onValidationError?.(error.message);
		const {notify} = await import('./notifications.js');
		notify(error.message, 'error');
		return null;
	}
}
