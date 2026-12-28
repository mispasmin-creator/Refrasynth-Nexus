import React, { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { BarChart3, Timer } from "lucide-react";
import MisPage from "./MisPage";
import TatManagementPage from "./TatManagementPage";

const TABS = [
	{ key: "mis", label: "MIS", icon: BarChart3, Component: MisPage },
	{
		key: "tat",
		label: "TAT Management",
		icon: Timer,
		Component: TatManagementPage,
	},
];

export default function MisReportingPage() {
	const [params, setParams] = useSearchParams();
	const visible = TABS.filter((t) => window.allowedTab(t.key));
	const active = visible.find((t) => t.key === params.get("tab")) || visible[0];
	const activeKey = active?.key;
	const [visited, setVisited] = useState(
		() => new Set(activeKey ? [activeKey] : []),
	);

	// Mount each permitted report only on its first visit, then preserve its state.
	useEffect(() => {
		if (!activeKey) return;
		setVisited((previous) =>
			previous.has(activeKey) ? previous : new Set([...previous, activeKey]),
		);
	}, [activeKey]);

	const handleTabChange = (key) => {
		if (key === activeKey) return;
		const next = new URLSearchParams(params);
		next.set("tab", key);
		setParams(next, { replace: true });
	};

	if (!active)
		return (
			<div className="h-full flex items-center justify-center text-xs text-slate-500">
				No reporting tabs available.
			</div>
		);

	return (
		<div data-workspace-tab={activeKey} className="h-full min-w-0 flex flex-col gap-3">
			<div className="shrink-0 flex items-center gap-1 border-b border-slate-200">
				{visible.map((t) => {
					const Icon = t.icon;
					const on = t.key === activeKey;
					return (
						<button
							key={t.key}
							data-workspace-tab={t.key}
							data-workspace-action={t.key === 'mis' ? 'mis' : undefined}
							type="button"
							aria-pressed={on}
							onClick={() => handleTabChange(t.key)}
							className={`-mb-px inline-flex h-9 items-center gap-1.5 px-3 whitespace-nowrap text-xs font-semibold border-b-2 transition-colors ${on ? "border-indigo-600 text-indigo-700" : "border-transparent text-slate-500 hover:text-slate-800 hover:border-slate-300"}`}
						>
							<Icon className="w-3.5 h-3.5 shrink-0" /> {t.label}
						</button>
					);
				})}
			</div>
			<div className="flex-1 min-h-0 min-w-0">
				{visible
					.filter((t) => t.key === activeKey || visited.has(t.key))
					.map((t) => {
						const Page = t.Component;
						return (
							<div
								key={t.key}
								data-workspace-tab={t.key}
								className="h-full min-h-0 min-w-0"
								style={{ display: t.key === activeKey ? undefined : "none" }}
							>
								<Page />
							</div>
						);
					})}
			</div>
		</div>
	);
}
