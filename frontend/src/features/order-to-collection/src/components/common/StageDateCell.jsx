import React from "react";

// Pick the first planned date or last actual date
const pick = (v, last) => {
	const list = (Array.isArray(v) ? v : [v]).filter(
		(x) => x !== undefined && x !== null && String(x).trim() !== "",
	);

	if (list.length === 0) return "";

	return last ? list[list.length - 1] : list[0];
};

// Compact date cell styling
const cellClass =
	"px-2 py-1.5 whitespace-nowrap font-mono text-[11px] text-slate-700";

// Single-line date renderer
const renderDate = (value) => {
	if (!value) {
		return <span className="text-slate-300">—</span>;
	}

	const dateText = String(value).replace(/\s+/g, " ").trim();

	return (
		<div
			style={{
				whiteSpace: "nowrap",
				width: "max-content",
				wordBreak: "normal",
				overflowWrap: "normal",
			}}
			title={dateText}
		>
			{dateText}
		</div>
	);
};

export default function StageDateCell({
	tab,
	planned,
	actual,
	showPlanned = true,
}) {
	const plannedValue = pick(planned, false);
	const actualValue = pick(actual, true);

	if (tab === "Pending") {
		return <td className={cellClass}>{renderDate(plannedValue)}</td>;
	}

	return (
		<>
			{showPlanned && <td className={cellClass}>{renderDate(plannedValue)}</td>}

			<td className={cellClass}>{renderDate(actualValue)}</td>
		</>
	);
}
