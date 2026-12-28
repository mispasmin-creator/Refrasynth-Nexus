import React, { useId, useState } from "react";

export const PAGE_SIZES = [10, 25, 50, 100] as const;

export function paginationRange(
	total: number,
	requestedPage: number,
	pageSize: number,
) {
	const size = Math.max(1, Math.trunc(pageSize));
	const pageCount = Math.max(1, Math.ceil(total / size));
	const page = Math.min(pageCount, Math.max(1, Math.trunc(requestedPage)));
	const offset = (page - 1) * size;
	return {
		page,
		pageCount,
		offset,
		start: total === 0 ? 0 : offset + 1,
		end: Math.min(offset + size, total),
	};
}

type ElementWithChildren = React.ReactElement<{
	children?: React.ReactNode;
	colSpan?: number;
}>;

function flattenChildren(children: React.ReactNode): React.ReactNode[] {
	return React.Children.toArray(children).flatMap((child) =>
		React.isValidElement(child) && child.type === React.Fragment
			? flattenChildren((child as ElementWithChildren).props.children)
			: [child],
	);
}

export function tableBodyRows(children: React.ReactNode) {
	const sections = flattenChildren(children);
	const body = sections.find(
		(child) => React.isValidElement(child) && child.type === "tbody",
	) as ElementWithChildren | undefined;
	const rows = body ? flattenChildren(body.props.children) : [];
	// Full-width empty/loading messages stay visible but do not count as records.
	const cells =
		rows.length === 1 && React.isValidElement(rows[0])
			? flattenChildren((rows[0] as ElementWithChildren).props.children)
			: [];
	const isPlaceholder =
		cells.length === 1 &&
		React.isValidElement(cells[0]) &&
		Number((cells[0] as ElementWithChildren).props.colSpan) > 1;
	return {
		sections,
		body,
		rows,
		total: isPlaceholder ? 0 : rows.length,
		isPlaceholder,
	};
}

export type PaginatedTableProps =
	React.TableHTMLAttributes<HTMLTableElement> & {
		paginationKey?: string;
	};

function usePaginationState(total: number, paginationKey: string) {
	const [state, setState] = useState({ page: 1, size: 25, key: paginationKey });
	// Reset immediately when the caller's search, filter or tab changes.
	if (state.key !== paginationKey)
		setState({ ...state, key: paginationKey, page: 1 });
	const range = paginationRange(
		total,
		state.key === paginationKey ? state.page : 1,
		state.size,
	);
	if (state.key === paginationKey && state.page !== range.page)
		setState({ ...state, page: range.page });
	return {
		range,
		size: state.size,
		move: (page: number) => setState({ ...state, key: paginationKey, page }),
		resize: (size: number) => setState({ size, page: 1, key: paginationKey }),
	};
}

export function PaginatedTable({
	children,
	paginationKey = "",
	...props
}: PaginatedTableProps) {
	const content = tableBodyRows(children);
	const pagination = usePaginationState(content.total, paginationKey);
	const { range, size } = pagination;
	const tableChildren = content.sections.map((section) =>
		section === content.body
			? React.cloneElement(
					content.body!,
					{},
					content.isPlaceholder
						? content.rows
						: content.rows.slice(range.offset, range.offset + size),
				)
			: section,
	);
	return (
		<>
			<table {...props}>{tableChildren}</table>
			<PaginationControls
				{...pagination}
				total={content.total}
				label={props["aria-label"] || "Table"}
			/>
		</>
	);
}

export function PaginatedCollection<T>({
	items,
	paginationKey,
	label,
	children,
	dense = false,
}: {
	items: T[];
	paginationKey: string;
	label: string;
	children: (items: T[]) => React.ReactNode;
	/** Opt-in compact layout for the dashboard Kanban only. */
	dense?: boolean;
}) {
	const pagination = usePaginationState(items.length, paginationKey);
	return (
		<>
			{children(
				items.slice(
					pagination.range.offset,
					pagination.range.offset + pagination.size,
				),
			)}
			{items.length > 0 && (
				<PaginationControls
					{...pagination}
					total={items.length}
					label={label}
					compact
					dense={dense}
				/>
			)}
		</>
	);
}

function PaginationControls({
	range,
	size,
	move,
	resize,
	total,
	label,
	compact = false,
	dense = false,
}: {
	range: ReturnType<typeof paginationRange>;
	size: number;
	move: (page: number) => void;
	resize: (size: number) => void;
	total: number;
	label: string;
	compact?: boolean;
	dense?: boolean;
}) {
	const selectId = useId();
	const buttonClass =
		"inline-flex items-center justify-center min-w-8 h-8 px-2 rounded-lg border border-slate-200 bg-[var(--surface)] text-slate-600 hover:bg-indigo-50 hover:text-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer";

	// Only the explicitly opted-in Kanban uses this single-line footer.
	// Page counts, page sizes, page navigation and all other callers are unchanged.
	if (compact && dense) {
		const denseButtonClass =
			"inline-flex h-6 w-6 shrink-0 cursor-pointer items-center justify-center rounded border border-slate-200 bg-[var(--surface)] text-sm leading-none text-slate-600 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500";
		return (
			<nav
				aria-label={`${label} pagination`}
				className="mt-auto flex min-h-[37px] w-full shrink-0 items-center justify-between gap-1 overflow-x-auto border-t border-slate-200 bg-[var(--surface)] px-1.5 py-1.5 text-[10px] leading-4 text-slate-600 print:hidden"
			>
				<p
					aria-live="polite"
					className="m-0 shrink-0 whitespace-nowrap tabular-nums"
					title={`Showing ${range.start}–${range.end} of ${total} entries`}
				>
					<span className="sr-only">Showing </span>
					{range.start}–{range.end} of {total}
					<span className="sr-only"> entries</span>
				</p>
				<label
					htmlFor={selectId}
					className="flex shrink-0 items-center gap-1 whitespace-nowrap"
				>
					Rows
					<select
						id={selectId}
						value={size}
						onChange={(event) => resize(Number(event.target.value))}
						className="h-6 w-[48px] cursor-pointer rounded border border-slate-200 bg-[var(--surface)] pl-1 text-[10px] text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
					>
						{PAGE_SIZES.map((pageSize) => (
							<option key={pageSize} value={pageSize}>
								{pageSize}
							</option>
						))}
					</select>
				</label>
				<div className="flex shrink-0 items-center gap-1">
					<button
						type="button"
						aria-label="Previous page"
						disabled={range.page === 1}
						onClick={() => move(range.page - 1)}
						className={denseButtonClass}
					>
						‹
					</button>
					<span
						className="whitespace-nowrap tabular-nums"
						title={`Page ${range.page} of ${range.pageCount}`}
					>
						<span className="sr-only">Page </span>
						{range.page} of {range.pageCount}
					</span>
					<button
						type="button"
						aria-label="Next page"
						disabled={range.page === range.pageCount}
						onClick={() => move(range.page + 1)}
						className={denseButtonClass}
					>
						›
					</button>
				</div>
			</nav>
		);
	}

	return (
		<nav
			aria-label={`${label} pagination`}
			className={`${compact ? "mt-3 rounded-lg px-2 py-2" : "sticky bottom-0 left-0 z-30 px-4 py-3"} w-full flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-[var(--surface)] text-xs text-slate-600 print:hidden`}
		>
			<p aria-live="polite">
				Showing {range.start}–{range.end} of {total} entries
			</p>
			<div className="flex flex-wrap items-center gap-3">
				<label
					htmlFor={selectId}
					className="flex items-center gap-2 whitespace-nowrap"
				>
					{compact ? "Rows" : "Rows per page"}
					<select
						id={selectId}
						value={size}
						onChange={(event) => resize(Number(event.target.value))}
						className="h-8 rounded-lg border border-slate-200 bg-[var(--surface)] px-2 text-slate-700 cursor-pointer"
					>
						{PAGE_SIZES.map((size) => (
							<option key={size} value={size}>
								{size}
							</option>
						))}
					</select>
				</label>
				<div className="flex items-center gap-1.5">
					{!compact ? (
						<button
							type="button"
							aria-label="First page"
							disabled={range.page === 1}
							onClick={() => move(1)}
							className={buttonClass}
						>
							«
						</button>
					) : null}
					<button
						type="button"
						aria-label="Previous page"
						disabled={range.page === 1}
						onClick={() => move(range.page - 1)}
						className={buttonClass}
					>
						{compact ? "‹" : "Previous"}
					</button>
					<span className="px-2 whitespace-nowrap">
						Page {range.page} of {range.pageCount}
					</span>
					<button
						type="button"
						aria-label="Next page"
						disabled={range.page === range.pageCount}
						onClick={() => move(range.page + 1)}
						className={buttonClass}
					>
						{compact ? "›" : "Next"}
					</button>
					{!compact ? (
						<button
							type="button"
							aria-label="Last page"
							disabled={range.page === range.pageCount}
							onClick={() => move(range.pageCount)}
							className={buttonClass}
						>
							»
						</button>
					) : null}
				</div>
			</div>
		</nav>
	);
}
