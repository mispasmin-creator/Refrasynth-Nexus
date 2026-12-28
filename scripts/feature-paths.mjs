const directories = {
	orders: "order-to-collection",
	purchase: "purchase",
	store: "store-and-inventory",
};

export function featureRoot(module) {
	if (!Object.hasOwn(directories, module))
		throw new Error("Unknown module: " + module);
	return "frontend/src/features/" + directories[module];
}
