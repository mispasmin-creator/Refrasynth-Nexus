"use client";

import {
	type ColumnDef,
	flexRender,
	getCoreRowModel,
	getFilteredRowModel,
	getSortedRowModel,
	useReactTable,
	type SortingState,
	type VisibilityState,
	type OnChangeFn,
	type RowSelectionState,
	type TableMeta,
} from "@tanstack/react-table";

import {
	useState,
	useRef,
	useLayoutEffect,
	useMemo,
	useEffect,
	useId,
	type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { Input } from "../ui/input";
import {
	ArrowDown,
	ArrowUp,
	ArrowUpDown,
	Package,
	Search,
	ListFilter,
	RefreshCw,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "../ui/button";
import {
	DropdownMenu,
	DropdownMenuTrigger,
	DropdownMenuContent,
	DropdownMenuCheckboxItem,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuLabel,
} from "../ui/dropdown-menu";

interface DataTableProps<TData, TValue> {
	columns: ColumnDef<TData, TValue>[];
	visibleRows?: number;
	paginationSize?: number;
	compact?: boolean;
	totalRecords?: number;
	data: TData[];
	searchFields?: string[];
	dataLoading?: boolean;
	onRefresh?: () => Promise<void>;
	children?: ReactNode;
	className?: string;
	extraActions?: ReactNode;
	toolbarTabs?: ReactNode;
	inlineToolbar?: boolean;
	filterFields?: { key: string; label: string }[];
	filterSource?: TData[];
	rowSelection?: Record<string, boolean>;
	onRowSelectionChange?: OnChangeFn<RowSelectionState>;
	getRowId?: (row: TData) => string;
	meta?: TableMeta<TData>;
	enableColumnVisibility?: boolean;
	columnVisibility?: VisibilityState;
	onColumnVisibilityChange?: OnChangeFn<VisibilityState>;
}

function globalFilterFn<TData>(
	row: TData,
	columnIds: string[],
	filterValue: string,
) {
	return columnIds.some((columnId) => {
		const value = (row as Record<string, unknown>)[columnId];
		return String(value ?? "")
			.toLowerCase()
			.includes(filterValue.toLowerCase());
	});
}

export default function DataTable<TData, TValue>({
	columns,
	visibleRows = 7,
	paginationSize,
	compact = false,
	totalRecords,
	data,
	searchFields = [],
	dataLoading,
	onRefresh,
	children: _children, // <-- underscore avoids TS unused variable error
	className,
	extraActions,
	toolbarTabs,
	inlineToolbar = false,
	filterFields = [],
	filterSource,
	rowSelection = {},
	onRowSelectionChange,
	getRowId,
	meta,
	enableColumnVisibility = false,
	columnVisibility,
	onColumnVisibilityChange,
}: DataTableProps<TData, TValue>) {
	const [globalFilter, setGlobalFilter] = useState("");
	const [fieldFilters, setFieldFilters] = useState<Record<string, string[]>>(
		{},
	);
	const [filterOpen, setFilterOpen] = useState(false);
	const filterButton = useRef<HTMLButtonElement>(null);
	const filterPanel = useRef<HTMLDivElement>(null);
	const filterPanelId = useId();
	const [filterPosition, setFilterPosition] = useState({
		top: 0,
		left: 0,
		width: 256,
		maxHeight: 320,
	});
	const filterCount = Object.values(fieldFilters).reduce(
		(n, values) => n + values.length,
		0,
	);
	const filteredData = useMemo(
		() =>
			data.filter((record) =>
				Object.entries(fieldFilters).every(
					([key, values]) =>
						!values.length ||
						values.includes(
							String((record as Record<string, unknown>)[key] ?? ""),
						),
				),
			),
		[data, fieldFilters],
	);
	useLayoutEffect(() => {
		if (!filterOpen) return;
		const position = () => {
			const rect = filterButton.current?.getBoundingClientRect();
			if (!rect) return;
			const width = Math.min(256, window.innerWidth - 16);
			const below = window.innerHeight - rect.bottom - 12;
			const above = rect.top - 12;
			const upward = below < 240 && above > below;
			const maxHeight = Math.max(60, Math.min(320, upward ? above : below));
			const height = Math.min(
				filterPanel.current?.scrollHeight ?? maxHeight,
				maxHeight,
			);
			setFilterPosition({
				top: upward ? Math.max(8, rect.top - height - 4) : rect.bottom + 4,
				left: Math.max(
					8,
					Math.min(rect.right - width, window.innerWidth - width - 8),
				),
				width,
				maxHeight,
			});
		};
		position();
		window.addEventListener("resize", position);
		window.addEventListener("scroll", position, true);
		return () => {
			window.removeEventListener("resize", position);
			window.removeEventListener("scroll", position, true);
		};
	}, [filterOpen]);
	useEffect(() => {
		if (!filterOpen) return;
		const outside = (event: PointerEvent) => {
			const target = event.target as Node;
			if (
				!filterPanel.current?.contains(target) &&
				!filterButton.current?.contains(target)
			)
				setFilterOpen(false);
		};
		const escape = (event: KeyboardEvent) => {
			if (event.key === "Escape") {
				setFilterOpen(false);
				filterButton.current?.focus();
			}
		};
		document.addEventListener("pointerdown", outside);
		document.addEventListener("keydown", escape);
		return () => {
			document.removeEventListener("pointerdown", outside);
			document.removeEventListener("keydown", escape);
		};
	}, [filterOpen]);
	const [sorting, setSorting] = useState<SortingState>([]);
	const [localColumnVisibility, setLocalColumnVisibility] =
		useState<VisibilityState>({});
	const table = useReactTable({
		data: filteredData,
		columns,
		getCoreRowModel: getCoreRowModel(),
		getFilteredRowModel: getFilteredRowModel(),
		getSortedRowModel: getSortedRowModel(),
		globalFilterFn: (row, _, filterValue) =>
			row?.original
				? globalFilterFn(row.original, searchFields || [], filterValue)
				: false,
		getRowId,
		meta,
		onSortingChange: setSorting,
		onColumnVisibilityChange:
			onColumnVisibilityChange ?? setLocalColumnVisibility,
		state: {
			globalFilter,
			rowSelection: rowSelection || {},
			sorting,
			columnVisibility: columnVisibility ?? localColumnVisibility,
		},
		onGlobalFilterChange: setGlobalFilter,
		onRowSelectionChange: onRowSelectionChange,
	});

	const frameRef = useRef<HTMLDivElement>(null);
	const tableRef = useRef<HTMLTableElement>(null);
	const rows = table.getRowModel().rows;
	const [page, setPage] = useState(0);
	const pageSize = Math.max(1, paginationSize || 8);
	const pageCount = Math.max(1, Math.ceil(rows.length / pageSize));
	const currentPage = Math.min(page, pageCount - 1);
	const displayedRows = paginationSize
		? rows.slice(currentPage * pageSize, (currentPage + 1) * pageSize)
		: rows;
	useEffect(() => {
		if (paginationSize) setPage(0);
	}, [data, sorting, globalFilter, fieldFilters, paginationSize]);
	useEffect(() => {
		if (page !== currentPage) setPage(currentPage);
	}, [page, currentPage]);
	const rowLimit = paginationSize
		? pageSize
		: Math.max(1, Math.floor(visibleRows) || 7);
	useLayoutEffect(() => {
		const frame = frameRef.current;
		const element = tableRef.current;
		if (!frame || !element) return;
		const measure = () => {
			const bodyRows = Array.from(element.tBodies[0]?.rows ?? []);
			if (className?.includes("indent-approval-frame"))
				frame.style.setProperty(
					"--indent-visible-width",
					`${frame.clientWidth}px`,
				);
			if (paginationSize || bodyRows.length <= rowLimit) {
				frame.style.removeProperty("max-height");
				if (className?.includes("indent-approval-frame"))
					frame.style.setProperty("max-block-size", "none", "important");
				return;
			}
			const headerHeight = element.tHead?.getBoundingClientRect().height ?? 0;
			const bodyHeight = bodyRows
				.slice(0, rowLimit)
				.reduce((sum, row) => sum + row.getBoundingClientRect().height, 0);
			const chrome = frame.offsetHeight - frame.clientHeight;
			const next = `${Math.ceil(headerHeight + bodyHeight + chrome)}px`;
			if (className?.includes("indent-approval-frame")) {
				if (frame.style.getPropertyValue("max-block-size") !== next)
					frame.style.setProperty("max-block-size", next, "important");
			} else if (frame.style.maxHeight !== next) frame.style.maxHeight = next;
		};
		measure();
		const observer = new ResizeObserver(measure);
		observer.observe(frame);
		observer.observe(element);
		if (element.tHead) observer.observe(element.tHead);
		Array.from(element.tBodies[0]?.rows ?? [])
			.slice(0, rowLimit)
			.forEach((row) => observer.observe(row));
		return () => observer.disconnect();
	}, [
		rows,
		currentPage,
		paginationSize,
		dataLoading,
		rowLimit,
		columnVisibility,
		localColumnVisibility,
		className,
	]);

	return (
		<div
			className={cn(
				"min-w-0 grid",
				inlineToolbar && "rs-inline-table-layout",
				inlineToolbar
					? "p-0 gap-2"
					: compact
						? "px-3 pb-2 pt-1 gap-1"
						: "p-3 sm:p-5 gap-3",
			)}
		>
			<div
				className={cn(
					inlineToolbar
						? "flex flex-nowrap items-center w-full min-w-0 gap-2 overflow-x-auto py-1"
						: "flex flex-wrap items-center w-full gap-3",
					!searchFields.length &&
						!extraActions &&
						!toolbarTabs &&
						!filterFields.length &&
						!_children &&
						!enableColumnVisibility &&
						"hidden",
				)}
			>
				{searchFields.length !== 0 && (
					<div
						className={cn(
							"relative w-full max-w-xs",
							inlineToolbar && "min-w-[140px] flex-1",
						)}
					>
						<Search
							aria-hidden="true"
							className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-400"
						/>
						<Input
							aria-label="Search records"
							placeholder="Search..."
							value={globalFilter}
							onChange={(e) => setGlobalFilter(e.target.value)}
							className={cn(
								"w-full pl-9 border-blue-100 bg-white focus-visible:ring-blue-300",
								inlineToolbar && "!h-[34px] !min-h-[34px]",
							)}
						/>
					</div>
				)}
				{(onRefresh || extraActions ||
					_children ||
					enableColumnVisibility ||
					toolbarTabs ||
					filterFields.length > 0) && (
					<div className="flex items-center gap-2 ml-auto shrink-0">
						{onRefresh && (
							<Button type="button" variant="outline" size="sm" data-workspace-refresh="table"
								disabled={dataLoading} onClick={() => void onRefresh()}>
								<RefreshCw className="size-4" aria-hidden="true" /> Refresh
							</Button>
						)}
						{toolbarTabs}
						{filterFields.length > 0 && (
							<>
								<button
									ref={filterButton}
									type="button"
									aria-expanded={filterOpen}
									aria-controls={filterOpen ? filterPanelId : undefined}
									onClick={() => setFilterOpen((v) => !v)}
									className="indent-toolbar-control rs-indent-filter-trigger inline-flex items-center gap-1.5 border border-blue-100 rounded-md px-3 text-xs font-medium cursor-pointer whitespace-nowrap"
									style={{
										height: 30,
										minHeight: 30,
										color: "var(--theme-text,#10243e)",
										background: "var(--theme-surface,#fff)",
									}}
								>
									<ListFilter className="size-4" />
									Filter{filterCount > 0 && ` (${filterCount})`}
								</button>
								{filterOpen &&
									createPortal(
										<div
											ref={filterPanel}
											id={filterPanelId}
											data-rfs-glass-menu=""
											role="group"
											aria-label="Record filters"
											className="rs-indent-filter-menu rounded-lg border shadow-lg p-2 overflow-y-auto"
											style={{
												position: "fixed",
												zIndex: 9999,
												...filterPosition,
												background: "var(--theme-surface,#fff)",
												color: "var(--theme-text,#10243e)",
												borderColor: "var(--theme-border,#d5e3f5)",
											}}
										>
											<div className="flex items-center justify-between gap-2 px-2 py-1">
												<strong className="text-xs">Filters</strong>
												<button
													type="button"
													className="rs-indent-filter-clear text-xs cursor-pointer"
													onClick={() => setFieldFilters({})}
												>
													Clear all filters
												</button>
											</div>
											{filterFields.map(({ key, label }) => {
												const options = Array.from(
													new Set(
														(filterSource ?? data).map((record) =>
															String(
																(record as Record<string, unknown>)[key] ?? "",
															),
														),
													),
												)
													.filter(Boolean)
													.sort();
												const selected = fieldFilters[key] ?? [];
												const toggle = (value: string) =>
													setFieldFilters((prev) => {
														const current = prev[key] ?? [];
														const next = { ...prev };
														const values = current.includes(value)
															? current.filter((v) => v !== value)
															: [...current, value];
														if (values.length) next[key] = values;
														else delete next[key];
														return next;
													});
												const clear = () =>
													setFieldFilters((prev) => {
														const next = { ...prev };
														delete next[key];
														return next;
													});
												const option = (
													text: string,
													checked: boolean,
													action: () => void,
												) => (
													<button
														key={text}
														type="button"
														role="checkbox"
														aria-checked={checked}
														data-state={checked ? "checked" : "unchecked"}
														className="rs-indent-filter-option flex w-full items-center gap-2 rounded-md px-2 py-1 text-left cursor-pointer"
														onClick={action}
													>
														<span
															aria-hidden="true"
															className="inline-flex size-4 shrink-0 items-center justify-center rounded border border-blue-300"
															style={{
																background: checked ? "#0866dc" : "transparent",
																color: "#fff",
															}}
														>
															{checked ? "✓" : ""}
														</span>
														<span className="break-words min-w-0">{text}</span>
													</button>
												);
												return (
													<div
														key={key}
														className="border-t border-blue-100 mt-1 pt-1"
													>
														<div
															className="px-2 py-1 text-xs font-semibold"
															style={{ color: "var(--theme-muted,#64748b)" }}
														>
															{label.toUpperCase()}
														</div>
														{option(
															`All ${label.toLowerCase()}`,
															!selected.length,
															clear,
														)}
														{options.map((value) =>
															option(value, selected.includes(value), () =>
																toggle(value),
															),
														)}
														{!options.length && (
															<div
																className="px-2 py-1 text-xs"
																style={{ color: "var(--theme-muted,#64748b)" }}
															>
																No values available — no records loaded
															</div>
														)}
													</div>
												);
											})}
										</div>,
										document.body,
									)}
							</>
						)}

						{enableColumnVisibility && (
							<DropdownMenu>
								<DropdownMenuTrigger asChild>
									<Button type="button" variant="outline">
										Columns
									</Button>
								</DropdownMenuTrigger>
								<DropdownMenuContent
									align="end"
									className="max-h-80 w-64 overflow-y-auto"
								>
									<DropdownMenuLabel>Show / hide columns</DropdownMenuLabel>
									<DropdownMenuItem
										onSelect={() => table.resetColumnVisibility(true)}
									>
										Show all
									</DropdownMenuItem>
									<DropdownMenuSeparator />
									{table
										.getAllLeafColumns()
										.filter((column) => column.getCanHide())
										.map((column) => (
											<DropdownMenuCheckboxItem
												key={column.id}
												checked={column.getIsVisible()}
												disabled={
													column.getIsVisible() &&
													table.getVisibleLeafColumns().length === 1
												}
												onSelect={(event) => event.preventDefault()}
												onCheckedChange={(value) =>
													column.toggleVisibility(value === true)
												}
											>
												{typeof column.columnDef.header === "string"
													? column.columnDef.header
													: column.id}
											</DropdownMenuCheckboxItem>
										))}
								</DropdownMenuContent>
							</DropdownMenu>
						)}
						{extraActions}
						{_children}
					</div>
				)}
			</div>

			<div className="relative min-w-0 max-w-full">
				<div
					ref={frameRef}
					tabIndex={0}
					role="region"
					aria-label="Records table"
					style={compact ? { height: "auto", minHeight: 0 } : undefined}
					className={cn(
						"rounded-lg border border-blue-100 w-full overflow-auto bg-white",
						!compact && "rs-store-table",
						className,
					)}
				>
					<table
						ref={tableRef}
						className="w-full min-w-max border-separate border-spacing-0 text-sm"
					>
						<thead className="sticky top-0 z-10 bg-[#EAF2FC]">
							{table.getHeaderGroups().map((headerGroup) => (
								<tr key={headerGroup.id}>
									{headerGroup.headers.map((header) => {
										return (
											<th
												key={header.id}
												data-column-id={header.column.id}
												colSpan={header.colSpan}
												className={cn(
													"bg-[#EAF2FC] h-10 px-3 align-middle font-medium text-slate-700 border-b border-blue-100",
													compact && "!h-8 !px-2 !py-1",
													header.column.getCanSort()
														? "cursor-pointer select-none group"
														: "",
												)}
												onClick={header.column.getToggleSortingHandler()}
											>
												<div className="flex items-center w-full h-full">
													<div className="flex-1 flex justify-center min-w-0">
														<span className="truncate text-center font-bold px-1">
															{header.isPlaceholder
																? null
																: flexRender(
																		header.column.columnDef.header,
																		header.getContext(),
																	)}
														</span>
													</div>
													{header.column.getCanSort() && (
														<div className="w-6 shrink-0 flex items-center justify-end">
															{{
																asc: (
																	<ArrowUp className="h-4 w-4 text-primary" />
																),
																desc: (
																	<ArrowDown className="h-4 w-4 text-primary" />
																),
															}[header.column.getIsSorted() as string] ?? (
																<ArrowUpDown className="h-4 w-4 opacity-0 group-hover:opacity-50 transition-opacity" />
															)}
														</div>
													)}
												</div>
											</th>
										);
									})}
								</tr>
							))}
						</thead>

						<tbody>
							{dataLoading ? (
								Array.from({ length: rowLimit }, (_, row) => (
									<tr
										key={row}
										className="loading-row h-11 odd:bg-white even:bg-[var(--theme-wash,#F8FAFC)]"
									>
										{table.getVisibleLeafColumns().map((column, index) => (
											<td key={column.id} className="px-3 py-2">
												<span className="sr-only">&nbsp;</span>
												{row === 0 && index === 0 && (
													<span className="sr-only" role="status">
														Loading records
													</span>
												)}
												<span
													className="loading-block block h-3 w-full min-w-12 rounded bg-slate-200 animate-pulse"
													aria-hidden="true"
												/>
											</td>
										))}
									</tr>
								))
							) : table.getRowModel().rows?.length ? (
								displayedRows.map(
									(row) =>
										row && (
											<tr
												key={row.id}
												data-state={row.getIsSelected?.() && "selected"}
												className={cn(
													"h-11 odd:bg-white even:bg-[var(--theme-wash,#F8FAFC)] hover:bg-blue-50 data-[state=selected]:bg-blue-100 transition-colors",
													compact && "!h-9",
												)}
											>
												{row.getVisibleCells?.().map(
													(cell) =>
														cell && (
															<td
																key={cell.id}
																data-column-id={cell.column.id}
																className={cn(
																	"px-3 py-2 align-middle border-b border-slate-100",
																	compact && "!px-2 !py-1",
																)}
															>
																{flexRender(
																	cell.column.columnDef.cell,
																	cell.getContext(),
																)}
															</td>
														),
												)}
											</tr>
										),
								)
							) : (
								<tr className="rs-empty-row hover:bg-transparent">
									<td
										colSpan={table.getVisibleLeafColumns().length}
										className={cn(
											"text-center text-sm",
											compact ? "h-24" : "h-36",
										)}
									>
										<div className="rs-empty-content flex flex-col justify-center items-center w-full gap-1">
											<Package className="text-gray-400" size={32} />
											<p className="text-muted-foreground font-semibold">
												No records available.
											</p>
										</div>
									</td>
								</tr>
							)}
						</tbody>
					</table>
				</div>
			</div>
			{paginationSize ? (
				<div
					className="flex items-center justify-between gap-2 text-xs text-slate-500"
					style={{ minHeight: 34 }}
				>
					<span aria-live="polite">
						{dataLoading
							? "Loading records…"
							: `Showing ${rows.length ? currentPage * pageSize + 1 : 0}–${Math.min((currentPage + 1) * pageSize, rows.length)} of ${rows.length} records`}
					</span>
					<div className="flex items-center gap-1">
						{[
							{ label: "First", target: 0, disabled: currentPage === 0 },
							{
								label: "Previous",
								target: currentPage - 1,
								disabled: currentPage === 0,
							},
						].map((b) => (
							<Button
								key={b.label}
								type="button"
								variant="outline"
								size="sm"
								className="!h-8 !min-h-8 !bg-[var(--theme-surface)] !text-[var(--theme-text)] hover:!bg-[var(--theme-surface)] hover:!text-[var(--theme-text)] active:!bg-[var(--theme-surface)] active:!text-[var(--theme-text)] focus:!bg-[var(--theme-surface)] focus:!text-[var(--theme-text)] disabled:!text-[var(--theme-muted)]"
								style={{
									color: "var(--theme-text)",
									WebkitTextFillColor: "currentColor",
									backgroundColor: "var(--theme-surface)",
								}}
								disabled={dataLoading || b.disabled}
								onClick={() => setPage(b.target)}
							>
								{b.label}
							</Button>
						))}
						<span className="px-2 whitespace-nowrap tabular-nums">
							Page {currentPage + 1} of {pageCount}
						</span>
						{[
							{
								label: "Next",
								target: currentPage + 1,
								disabled: currentPage >= pageCount - 1,
							},
							{
								label: "Last",
								target: pageCount - 1,
								disabled: currentPage >= pageCount - 1,
							},
						].map((b) => (
							<Button
								key={b.label}
								type="button"
								variant="outline"
								size="sm"
								className="!h-8 !min-h-8 !bg-[var(--theme-surface)] !text-[var(--theme-text)] hover:!bg-[var(--theme-surface)] hover:!text-[var(--theme-text)] active:!bg-[var(--theme-surface)] active:!text-[var(--theme-text)] focus:!bg-[var(--theme-surface)] focus:!text-[var(--theme-text)] disabled:!text-[var(--theme-muted)]"
								style={{
									color: "var(--theme-text)",
									WebkitTextFillColor: "currentColor",
									backgroundColor: "var(--theme-surface)",
								}}
								disabled={dataLoading || b.disabled}
								onClick={() => setPage(b.target)}
							>
								{b.label}
							</Button>
						))}
					</div>
				</div>
			) : (
				<p className="text-xs text-slate-500" aria-live="polite">
					{dataLoading
						? "Loading records…"
						: `${rows.length} out of ${totalRecords ?? data.length} records`}
				</p>
			)}
		</div>
	);
}
