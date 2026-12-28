import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useFieldArray } from 'react-hook-form';
import { toast } from 'sonner';
import { Form, FormField, FormItem, FormLabel, FormControl, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
    Select,
    SelectTrigger,
    SelectValue,
    SelectContent,
    SelectItem,
} from '@/components/ui/select';
import { ClipLoader as Loader } from 'react-spinners';
import { ClipboardList, Search, Package, Warehouse, CheckCircle2, AlertCircle } from 'lucide-react';
import { uploadFile } from '@/lib/fetchers';
import type { IndentSheet } from '@/types';

import type { IssueSheet } from '@/types';
import { useEffect, useState } from 'react';

import { fetchIssueRecords, createIssueRecords, type IssueRecord } from '@/services/issueService';
import { issuedStockByProduct, stockProductKey } from '@/lib/issueStock';
import { afterCutoff, fetchOpeningStock } from '@/lib/openingStock';
import { captureReadScope } from '@/lib/readScope';
import { fetchInventoryRecords, type InventoryRecord } from '@/services/inventoryService';
import { fetchMasterOptions, type MasterData } from '@/services/masterService';
import { fetchStoreInRecords } from '@/services/storeInService';
import { useAuth } from '@/context/AuthContext';

export default () => {
    const { user } = useAuth();
    const [issueData, setIssueData] = useState<IssueRecord[]>([]);
    const [inventoryData, setInventoryData] = useState<InventoryRecord[]>([]);
    const [options, setOptions] = useState<MasterData | null>(null);
    const [dataLoading, setDataLoading] = useState(true);
    const [availableQtyByProduct, setAvailableQtyByProduct] = useState<Map<string, number>>(new Map());

    const fetchData = async () => {
        const ensureCurrentPage = captureReadScope();
        try {
            setDataLoading(true);
            const [issues, inventory, masterOptions, storeInRecords] = await Promise.all([
                fetchIssueRecords(),
                fetchInventoryRecords(),
                fetchMasterOptions(),
                fetchStoreInRecords(),
            ]);
            setIssueData(issues);
            setInventoryData(inventory);
            setOptions(masterOptions);

            // Available Qty per product: HOD Check history qty (Received only, same
            // logic as the Inventory page's Avil Qty) minus Issue Data history's Given Qty.
            const latestRecords: typeof storeInRecords = [];
            const seen = new Set<string>();
            for (const item of storeInRecords) {
                const key = `${item.indentNo}-${item.productName}`;
                if (!seen.has(key)) {
                    seen.add(key);
                    latestRecords.push(item);
                }
            }
            ensureCurrentPage();
            const opening = await fetchOpeningStock();
            const historyRecords = latestRecords.filter(
                r => r.actual6 !== '' && r.receivingStatus !== 'Not Received' && afterCutoff(r.actual6, opening.cutoff)
            );

            const qtyByProduct = new Map<string, number>();
            for (const [key, o] of opening.items) qtyByProduct.set(key, o.qty);
            for (const r of historyRecords) {
                const key = stockProductKey(r.productName || '');
                qtyByProduct.set(key, (qtyByProduct.get(key) || 0) + (Number(r.qty) || 0));
            }

            for (const [key, quantity] of issuedStockByProduct(issues, opening.cutoff)) {
                qtyByProduct.set(key, (qtyByProduct.get(key) || 0) - quantity);
            }

            setAvailableQtyByProduct(qtyByProduct);
        } catch (error) {
            console.error('Error fetching data for StoreIssue:', error);
        } finally {
            setDataLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    const [searchTerm, setSearchTerm] = useState('');
    const [searchTermGroupMaster, setSearchTermGroupMaster] = useState('');
    const [searchTermGroupHead, setSearchTermGroupHead] = useState('');
    const [searchTermProductName, setSearchTermProductName] = useState('');
    const [searchTermUOM, setSearchTermUOM] = useState('');
    const [searchTermDepartment, setSearchTermDepartment] = useState('');

    const schema = z.object({
        products: z
            .array(
                z.object({
                    department: z.string().nonempty(),
                    groupMaster: z.string().nonempty(),
                    groupHead: z.string().nonempty(),
                    productName: z.string().nonempty(),
                    quantity: z.coerce.number().gt(0, 'Must be greater than 0'),
                    uom: z.string().nonempty(),
                    specifications: z.string().optional(),
                    givenQuantity: z.coerce.number().gt(0, 'Must be greater than 0').optional(),
                })
            )
            .min(1, 'At least one product is required'),
    });

    const form = useForm({
        resolver: zodResolver(schema),
        defaultValues: {
            products: [
                {
                    uom: '',
                    productName: '',
                    specifications: '',
                    quantity: 1,
                    groupMaster: '',
                    groupHead: '',
                    department: '',
                },
            ],
        },
    });

    const products = form.watch('products');
    const { fields, append, remove } = useFieldArray({
        control: form.control,
        name: 'products',
    });

    async function onSubmit(data: z.infer<typeof schema>) {
        try {
            for (const product of data.products) {
                const key = stockProductKey(product.productName);
                const availableQty = availableQtyByProduct.get(key) ?? 0;
                if (availableQty <= 0) {
                    toast.error(`No stock available for ${product.productName}`);
                    return;
                }
                if (product.quantity > availableQty) {
                    toast.error(`Only ${availableQty} in stock for ${product.productName}`);
                    return;
                }
            }

            const getNextIssueNumber = (existingIssues: IssueRecord[]) => {
                if (!Array.isArray(existingIssues) || existingIssues.length === 0) return 'IS-0001';

                const availableNumbers = existingIssues
                    .filter((issue) => issue.issue_no && typeof issue.issue_no === 'string')
                    .map((issue) => issue.issue_no!)
                    .filter((num) => /^IS-\d+$/.test(num))
                    .map((num) => parseInt(num.split('-')[1], 10));

                if (availableNumbers.length === 0) return 'IS-0001';

                const lastIssueNumber = Math.max(...availableNumbers);
                return `IS-${String(lastIssueNumber + 1).padStart(4, '0')}`;
            };

            const nextIssueNumber = getNextIssueNumber(issueData);

            const rows: Partial<IssueRecord>[] = [];
            for (const product of data.products) {
                const row: Partial<IssueRecord> = {
                    timestamp: new Date().toISOString(),
                    planned1: new Date().toISOString(),
                    issue_no: nextIssueNumber,
                    issue_to: product.specifications || '',
                    uom: product.uom,
                    group_head: product.groupHead,
                    product_name: product.productName,
                    quantity: product.quantity,
                    department: product.department,
                    status: 'Pending'
                };

                rows.push(row);
            }

            await createIssueRecords(rows);
            toast.success('Issue created successfully');
            fetchData(); // Refresh data

            form.reset({
                products: [
                    {
                        uom: '',
                        productName: '',
                        specifications: '',
                        quantity: 1,
                        groupMaster: '',
                        groupHead: '',
                        department: '',
                    },
                ],
            });
        } catch (error) {
            console.error('Error in onSubmit:', error);
            toast.error('Error while creating issue! Please try again');
        }
    }

    function onError(e: any) {
        console.log(e);
        toast.error('Please fill all required fields');
    }


    return (
        <div className="min-h-full min-w-0 bg-[var(--theme-wash,#F1F7FD)] p-3 sm:p-5 space-y-4 text-slate-900">
            <header className="flex items-center gap-3 rounded-xl border border-[var(--theme-border,#DCE6F1)] bg-white px-4 py-3 shadow-sm">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-[var(--theme-link,#2563EB)]"><ClipboardList size={24} /></div>
                <div className="min-w-0">
                    <h1 className="text-xl font-semibold tracking-tight text-[var(--theme-text,#10243E)]">Store Issue</h1>
                    <p className="text-sm text-slate-500">Create and manage material issue requests</p>
                </div>
            </header>
            {dataLoading ? (
                <div role="status" aria-label="Loading material information" className="rounded-xl border border-[var(--theme-border,#DCE6F1)] bg-white p-5 space-y-5 animate-pulse">
                    <div className="h-5 w-36 rounded bg-slate-200" />
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
                        {Array.from({ length: 6 }, (_, i) => <div key={i} className="space-y-2"><div className="h-3 w-20 rounded bg-slate-200" /><div className="h-10 rounded-lg bg-slate-100" /></div>)}
                    </div>
                    <div className="h-24 rounded-lg bg-slate-100" />
                    <div className="h-16 rounded-lg bg-slate-100" />
                </div>
            ) : (
            <Form {...form}>
                <form onSubmit={form.handleSubmit(onSubmit, onError)} className="space-y-4">
                    <div className="space-y-4">
                        {fields.map((field, index) => {
                            const department = products[index]?.department;
                            const groupHead = products[index]?.groupHead;
                            const groupHeadOptions = options?.allGroupHeads || [];
                            const productOptions = options?.products[groupHead] || [];
                            const selectedProductName = products[index]?.productName;
                            const availableQty = selectedProductName
                                ? availableQtyByProduct.get(stockProductKey(selectedProductName)) ?? 0
                                : null;

                            const issueQty = Number(products[index]?.quantity) || 0;
                            const remainingQty = availableQty === null ? null : availableQty - issueQty;
                            const insufficient = availableQty !== null && (availableQty <= 0 || issueQty > availableQty);

                            return (
                                <div
                                    key={field.id}
                                    className="flex flex-col rounded-xl border border-[var(--theme-border,#DCE6F1)] bg-white shadow-sm"
                                >
                                    <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
                                        <div className="flex items-center gap-3"><div className="rounded-lg bg-blue-50 p-2 text-[var(--theme-link,#2563EB)]"><Package size={19} /></div><div><h2 className="text-sm font-semibold text-[var(--theme-text,#10243E)]">Product Details</h2><p className="text-xs text-slate-500">Enter material and issue information</p></div></div>
                                        <span className="text-xs font-medium text-slate-500">Item {String(index + 1).padStart(2, '0')}</span>
                                    </div>
                                    <div className="grid gap-4 p-4 sm:p-5">
                                        {/* Increased grid columns to accommodate location */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-4">
                                            {/* Department Field */}
                                            <FormField
                                                control={form.control}
                                                name={`products.${index}.department`}
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel className="text-sm font-medium text-slate-700">
                                                            Category
                                                            <span className="text-destructive">*</span>
                                                        </FormLabel>
                                                        <Select
                                                            onValueChange={field.onChange}
                                                            value={field.value}
                                                        >
                                                            <FormControl>
                                                                <SelectTrigger className="w-full h-10 rounded-lg border-[var(--theme-border,#DCE6F1)] bg-white text-slate-800 shadow-none focus:ring-blue-200">
                                                                    <SelectValue placeholder="Select Category" />
                                                                </SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                <div className="flex items-center border-b px-3 pb-3">
                                                                    <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                                                                    <input
                                                                        placeholder="Search departments..."
                                                                        value={searchTerm}
                                                                        onChange={(e) => setSearchTerm(e.target.value)}
                                                                        onKeyDown={(e) => e.stopPropagation()}
                                                                        className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                                                                    />
                                                                </div>
                                                                {(options?.departments || [])
                                                                    .filter((dep) =>
                                                                        dep.toLowerCase().includes(searchTerm.toLowerCase())
                                                                    )
                                                                    .map((dep, i) => (
                                                                        <SelectItem key={i} value={dep}>
                                                                            {dep}
                                                                        </SelectItem>
                                                                    ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage className="text-xs text-red-600" />
                                                    </FormItem>
                                                )}
                                            />

                                            {/* Group Master Field */}
                                            <FormField
                                                control={form.control}
                                                name={`products.${index}.groupMaster`}
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel className="text-sm font-medium text-slate-700">
                                                            Department
                                                            <span className="text-destructive">*</span>
                                                        </FormLabel>
                                                        <Select
                                                            onValueChange={field.onChange}
                                                            value={field.value}
                                                        >
                                                            <FormControl>
                                                                <SelectTrigger className="w-full h-10 rounded-lg border-[var(--theme-border,#DCE6F1)] bg-white text-slate-800 shadow-none focus:ring-blue-200">
                                                                    <SelectValue placeholder="Select Department" />
                                                                </SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                <div className="flex items-center border-b px-3 pb-3">
                                                                    <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                                                                    <input
                                                                        placeholder="Search department..."
                                                                        value={searchTermGroupMaster}
                                                                        onChange={(e) => setSearchTermGroupMaster(e.target.value)}
                                                                        onKeyDown={(e) => e.stopPropagation()}
                                                                        className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                                                                    />
                                                                </div>
                                                                {(options?.groupMasters || [])
                                                                    .filter((gm) =>
                                                                        gm.toLowerCase().includes(searchTermGroupMaster.toLowerCase())
                                                                    )
                                                                    .map((gm, i) => (
                                                                        <SelectItem key={i} value={gm}>
                                                                            {gm}
                                                                        </SelectItem>
                                                                    ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage className="text-xs text-red-600" />
                                                    </FormItem>
                                                )}
                                            />

                                            {/* Group Head Field */}
                                            <FormField
                                                control={form.control}
                                                name={`products.${index}.groupHead`}
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel className="text-sm font-medium text-slate-700">
                                                            Group
                                                            <span className="text-destructive">*</span>
                                                        </FormLabel>
                                                        <Select
                                                            onValueChange={field.onChange}
                                                            value={field.value}
                                                        >
                                                            <FormControl>
                                                                <SelectTrigger className="w-full h-10 rounded-lg border-[var(--theme-border,#DCE6F1)] bg-white text-slate-800 shadow-none focus:ring-blue-200">
                                                                    <SelectValue placeholder="Select Group" />
                                                                </SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                <div className="flex items-center border-b px-3 pb-3">
                                                                    <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                                                                    <input
                                                                        placeholder="Search groups..."
                                                                        value={searchTermGroupHead}
                                                                        onChange={(e) => setSearchTermGroupHead(e.target.value)}
                                                                        onKeyDown={(e) => e.stopPropagation()}
                                                                        className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                                                                    />
                                                                </div>
                                                                {groupHeadOptions
                                                                    .filter((gh) =>
                                                                        gh.toLowerCase().includes(searchTermGroupHead.toLowerCase())
                                                                    )
                                                                    .map((gh, i) => (
                                                                        <SelectItem key={i} value={gh}>
                                                                            {gh}
                                                                        </SelectItem>
                                                                    ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage className="text-xs text-red-600" />
                                                    </FormItem>
                                                )}
                                            />

                                            {/* Product Name Field */}
                                            <FormField
                                                control={form.control}
                                                name={`products.${index}.productName`}
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel className="text-sm font-medium text-slate-700">
                                                            Product Name
                                                            <span className="text-destructive">*</span>
                                                        </FormLabel>
                                                        <Select
                                                            onValueChange={field.onChange}
                                                            value={field.value}
                                                            disabled={!groupHead}
                                                        >
                                                            <FormControl>
                                                                <SelectTrigger className="w-full h-10 rounded-lg border-[var(--theme-border,#DCE6F1)] bg-white text-slate-800 shadow-none focus:ring-blue-200">
                                                                    <SelectValue placeholder="Select product" />
                                                                </SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                <div className="flex items-center border-b px-3 pb-3">
                                                                    <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                                                                    <input
                                                                        placeholder="Search products..."
                                                                        value={searchTermProductName}
                                                                        onChange={(e) => setSearchTermProductName(e.target.value)}
                                                                        onKeyDown={(e) => e.stopPropagation()}
                                                                        className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                                                                    />
                                                                </div>
                                                                {productOptions
                                                                    .filter((dep) =>
                                                                        dep.toLowerCase().includes(searchTermProductName.toLowerCase())
                                                                    )
                                                                    .map((dep, i) => (
                                                                        <SelectItem key={i} value={dep}>
                                                                            {dep}
                                                                        </SelectItem>
                                                                    ))}
                                                            </SelectContent>
                                                        </Select>
                                                        <FormMessage className="text-xs text-red-600" />
                                                    </FormItem>
                                                )}
                                            />

                                            {/* Quantity Field */}
                                            <FormField
                                                control={form.control}
                                                name={`products.${index}.quantity`}
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel className="text-sm font-medium text-slate-700">
                                                            Quantity
                                                            <span className="text-destructive">*</span>
                                                        </FormLabel>
                                                        <FormControl>
                                                            <Input
                                                                type="number"
                                                                className="h-10 rounded-lg border-[var(--theme-border,#DCE6F1)] bg-white shadow-none focus-visible:ring-blue-200"
                                                                {...field}
                                                                disabled={!groupHead}
                                                            />
                                                        </FormControl>
                                                        <FormMessage className="text-xs text-red-600" />
                                                    </FormItem>
                                                )}
                                            />

                                            {/* UOM Field */}
                                            <FormField
                                                control={form.control}
                                                name={`products.${index}.uom`}
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel className="text-sm font-medium text-slate-700">
                                                            UOM
                                                            <span className="text-destructive">*</span>
                                                        </FormLabel>
                                                        <Select
                                                            onValueChange={field.onChange}
                                                            value={field.value}
                                                            disabled={!groupHead}
                                                        >
                                                            <FormControl>
                                                                <SelectTrigger className="w-full h-10 rounded-lg border-[var(--theme-border,#DCE6F1)] bg-white text-slate-800 shadow-none focus:ring-blue-200">
                                                                    <SelectValue placeholder="Select UOM" />
                                                                </SelectTrigger>
                                                            </FormControl>
                                                            <SelectContent>
                                                                <div className="flex items-center border-b px-3 pb-3">
                                                                    <Search className="mr-2 h-4 w-4 shrink-0 opacity-50" />
                                                                    <input
                                                                        placeholder="Search UOM..."
                                                                        value={searchTermUOM}
                                                                        onChange={(e) => setSearchTermUOM(e.target.value)}
                                                                        onKeyDown={(e) => e.stopPropagation()}
                                                                        className="flex h-10 w-full rounded-md border-0 bg-transparent py-3 text-sm outline-none placeholder:text-muted-foreground"
                                                                    />
                                                                </div>
                                                                {(options?.uoms || [])
                                                                    .filter((uom) =>
                                                                        uom.toLowerCase().includes(searchTermUOM.toLowerCase())
                                                                    )
                                                                    .map((uom, i) => (
                                                                        <SelectItem key={i} value={uom}>
                                                                            {uom}
                                                                        </SelectItem>
                                                                    ))}
                                                            </SelectContent>
                                                        </Select>

                                                        <FormMessage className="text-xs text-red-600" />
                                                    </FormItem>
                                                )}
                                            />
                                        </div>

                                        <div className="rounded-lg border border-[var(--theme-border,#DFEAF6)] bg-[var(--theme-surface,#F8FBFF)] p-4 space-y-3">
                                            <div className="flex items-center gap-2 text-sm font-semibold text-[var(--theme-text,#10243E)]"><Warehouse size={16} className="text-[var(--theme-link,#2563EB)]" /> Stock Information</div>
                                            <div className="grid grid-cols-3 gap-3 divide-x divide-slate-200">
                                                <div><p className="text-xs text-slate-500">Available stock</p><p className={`mt-1 text-xl font-semibold tabular-nums ${availableQty !== null && availableQty <= 0 ? 'text-red-600' : 'text-emerald-600'}`}>{availableQty ?? '—'}</p></div>
                                                <div className="pl-3"><p className="text-xs text-slate-500">Issue quantity</p><p className="mt-1 text-xl font-semibold tabular-nums text-[var(--theme-link,#2563EB)]">{issueQty}</p></div>
                                                <div className="pl-3"><p className="text-xs text-slate-500">Remaining stock</p><p className={`mt-1 text-xl font-semibold tabular-nums ${remainingQty !== null && remainingQty < 0 ? 'text-red-600' : 'text-slate-900'}`}>{remainingQty ?? '—'}</p></div>
                                            </div>
                                            {availableQty !== null && <>
                                                <div className="h-1.5 overflow-hidden rounded-full bg-slate-200"><div className={`h-full rounded-full transition-all ${insufficient ? 'bg-red-500' : 'bg-blue-500'}`} style={{ width: `${availableQty > 0 ? Math.min(100, Math.max(0, issueQty / availableQty * 100)) : 0}%` }} /></div>
                                                {insufficient ? <p className="flex items-center gap-1.5 text-xs text-red-600"><AlertCircle size={14} /> Insufficient stock available</p> : issueQty > 0 ? <p className="flex items-center gap-1.5 text-xs text-emerald-700"><CheckCircle2 size={14} /> Sufficient stock available</p> : null}
                                            </>}
                                            {availableQty === null && <p className="text-xs text-slate-500">Select a product to view stock availability.</p>}
                                        </div>

                                        {/* Second row for Location and other fields if needed */}
                                        <div className="grid grid-cols-1 gap-4">
                                            {/* Specifications Field */}
                                            <FormField
                                                control={form.control}
                                                name={`products.${index}.specifications`}
                                                render={({ field }) => (
                                                    <FormItem className="w-full">
                                                        <FormLabel className="text-sm font-medium text-slate-700">Remarks <span className="text-xs font-normal text-slate-400">(Optional)</span></FormLabel>
                                                        <FormControl>
                                                            <Textarea
                                                                placeholder="Enter remarks or additional information..."
                                                                className="min-h-[64px] resize-y rounded-lg border-[var(--theme-border,#DCE6F1)] bg-white shadow-none focus-visible:ring-blue-200"
                                                                {...field}
                                                            />
                                                        </FormControl>
                                                        <FormMessage className="text-xs text-red-600" />
                                                    </FormItem>
                                                )}
                                            />
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--theme-border,#DCE6F1)] bg-white px-4 py-3">
                        <p className="text-xs text-slate-500">Fields marked with * are required.</p>
                        <Button
                            className="ml-auto h-10 gap-2 rounded-lg bg-[#2563EB] px-5 font-medium text-white shadow-none hover:bg-[#1D4ED8]"
                            type="submit"
                            disabled={form.formState.isSubmitting}
                        >
                            {form.formState.isSubmitting && (
                                <Loader size={20} color="white" aria-label="Loading Spinner" />
                            )}
                            {!form.formState.isSubmitting && <CheckCircle2 size={16} />}
                            Store Issue
                        </Button>
                    </div>
                </form>
            </Form>
            )}
        </div>
    );
};
