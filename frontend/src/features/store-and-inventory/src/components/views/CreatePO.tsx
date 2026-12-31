import {
	ChevronsRightLeft,
	FilePlus2,
	Pencil,
	Save,
	Trash,
	Eye,
	X,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "../ui/card";
import { Input } from "../ui/input";
import { z } from "zod";
import { Button } from "../ui/button";
import { SidebarTrigger } from "../ui/sidebar";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Form, FormControl, FormField, FormItem, FormLabel } from "../ui/form";
import type { PoMasterSheet } from "@/types";
import { uploadFile } from "@/lib/fetchers";
import { useEffect, useState, useCallback } from "react";
import { useAuth } from "@/context/AuthContext";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "../ui/select";
import {
	calculateGrandTotal,
	calculateSubtotal,
	calculateTotal,
	calculateTotalGst,
	cn,
	formatDate,
	formatDateTime,
	parseCustomDate,
} from "@/lib/utils";
// import { toast } from "sonner";
import { toast } from "react-toastify";
import { ClipLoader as Loader } from "react-spinners";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "../ui/textarea";
import type { POPdfProps } from "../element/POPdf";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";
import { supabase, supabaseEnabled } from "@/lib/supabase";
import {
	fetchIndents,
	fetchPoMaster,
	fetchMasterData,
	insertPoRecords,
	updateIndentsAfterPoCreation,
} from "@/services/poService";
import Heading from "../element/Heading";

function generatePoNumber(poNumbers: string[]): string {
	const prefix = "STORE-PO-25-26-";
	if (!poNumbers || poNumbers.length === 0) {
		return `${prefix}1`;
	}

	// Extract all numbers for this prefix
	const existingNumbers = poNumbers
		.filter((po) => po && typeof po === "string" && po.trim() !== "")
		.map((po) => {
			const poStr = po.trim();

			// Check if it matches our prefix pattern exactly
			if (poStr.startsWith(prefix)) {
				const numberStr = poStr.replace(prefix, "").trim();
				const num = parseInt(numberStr, 10);
				return isNaN(num) ? 0 : num;
			}

			return 0;
		})
		.filter((n) => n > 0);

	// Find highest number and add 1
	const maxNumber =
		existingNumbers.length > 0 ? Math.max(...existingNumbers) : 0;
	const nextNumber = maxNumber + 1;

	return `${prefix}${nextNumber}`;
}

function incrementPoRevision(poNumber: string, allPOs: any[]): string {
	// Extract the base prefix and find the highest number
	const prefix = "STORE-PO-25-26-";

	// For existing PO numbers, we need to find the highest number in the entire system
	const allPoNumbers = allPOs
		.filter(
			(po: any) =>
				po.poNumber &&
				typeof po.poNumber === "string" &&
				po.poNumber.trim() !== "",
		)
		.map((po: any) => po.poNumber.trim());

	// Also include the current PO number we're revising
	allPoNumbers.push(poNumber);

	// Extract numbers from all PO numbers with the same prefix
	const existingNumbers = allPoNumbers
		.filter((po) => po.startsWith(prefix))
		.map((po) => {
			const numberStr = po.replace(prefix, "").trim();
			const num = parseInt(numberStr, 10);
			return isNaN(num) ? 0 : num;
		})
		.filter((n) => n > 0);

	// Find highest number and add 1
	const maxNumber =
		existingNumbers.length > 0 ? Math.max(...existingNumbers) : 0;
	const nextNumber = maxNumber + 1;

	const newPoNumber = `${prefix}${nextNumber}`;

	return newPoNumber;
}

function filterUniquePoNumbers(data: any[]): any[] {
	const seen = new Set<string>();
	const result: any[] = [];

	for (const po of data) {
		if (!seen.has(po.poNumber)) {
			seen.add(po.poNumber);
			result.push(po);
		}
	}

	return result;
}

interface IndentSheetItem {
	planned4?: string;
	actual4?: string;
	id?: number;
	approvedVendorName?: string | number; // ✅ Allow both string and number
	firmName?: string;
	firmNameMatch?: string;
	indentNumber?: string;
	productName?: string;
	specifications?: string;
	taxValue1?: string | number;
	taxValue4?: string | number;
	approvedQuantity?: number;
	uom?: string;
	approvedRate?: number;
	quotationNumber?: string;
	quotationDate?: string;
	approvedPaymentTerm?: string;
	approvedAdvancePercent?: string;
}

interface MasterDetails {
	destinationAddress?: string;
	defaultTerms?: string[];
	vendors?: Array<{
		vendorName?: string;
		address?: string;
		gstin?: string;
		vendorEmail?: string;
		email?: string;
	}>;
	firmCompanyMap?: Record<
		string,
		{
			companyName?: string;
			companyAddress?: string;
			destinationAddress?: string;
			companyEmail?: string;
			companyPhone?: string;
			companyGstin?: string;
			companyPan?: string;
		}
	>;
	companyName?: string;
	paymentTerms?: string[];
	companyPhone?: string;
	companyGstin?: string;
	companyPan?: string;
	companyAddress?: string;
	billingAddress?: string;
}

const schema = z.object({
	poNumber: z.string().nonempty(),
	poDate: z.coerce.date(),
	supplierName: z.string().nonempty(),
	supplierAddress: z.string().nonempty(),
	gstin: z.string().optional(),
	companyEmail: z.union([z.string().email(), z.literal("")]).optional(),

	ourEnqNo: z.string().optional(),
	enquiryDate: z.coerce.date().optional(),
	description: z.string(),
	indents: z
		.array(
			z.object({
				id: z.number(),
				indentNumber: z.string().nonempty(),
				quotationNumber: z.string().optional(),
				productName: z.string().optional(),
				specifications: z.string().optional(),
				gst: z.coerce.number(),
				discount: z.coerce.number().default(0).optional(),
				quantity: z.coerce.number().optional(),
				unit: z.string().optional(),
				rate: z.coerce.number().optional(),
				packaging: z.coerce.number().default(0).optional(),
				forwarding: z.coerce.number().default(0).optional(),
				packagingAndForwarding: z.coerce.number().default(0).optional(),
			}),
		)
		.min(1, "At least one item is required"),
	terms: z.array(z.string().nonempty()).max(10),
	deliveryDate: z.coerce.date(),
	deliveryDays: z.coerce.number().optional(),
	deliveryType: z.enum(["for", "exfactory"]).optional(),
	paymentTerms: z.string().nonempty(),
	numberOfDays: z.coerce.number().optional(),
});

type FormData = z.infer<typeof schema>;

function poTotals(items: FormData["indents"]) {
	return items.reduce(
		(sum, item) => {
			const base = (Number(item.rate) || 0) * (Number(item.quantity) || 0);
			const discount = (base * (Number(item.discount) || 0)) / 100;
			const packaging = Number(item.packaging) || 0;
			const forwarding = Number(item.forwarding) || 0;
			const subtotal = base - discount + packaging + forwarding;
			const gst = (subtotal * (Number(item.gst) || 0)) / 100;
			return {
				base: sum.base + base,
				discount: sum.discount + discount,
				packaging: sum.packaging + packaging,
				forwarding: sum.forwarding + forwarding,
				subtotal: sum.subtotal + subtotal,
				gst: sum.gst + gst,
				grand: sum.grand + subtotal + gst,
			};
		},
		{
			base: 0,
			discount: 0,
			packaging: 0,
			forwarding: 0,
			subtotal: 0,
			gst: 0,
			grand: 0,
		},
	);
}
const money = (n: number) =>
	n.toLocaleString("en-IN", {
		style: "currency",
		currency: "INR",
		minimumFractionDigits: 2,
		maximumFractionDigits: 2,
	});

const CreatePO = () => {
	const { user } = useAuth();

	// Supabase state
	const [indentSheet, setIndentSheet] = useState<IndentSheetItem[]>([]);
	const [poMasterSheet, setPoMasterSheet] = useState<any[]>([]);
	const [details, setDetails] = useState<MasterDetails | null>(null);
	const [dataLoading, setDataLoading] = useState(false);

	const [readOnly, setReadOnly] = useState(-1);
	const [termsOpen, setTermsOpen] = useState(true);
	const [itemPage, setItemPage] = useState(0);
	const [previousDestination, setPreviousDestination] = useState("");
	const [mode, setMode] = useState<"create" | "revise">("create");
	const [isEditingDestination, setIsEditingDestination] = useState(false);
	const [destinationAddress, setDestinationAddress] = useState(
		`REFRASYNTH MINERALS INDIA PRIVATE LIMITED, Near Tarpongi TollPlaza, PO Devri, Akoli 1 Akoli, Raipur, Chhattisgarh, 493221`,
	);
	const [firmCompanyName, setFirmCompanyName] = useState(
		"REFRASYNTH MINERALS INDIA PRIVATE LIMITED",
	);
	const [firmCompanyAddress, setFirmCompanyAddress] = useState(
		"Near Tarpongi TollPlaza, PO Devri, Akoli 1 Akoli, Raipur, Chhattisgarh, 493221",
	);
	const [firmCompanyPhone, setFirmCompanyPhone] = useState("+91 7223844007");
	const [firmCompanyGstin, setFirmCompanyGstin] = useState("22AAHCP9274B1ZI");
	const [firmCompanyPan, setFirmCompanyPan] = useState("AACCJ1154B");
	const [showPreview, setShowPreview] = useState(false);
	const [previewUrl, setPreviewUrl] = useState("");
	const [previewBusy, setPreviewBusy] = useState(false);
	const [previewError, setPreviewError] = useState("");
	const [logoData, setLogoData] = useState("");
	const [logoFailed, setLogoFailed] = useState(false);
	const [logoIndex, setLogoIndex] = useState(0);
	const base = import.meta.env.BASE_URL || "/";
	// Unified shell publishes Logo/logo.png as /refrasynth-logo.png.
	const logoCandidates = [
		...new Set([
			`${base}Passary.jpeg`,
			"/Passary.jpeg",
			`${base}Passary.png`,
			`${base}Passary.jpg`,
			"/Passary.png",
			"/Passary.jpg",
		]),
	];
	const logoUrl = logoCandidates[logoIndex] || "";
	useEffect(
		() => () => {
			if (previewUrl) URL.revokeObjectURL(previewUrl);
		},
		[previewUrl],
	);

	function handleLogoLoad(image: HTMLImageElement) {
		try {
			const canvas = document.createElement("canvas");
			canvas.width = image.naturalWidth;
			canvas.height = image.naturalHeight;
			const context = canvas.getContext("2d");
			if (!context || !canvas.width || !canvas.height) return;
			context.drawImage(image, 0, 0);
			setLogoData(canvas.toDataURL("image/png"));
			setLogoFailed(false);
		} catch (error) {
			console.warn("Unable to embed company logo in PDF:", error);
		}
	}

	// Fetch all data from Supabase on mount
	useEffect(() => {
		async function loadData() {
			if (!supabaseEnabled) return;

			try {
				setDataLoading(true);
				const [indents, poMaster, masterData] = await Promise.all([
					fetchIndents(),
					fetchPoMaster(),
					fetchMasterData(),
				]);

				setIndentSheet(indents);
				setPoMasterSheet(poMaster);
				setDetails(masterData);
			} catch (error) {
				console.error("Error loading data:", error);
				toast.error("Failed to load data");
			} finally {
				setDataLoading(false);
			}
		}

		loadData();
	}, []);

	useEffect(() => {
		if (details?.destinationAddress) {
			setDestinationAddress(details.destinationAddress);
		}
	}, [details]);
	const form = useForm<FormData>({
		resolver: zodResolver(schema),
		defaultValues: {
			poNumber: "",
			poDate: new Date(),
			supplierName: "",
			supplierAddress: "",
			gstin: "",
			companyEmail: "",
			ourEnqNo: "",
			enquiryDate: undefined as any,
			description: "",
			indents: [],
			terms: (details as MasterDetails)?.defaultTerms || [],
			deliveryDate: new Date(),
			deliveryDays: undefined,
			deliveryType: undefined,
			paymentTerms: undefined as any,
			numberOfDays: undefined,
		},
	});

	useEffect(() => {
		if (details) {
			form.setValue("terms", (details as MasterDetails).defaultTerms || []);
		}
	}, [details, form]);

	const indents = form.watch("indents");
	const vendor = form.watch("supplierName");
	const poDate = form.watch("poDate");
	const poNumber = form.watch("poNumber");
	const totals = poTotals(indents || []);
	const resetPO = () => {
		form.reset({
			...form.formState.defaultValues,
			poNumber:
				mode === "create"
					? generatePoNumber(poMasterSheet.map((p) => p.poNumber))
					: "",
			poDate: new Date(),
			deliveryDate: new Date(),
			terms: details?.defaultTerms || [],
			indents: [],
		} as FormData);
		setReadOnly(-1);
		setIsEditingDestination(false);
	};

	const termsArray = useFieldArray({
		control: form.control,
		name: "terms" as any,
	});

	const itemsArray = useFieldArray({
		control: form.control,
		name: "indents" as any,
	});

	const itemPageCount = Math.max(1, Math.ceil(itemsArray.fields.length / 8));
	const currentItemPage = Math.min(itemPage, itemPageCount - 1);
	useEffect(() => {
		setItemPage(0);
	}, [mode, vendor, poNumber]);
	useEffect(() => {
		setItemPage((p) => Math.min(p, itemPageCount - 1));
	}, [itemPageCount]);
	// Vendor selection effect for CREATE mode
	useEffect(() => {
		if (
			!vendor ||
			!details ||
			!(details as MasterDetails).vendors ||
			mode !== "create"
		)
			return;

		const normalize = (str: any) => {
			// ✅ FIX: Handle cases where str might not be a string
			if (!str) return "";
			if (typeof str !== "string") return String(str).trim().toLowerCase();
			return str.trim().toLowerCase();
		};

		const selectedVendor = (details as MasterDetails).vendors?.find(
			(v) => normalize(v.vendorName) === normalize(vendor),
		);

		if (selectedVendor) {
			form.setValue("supplierAddress", selectedVendor.address || "", {
				shouldValidate: true,
			});
			form.setValue("gstin", selectedVendor.gstin || "", {
				shouldValidate: true,
			});
			form.setValue(
				"companyEmail",
				selectedVendor.email || selectedVendor.vendorEmail || "",
				{ shouldValidate: true },
			);
		} else {
			console.warn("⚠️ Vendor not found in master list:", vendor);
			form.setValue("supplierAddress", "", { shouldValidate: true });
			form.setValue("gstin", "", { shouldValidate: true });
			form.setValue("companyEmail", "", { shouldValidate: true });
		}

		// ✅ FIX: Update the matching indents filter to handle non-string vendor names
		const matchingIndents = indentSheet.filter((i: IndentSheetItem) => {
			const vendorName = i.approvedVendorName;
			const hasVendor =
				vendorName &&
				(typeof vendorName === "string" || typeof vendorName === "number");
			const normalizedVendorName = normalize(vendorName);
			const normalizedSelectedVendor = normalize(vendor);

			return (
				hasVendor &&
				i.approvedVendorName !== "" &&
				i.planned4 !== "" &&
				i.actual4 === "" &&
				normalizedVendorName === normalizedSelectedVendor
			);
		});
		const firmName = matchingIndents[0]?.firmName?.trim();
		if (firmName && (details as MasterDetails).firmCompanyMap) {
			const firmKey = Object.keys(
				(details as MasterDetails).firmCompanyMap!,
			).find((key) => normalize(key) === normalize(firmName));

			const companyDetails = firmKey
				? (details as MasterDetails).firmCompanyMap![firmKey]
				: null;

			if (companyDetails) {
				setFirmCompanyName(companyDetails.companyName || "");
				setFirmCompanyAddress(companyDetails.companyAddress || "");
				setFirmCompanyPhone(companyDetails.companyPhone || "");
				setFirmCompanyGstin(companyDetails.companyGstin || "");
				setFirmCompanyPan(companyDetails.companyPan || "");
				setDestinationAddress(
					companyDetails.destinationAddress ||
						(details as MasterDetails).destinationAddress ||
						"",
				);
			} else {
				setFirmCompanyName(
					(details as MasterDetails).companyName ||
						"REFRASYNTH MINERALS INDIA PRIVATE LIMITED",
				);
				setFirmCompanyAddress(
					(details as MasterDetails).companyAddress ||
						"Near Tarpongi TollPlaza, PO Devri, Akoli 1 Akoli, Raipur, Chhattisgarh, 493221",
				);
				setFirmCompanyPhone(
					(details as MasterDetails).companyPhone || "+91 7223844007",
				);
				setFirmCompanyGstin(
					(details as MasterDetails).companyGstin || "22AAHCP9274B1ZI",
				);
				setFirmCompanyPan(
					(details as MasterDetails).companyPan || "AACCJ1154B",
				);
				setDestinationAddress(
					(details as MasterDetails).destinationAddress || "",
				);
			}
		}

		if (matchingIndents.length > 0) {
			const first = matchingIndents[0];
			form.setValue("paymentTerms", first.approvedPaymentTerm || "");
			form.setValue("numberOfDays", Number(first.approvedAdvancePercent) || 0);
		}

		form.setValue(
			"indents",
			matchingIndents.map((i: IndentSheetItem) => {
				let gstValue = 0;

				if (
					i.taxValue1 &&
					!isNaN(Number(i.taxValue1)) &&
					Number(i.taxValue1) > 0
				) {
					gstValue = Number(i.taxValue1);
				} else if (
					i.taxValue4 &&
					!isNaN(Number(i.taxValue4)) &&
					Number(i.taxValue4) > 0
				) {
					gstValue = Number(i.taxValue4);
				}

				return {
					id: i.id as number,
					indentNumber: i.indentNumber || "",
					quotationNumber: i.quotationNumber || "",
					productName: i.productName || "",
					specifications: i.specifications || "",
					gst: gstValue,
					discount: 0,
					quantity: i.approvedQuantity || 0,
					unit: i.uom || "",
					rate: i.approvedRate || 0,
					packaging: 0,
					forwarding: 0,
					packagingAndForwarding: 0,
				};
			}),
		);

		setTimeout(() => form.trigger(["supplierAddress", "gstin"]), 100);
	}, [vendor, details, indentSheet, mode, form]);

	// Mode change effect
	useEffect(() => {
		if (mode === "revise") {
			form.reset({
				poNumber: "",
				poDate: new Date(),
				supplierName: "",
				supplierAddress: "",
				gstin: "",
				companyEmail: "",
				enquiryDate: undefined as any,
				indents: [],
				terms: (details as MasterDetails)?.defaultTerms || [],
				deliveryDate: new Date(),
				deliveryDays: undefined,
				deliveryType: undefined,
				paymentTerms: undefined as any,
				numberOfDays: undefined,
				description: "",
			});
		} else {
			if (poMasterSheet && poMasterSheet.length > 0) {
				const poNumbers = poMasterSheet
					.map((p) => p.poNumber)
					.filter((po) => po && po.trim() !== "");
				const newPoNumber = generatePoNumber(poNumbers);
				form.reset({
					poNumber: newPoNumber,
					poDate: new Date(),
					supplierName: "",
					supplierAddress: "",
					gstin: "",
					companyEmail: "",
					ourEnqNo: "",
					enquiryDate: undefined as any,
					indents: [],
					terms: (details as MasterDetails)?.defaultTerms || [],
					deliveryDate: new Date(),
					deliveryDays: undefined,
					deliveryType: undefined,
					paymentTerms: undefined as any,
					numberOfDays: undefined,
					description: "",
				});
			} else {
				form.reset({
					poNumber: "STORE-PO-25-26-1",
					poDate: new Date(),
					supplierName: "",
					supplierAddress: "",
					gstin: "",
					companyEmail: "",
					ourEnqNo: "",
					enquiryDate: undefined as any,
					indents: [],
					terms: (details as MasterDetails)?.defaultTerms || [],
					deliveryDate: new Date(),
					deliveryDays: undefined,
					deliveryType: undefined,
					paymentTerms: undefined as any,
					numberOfDays: undefined,
					description: "",
				});
			}
		}
	}, [mode, poMasterSheet, details, form]);

	// REVISE MODE - Load PO data when PO number is selected
	useEffect(() => {
		if (mode === "revise" && poNumber && poNumber.trim() !== "") {
			const poItems = poMasterSheet.filter((p) => p.poNumber === poNumber);
			if (poItems.length > 0) {
				const firstPoItem = poItems[0];
				const vendor = (details as MasterDetails)?.vendors?.find((v) => {
					const vendorName = v.vendorName?.toLowerCase()?.trim();
					const partyName = firstPoItem.partyName?.toLowerCase()?.trim();
					return vendorName === partyName;
				});
				form.setValue("poDate", parseCustomDate(firstPoItem.timestamp));
				form.setValue("supplierName", firstPoItem.partyName || "");

				if (vendor) {
					form.setValue("supplierAddress", vendor.address || "");
					form.setValue("gstin", vendor.gstin || "");
					form.setValue("companyEmail", vendor.vendorEmail || "");
				} else {
					const storedAddress = (firstPoItem as any)?.supplierAddress || "";
					const storedGstin = (firstPoItem as any)?.supplierGstin || "";
					const storedEmail = (firstPoItem as any)?.companyEmail || "";

					form.setValue("supplierAddress", storedAddress);
					form.setValue("gstin", storedGstin);
					form.setValue("companyEmail", storedEmail);
				}

				form.setValue("ourEnqNo", firstPoItem.enquiryNumber || "");
				form.setValue("enquiryDate", parseCustomDate(firstPoItem.enquiryDate));
				form.setValue(
					"deliveryDate",
					parseCustomDate(firstPoItem.deliveryDate),
				);
				form.setValue("deliveryDays", firstPoItem.deliveryDays || 0);
				form.setValue(
					"deliveryType",
					firstPoItem.deliveryType === "for" ||
						firstPoItem.deliveryType === "exfactory"
						? firstPoItem.deliveryType
						: undefined,
				);
				form.setValue(
					"paymentTerms",
					(firstPoItem.paymentTerms as any) || undefined,
				);
				form.setValue("numberOfDays", firstPoItem.numberOfDays || 0);

				const poIndents = poItems.map((poItem) => {
					const originalIndent = indentSheet.find(
						(i) =>
							i.indentNumber === poItem.internalCode &&
							i.productName === poItem.product,
					);
					return {
						id: originalIndent?.id || 0,
						indentNumber: poItem.internalCode || "",
						quotationNumber: poItem.quotationNumber || "",
						productName: poItem.product || "",
						specifications: poItem.description || "",
						gst: poItem.gstPercent || 18,
						discount: poItem.discountPercent || 0,
						quantity: poItem.quantity || 0,
						unit: poItem.unit || "",
						rate: poItem.rate || 0,
						packaging: poItem.packaging || 0,
						forwarding: poItem.forwarding || 0,
						packagingAndForwarding:
							poItem.packagingAndForwarding ||
							(poItem.packaging || 0) + (poItem.forwarding || 0),
					};
				});
				form.setValue("indents", poIndents);

				const terms = [];
				for (let i = 1; i <= 10; i++) {
					const termKey = `term${i}` as keyof PoMasterSheet;
					const term = firstPoItem[termKey] as string;
					if (term && typeof term === "string" && term.trim() !== "") {
						terms.push(term.trim());
					}
				}
				form.setValue(
					"terms",
					terms.length > 0
						? terms
						: (details as MasterDetails)?.defaultTerms || [],
				);
			}
		}
	}, [poNumber, mode, poMasterSheet, details, form]);

	const handleDestinationEdit = () => {
		setPreviousDestination(destinationAddress);
		setIsEditingDestination(true);
	};
	const handleDestinationSave = () => {
		setIsEditingDestination(false);
		toast.success("Destination address updated");
	};
	const handleDestinationCancel = () => {
		setDestinationAddress(previousDestination);
		setIsEditingDestination(false);
	};

	const getLogoBase64 = async (): Promise<string> => {
		if (logoData) return logoData;
		// Preview may be clicked before the header image has finished loading.
		for (const path of logoCandidates) {
			try {
				const response = await fetch(path, {
					signal: AbortSignal.timeout(4000),
				});
				if (!response.ok) continue;
				const blob = await response.blob();
				const bitmap = await createImageBitmap(blob);
				try {
					const canvas = document.createElement("canvas");
					canvas.width = bitmap.width;
					canvas.height = bitmap.height;
					const context = canvas.getContext("2d");
					if (!context) continue;
					context.drawImage(bitmap, 0, 0);
					const data = canvas.toDataURL("image/png");
					setLogoData(data);
					return data;
				} finally {
					bitmap.close();
				}
			} catch {
				/* Try the next existing asset. */
			}
		}
		return "";
	};

	async function generatePreviewData(): Promise<POPdfProps> {
		const values = form.getValues();
		if (
			!values.poDate ||
			!Number.isFinite(new Date(values.poDate).getTime()) ||
			!values.deliveryDate ||
			!Number.isFinite(new Date(values.deliveryDate).getTime())
		) {
			throw new Error("Enter valid PO and delivery dates before previewing.");
		}

		const totals = poTotals(values.indents);
		const {
			packaging: totalPackaging,
			forwarding: totalForwarding,
			subtotal,
			gst: totalGst,
			grand: grandTotal,
		} = totals;
		const totalPackagingAndForwarding = totalPackaging + totalForwarding;

		return {
			companyName:
				firmCompanyName ||
				localStorage.getItem("company_name") ||
				"REFRASYNTH MINERALS INDIA PRIVATE LIMITED",
			companyPhone: firmCompanyPhone || "+91 7223844007",
			companyGstin: firmCompanyGstin || "22AAHCP9274B1ZI",
			companyPan: firmCompanyPan || "AACCJ1154B",
			companyAddress:
				firmCompanyAddress ||
				"Near Tarpongi TollPlaza, PO Devri, Akoli 1 Akoli, Raipur, Chhattisgarh, 493221",
			billingAddress: `${firmCompanyName || localStorage.getItem("company_name") || "REFRASYNTH MINERALS INDIA PRIVATE LIMITED"}, ${firmCompanyAddress || "Near Tarpongi TollPlaza, PO Devri, Akoli 1 Akoli, Raipur, Chhattisgarh, 493221"}`,
			destinationAddress:
				destinationAddress ||
				`${localStorage.getItem("company_name") || "REFRASYNTH MINERALS INDIA PRIVATE LIMITED"}, Khasra No 297/2 & 297/6 Village AKoli, Near Tarpongi Toll Plaza, PO- Devri, Raipur - 493221 (CG)`,
			supplierName: values.supplierName,
			supplierAddress: values.supplierAddress,
			supplierGstin: values.gstin || "",
			orderNumber:
				mode === "create"
					? values.poNumber
					: incrementPoRevision(values.poNumber, poMasterSheet),
			orderDate: formatDate(values.poDate),
			deliveryDate: formatDate(values.deliveryDate),
			paymentTerms: values.paymentTerms,
			numberOfDays: values.numberOfDays || 0,
			description: values.description,
			items: values.indents.map((item) => {
				const indent = indentSheet.find(
					(i: IndentSheetItem) => i.indentNumber === item.indentNumber,
				);
				return {
					internalCode: indent?.indentNumber || item.indentNumber,
					quotationNumber: item.quotationNumber || "",
					product: item.productName || indent?.productName || "",
					description: item.specifications || indent?.specifications || "",
					quantity: item.quantity || 0,
					unit: item.unit || "",
					rate: item.rate || 0,
					packaging: item.packaging || 0,
					forwarding: item.forwarding || 0,
					packagingAndForwarding:
						(item.packaging || 0) + (item.forwarding || 0),
					gst: item.gst || 0,
					discount: item.discount || 0,
					amount: (() => {
						const base = (item.rate || 0) * (item.quantity || 0);
						const discounted = base - (base * (item.discount || 0)) / 100;
						const pkg = item.packaging || 0;
						const fwd = item.forwarding || 0;
						const taxable = discounted + pkg + fwd;
						const itemAmount = taxable + (taxable * (item.gst || 0)) / 100;
						return parseFloat(itemAmount.toFixed(2));
					})(),
				};
			}),
			total: parseFloat(subtotal.toFixed(2)),
			gstAmount: parseFloat(totalGst.toFixed(2)),
			packaging: totalPackaging,
			forwarding: totalForwarding,
			packagingAndForwarding: totalPackagingAndForwarding,
			grandTotal: parseFloat(grandTotal.toFixed(2)),
			terms: values.terms,
			preparedBy: user.username || "Unknown",
			approvedBy: "Sayan Das",
			logo: await getLogoBase64(),
		};
	}

	async function handlePreview() {
		if (previewBusy) return;
		if (!form.getValues("supplierName") || !form.getValues("indents")?.length) {
			toast.error("Select a supplier and at least one item to preview the PO");
			return;
		}
		const invalidDates: string[] = [];
		for (const [field, label] of [["poDate", "PO Date"], ["deliveryDate", "Delivery Date"]] as const) {
			if (!Number.isFinite(parseCustomDate(form.getValues(field)).getTime())) {
				form.setError(field, { type: "manual", message: `Select a valid ${label}.` });
				invalidDates.push(label);
			} else {
				form.clearErrors(field);
			}
		}
		if (invalidDates.length) {
			toast.error(`Select a valid ${invalidDates.join(" and ")} before previewing.`);
			return;
		}
		setPreviewError("");
		setPreviewUrl("");
		setPreviewBusy(true);
		setShowPreview(true);
		try {
			const data = await generatePreviewData();
			const { renderPoPdf } = await import("../element/renderPoPdf");
			const blob = await renderPoPdf(data);
			if (!blob.size) throw new Error("Generated PDF is empty");
			setPreviewUrl(URL.createObjectURL(blob));
		} catch (error) {
			console.error("Preview error:", error);
			const message = error instanceof Error ? error.message : String(error);
			setPreviewError(message);
			toast.error(`Failed to generate preview: ${message}`);
		} finally {
			setPreviewBusy(false);
		}
	}

	async function onSubmit(values: FormData) {
		try {
			const poNumber =
				mode === "create"
					? values.poNumber
					: incrementPoRevision(values.poNumber, poMasterSheet);
			const totals = poTotals(values.indents);
			const {
				packaging: totalPackaging,
				forwarding: totalForwarding,
				subtotal,
				gst: totalGst,
				grand: grandTotal,
			} = totals;
			const totalPackagingAndForwarding = totalPackaging + totalForwarding;

			const logoBase64 = await getLogoBase64();

			const pdfProps: POPdfProps = {
				companyName:
					firmCompanyName ||
					localStorage.getItem("company_name") ||
					"REFRASYNTH MINERALS INDIA PRIVATE LIMITED",
				companyPhone: firmCompanyPhone || "+91 7223844007",
				companyGstin: firmCompanyGstin || "22AAHCP9274B1ZI",
				companyPan: firmCompanyPan || "AACCJ1154B",
				companyAddress:
					firmCompanyAddress ||
					"Near Tarpongi TollPlaza, PO Devri, Akoli 1 Akoli, Raipur, Chhattisgarh, 493221",
				billingAddress: `${firmCompanyName || localStorage.getItem("company_name") || "REFRASYNTH MINERALS INDIA PRIVATE LIMITED"}, ${firmCompanyAddress || "Near Tarpongi TollPlaza, PO Devri, Akoli 1 Akoli, Raipur, Chhattisgarh, 493221"}`,
				destinationAddress:
					destinationAddress ||
					`${localStorage.getItem("company_name") || "REFRASYNTH MINERALS INDIA PRIVATE LIMITED"}, Khasra No 297/2 & 297/6 Village AKoli, Near Tarpongi Toll Plaza, PO- Devri, Raipur - 493221 (CG)`,
				supplierName: values.supplierName,
				supplierAddress: values.supplierAddress,
				supplierGstin: values.gstin || "",
				orderNumber: poNumber,
				orderDate: formatDate(values.poDate),
				deliveryDate: formatDate(values.deliveryDate),
				paymentTerms: values.paymentTerms,
				numberOfDays: values.numberOfDays || 0,
				description: values.description,

				items: values.indents.map((item) => {
					const indent = indentSheet.find(
						(i: IndentSheetItem) => i.indentNumber === item.indentNumber,
					);
					return {
						internalCode: indent?.indentNumber || item.indentNumber,
						quotationNumber: item.quotationNumber || "",
						product: item.productName || indent?.productName || "",
						description: item.specifications || indent?.specifications || "",
						quantity: item.quantity || 0,
						unit: item.unit || "",
						rate: item.rate || 0,
						packaging: item.packaging || 0,
						forwarding: item.forwarding || 0,
						packagingAndForwarding:
							(item.packaging || 0) + (item.forwarding || 0),
						gst: item.gst || 0,
						discount: item.discount || 0,
						amount: (() => {
							const base = (item.rate || 0) * (item.quantity || 0);
							const discounted = base - (base * (item.discount || 0)) / 100;
							const pkg = item.packaging || 0;
							const fwd = item.forwarding || 0;
							const taxable = discounted + pkg + fwd;
							const itemAmount = taxable + (taxable * (item.gst || 0)) / 100;
							return parseFloat(itemAmount.toFixed(2));
						})(),
					};
				}),
				total: parseFloat(subtotal.toFixed(2)),
				gstAmount: parseFloat(totalGst.toFixed(2)),
				packaging: totalPackaging,
				forwarding: totalForwarding,
				packagingAndForwarding: totalPackagingAndForwarding,
				grandTotal: parseFloat(grandTotal.toFixed(2)),
				terms: values.terms,
				preparedBy: user.username || "Unknown",
				approvedBy: "Sayan Das",
				logo: logoBase64,
			};

			const { renderPoPdf } = await import("../element/renderPoPdf");
			const blob = await renderPoPdf(pdfProps);
			const file = new File([blob], `PO-${poNumber}.pdf`, {
				type: "application/pdf",
			});

			const email = (details as MasterDetails)?.vendors?.find(
				(v) => v.vendorName === values.supplierName,
			)?.email;

			const uploadParams: {
				file: File;
				folderId: string;
				uploadType?: "upload" | "email";
				email?: string;
				emailSubject?: string;
				emailBody?: string;
			} = {
				file,
				folderId: "po_image",
				uploadType: "upload",
			};

			if (email && email.trim() && email.includes("@")) {
				uploadParams.uploadType = "email";
				uploadParams.email = email;
				uploadParams.emailSubject = `Purchase Order - ${poNumber}`;
				uploadParams.emailBody = `Please find attached Purchase Order ${poNumber}`;
			}

			// Upload PDF — if storage bucket not set up yet, continue without PDF link
			let url = "";
			try {
				url = await uploadFile(uploadParams);
			} catch (uploadErr: any) {
				console.warn("⚠️ PDF upload skipped:", uploadErr?.message);
				toast.warning(
					"PDF upload skipped — PO will be saved without attachment.",
				);
			}

			const rows: PoMasterSheet[] = values.indents.map((v) => {
				const indent = indentSheet.find(
					(i: IndentSheetItem) => i.indentNumber === v.indentNumber,
				);

				return {
					timestamp: values.poDate.toISOString(),
					partyName: values.supplierName,
					poNumber,
					internalCode: v.indentNumber,
					product: v.productName || indent?.productName || "",
					description: values.description,
					quantity: v.quantity || 0,
					unit: v.unit || "",
					rate: v.rate || 0,
					gst: v.gst,
					companyEmail: values.companyEmail || "",
					discount: v.discount || 0,
					amount: (() => {
						const base = (v.rate || 0) * (v.quantity || 0);
						const discounted = base - (base * (v.discount || 0)) / 100;
						const pkg = v.packaging || 0;
						const fwd = v.forwarding || 0;
						const taxable = discounted + pkg + fwd;
						const itemAmount = taxable + (taxable * (v.gst || 0)) / 100;
						return parseFloat(itemAmount.toFixed(2));
					})(),
					totalPoAmount: grandTotal,
					packaging: v.packaging || 0,
					forwarding: v.forwarding || 0,
					packagingAndForwarding: (v.packaging || 0) + (v.forwarding || 0),
					pdf: url,
					quotationNumber: v.quotationNumber || "",
					quotationDate: "",
					enquiryNumber: values.ourEnqNo || "",
					enquiryDate: values.enquiryDate
						? formatDateTime(values.enquiryDate)
						: "",
					term1: values.terms[0],
					term2: values.terms[1],
					term3: values.terms[2],
					term4: values.terms[3],
					term5: values.terms[4],
					term6: values.terms[5],
					term7: values.terms[6],
					term8: values.terms[7],
					term9: values.terms[8],
					term10: values.terms[9],
					discountPercent: v.discount || 0,
					gstPercent: v.gst,
					deliveryDate: formatDateTime(values.deliveryDate),
					paymentTerms: values.paymentTerms,
					numberOfDays: values.numberOfDays || 0,
					deliveryDays: values.deliveryDays || 0,
					deliveryType: values.deliveryType || "",
					firmNameMatch: (indent as any)?.firmNameMatch ?? "",
					advancePercent:
						values.paymentTerms.toLowerCase().includes("partly") &&
						(values.paymentTerms.toLowerCase().includes("advance") ||
							values.paymentTerms.toLowerCase().includes("pi"))
							? values.numberOfDays || 0
							: 0,
					advanceAmount:
						values.paymentTerms.toLowerCase().includes("partly") &&
						(values.paymentTerms.toLowerCase().includes("advance") ||
							values.paymentTerms.toLowerCase().includes("pi"))
							? (calculateTotal(
									v.rate || 0,
									v.gst,
									v.discount || 0,
									v.quantity || 0,
								) *
									(values.numberOfDays || 0)) /
								100
							: 0,
				};
			});

			await insertPoRecords(rows);

			// Update indents to mark PO as created (set actual4 and delivery_date)
			const indentIds = values.indents.map((v) => v.id).filter((id) => id > 0);
			// Use ISO string for database compatibility to avoid "out of range" error
			const databaseDeliveryDate = values.deliveryDate.toISOString();
			if (indentIds.length > 0) {
				await updateIndentsAfterPoCreation(
					indentIds,
					databaseDeliveryDate,
					poNumber,
					url || undefined,
				);
			}

			toast.success(`Successfully ${mode}d purchase order`);
			form.reset();

			// Refresh data from Supabase
			const [indents, poMaster] = await Promise.all([
				fetchIndents(),
				fetchPoMaster(),
			]);
			setIndentSheet(indents);
			setPoMasterSheet(poMaster);
		} catch (e: any) {
			console.error("❌ PO Save Error:", e);
			const msg =
				e?.message || e?.error_description || String(e) || "Unknown error";
			toast.error(`Failed to ${mode} purchase order: ${msg}`, {
				duration: 8000,
			});
		}
	}

	function onError() {
		toast.error("Please fill all required fields");
	}

	return (
		<div className="po-workspace min-w-0 w-full px-3 py-3">
			<style>{`
                #root .po-workspace { color: var(--theme-text,#10243E); }
                #root .po-workspace :is(input:not([type=hidden]),[role=combobox]) { height:32px!important; min-height:32px!important; padding-block:0!important; border-radius:6px!important; font-size:12px!important; box-shadow:none!important; }
                .po-workspace :is(button:not(:disabled), a[href], [role=tab]:not([aria-disabled=true]), [role=combobox]:not([aria-disabled=true]), summary), .po-preview-dialog :is(button:not(:disabled), a[href]), .po-select-menu [role=option]:not([data-disabled]) { cursor:pointer!important; }
                .po-workspace :is(button:disabled,[aria-disabled=true]) { cursor:not-allowed!important; }
                .po-workspace button:not(:disabled) *, .po-preview-dialog button:not(:disabled) * { cursor:inherit!important; }
                #root .po-workspace button { border-radius:6px!important; min-height:0!important; }
                #root .po-workspace [role=tab] { height:30px!important; min-height:30px!important; padding:0 16px!important; }
                #root .po-workspace .po-items :is(th,td) { padding:3px 6px!important; height:30px; box-sizing:border-box; font-size:12px!important; vertical-align:middle; border-bottom:0.5px solid var(--theme-border,#E2E8F0)!important; white-space:nowrap; }
                #root .po-workspace .po-items th { height:32px; background:var(--theme-table-head,#EAF2FC)!important; color:var(--theme-text,#475569)!important; text-transform:none!important; }
                #root .po-workspace .po-items tbody tr:nth-child(even) td { background:var(--theme-surface,#F8FAFC); }
                #root .po-workspace .po-items tbody tr:nth-child(odd) td { background:var(--theme-surface,#FFFFFF); }
                #root .po-workspace .po-items input { height:24px!important; min-height:24px!important; padding:0 4px!important; font-size:12px!important; }
                #root .po-workspace .po-items button { height:24px!important; min-height:24px!important; }
                #root .po-workspace .po-items input[readonly] { background:var(--theme-wash,#F1F5F9)!important; }
                #root .po-workspace .po-items input:not([readonly]) { background:var(--theme-surface,#FFFFFF)!important; }

#root .po-workspace {font-family:Calibri,Arial,sans-serif;}
#root .po-workspace :is(input:not([type=hidden]),[role=combobox]) {height:34px!important;min-height:34px!important;}
#root .po-workspace [role=tablist] {background:var(--theme-wash,#e8eef6)!important;border:1px solid var(--theme-border,#e2e8f0)!important;border-radius:999px!important;outline:none!important;box-shadow:none!important;}
#root .po-workspace [role=tab] {border-radius:999px!important;background:transparent!important;color:var(--theme-text,#475569)!important;border:1px solid transparent!important;outline:none!important;box-shadow:none!important;}
#root .po-workspace [role=tab][data-state=active] {background:var(--theme-surface,white)!important;color:var(--theme-text,#10243e)!important;box-shadow:0 1px 3px #0002!important;border-color:transparent!important;}
#root .po-workspace [role=tab]:is(:hover,:focus,:focus-visible) {border-color:transparent!important;outline:none!important;--tw-ring-shadow:0 0 #0000!important;--tw-ring-offset-shadow:0 0 #0000!important;}
#root .po-workspace .po-items {table-layout:fixed;width:1328px!important;min-width:1328px!important;border-collapse:separate;border-spacing:0;}
#root .po-workspace .po-items th {height:34px!important;overflow:visible;white-space:nowrap;}
#root .po-workspace .po-items td {height:32px!important;overflow:hidden;}
#root .po-workspace .po-items :is(th,td) {border-right:1px solid var(--theme-border,#e2e8f0);text-align:left;}
#root .po-workspace .po-items :is(th,td):is(:nth-child(1),:last-child) {text-align:center;}
#root .po-workspace .po-items :is(th,td):is(:nth-child(6),:nth-child(n+8):nth-child(-n+13)) {text-align:right;}
#root .po-workspace .po-items input[type=number] {text-align:right!important;}
#root .po-workspace .po-items input {height:24px!important;min-height:24px!important;max-width:100%;}
#root .po-workspace .po-items :is(th,td):last-child {position:sticky;right:0;z-index:2;box-shadow:-1px 0 #d5e3f5;}
#root .po-workspace .po-items th:last-child {z-index:3;}
#root .po-workspace .po-truncate {display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;}
#root .po-workspace .po-bottom-grid {display:grid;grid-template-columns:minmax(0,65fr) minmax(0,35fr);gap:10px;}
#root .po-workspace :is(.po-terms,.po-summary) {height:168px;min-width:0;border:1px solid var(--theme-border,#d5e3f5);border-radius:6px;overflow:hidden;background:var(--theme-surface,white);box-sizing:border-box;}
#root .po-workspace .po-terms {display:flex;flex-direction:column;}
#root .po-workspace .po-terms>button {height:30px;flex-shrink:0;padding:0 10px!important;border-bottom:1px solid var(--theme-border,#e2e8f0);}
#root .po-workspace .po-terms-list {flex:1;min-height:0;overflow:auto;}
#root .po-workspace .po-term-row {height:22px;gap:3px;padding:0 8px;}
#root .po-workspace .po-term-row input {height:22px!important;min-height:22px!important;text-overflow:ellipsis;padding:0 3px!important;}
#root .po-workspace .po-term-row button {height:22px!important;width:22px!important;padding:2px!important;}
#root .po-workspace .po-term-row svg {width:13px;height:13px;}
#root .po-workspace .po-add-term {padding:3px 8px;flex-shrink:0;}
#root .po-workspace .po-add-term button {height:25px!important;width:auto!important;}
#root .po-workspace .po-summary-inner {height:100%;display:flex;flex-direction:column;gap:0;}
#root .po-workspace .po-summary-inner h3 {height:30px;padding:6px 10px;border-bottom:1px solid var(--theme-border,#e2e8f0);font-size:13px;}
#root .po-workspace .po-summary-inner>div:not(.po-grand) {padding:0 10px;height:17px;align-items:center;}
#root .po-workspace .po-grand {margin-top:auto;display:flex;justify-content:space-between;align-items:center;background:var(--theme-wash,#eaf2fc);color:var(--theme-link,#0866dc);border-top:1px solid var(--theme-border,#d5e3f5);padding:5px 10px;font-weight:600;min-height:30px;}
@media(max-width:767px){#root .po-workspace .po-bottom-grid{grid-template-columns:1fr;}}
#root .po-workspace .po-items th:nth-child(1) {width:40px;}
#root .po-workspace .po-items th:nth-child(2) {width:100px;}
#root .po-workspace .po-items th:nth-child(3) {width:105px;}
#root .po-workspace .po-items th:nth-child(4) {width:120px;}
#root .po-workspace .po-items th:nth-child(5) {width:150px;}
#root .po-workspace .po-items th:nth-child(6) {width:60px;}
#root .po-workspace .po-items th:nth-child(7) {width:55px;}
#root .po-workspace .po-items th:nth-child(8) {width:75px;}
#root .po-workspace .po-items th:nth-child(9) {width:110px;}
#root .po-workspace .po-items th:nth-child(10) {width:115px;}
#root .po-workspace .po-items th:nth-child(11) {width:75px;}
#root .po-workspace .po-items th:nth-child(12) {width:100px;}
#root .po-workspace .po-items th:nth-child(13) {width:145px;}
#root .po-workspace .po-items th:nth-child(14) {width:78px;}
`}</style>
			<Heading
				theme="ice-blue"
				compactHeader
				heading="Create or Revise PO"
				subtext="Create purchase order for indents or revise previous orders"
			>
				<FilePlus2 size={24} className="text-primary" />
			</Heading>
			<div className="w-full min-w-0 mt-3">
				<div className="w-full min-w-0">
					<div className="w-full">
						<Tabs
							value={mode}
							onValueChange={(v) => setMode(v === "create" ? v : "revise")}
						>
							<div className="flex items-center justify-between mb-3">
								<span className="text-sm font-semibold text-slate-700">
									Purchase Order
								</span>
								<TabsList className="!h-[30px] !p-0.5 gap-1">
									<TabsTrigger value="create">Create</TabsTrigger>
									<TabsTrigger value="revise">Revise</TabsTrigger>
								</TabsList>
							</div>
						</Tabs>
					</div>
					<Form {...form}>
						<form
							onSubmit={form.handleSubmit(onSubmit, onError)}
							className="flex flex-col items-stretch gap-3 min-w-0"
						>
							<div className="space-y-3 p-3 w-full min-w-0 bg-white border border-[var(--theme-border,#D5E3F5)] rounded-xl">
								{/* Logo and name share one centered horizontal group. */}
								<div className="flex w-full items-center justify-center rounded-lg border border-[var(--theme-border,#D5E3F5)] bg-white px-3 py-3">
									<div className="inline-flex max-w-full items-center justify-center gap-4">
										{logoUrl && !logoFailed ? (
											<img
												key={logoUrl}
												src={logoUrl}
												alt=""
												aria-label="Company logo"
												className="block h-14 w-24 shrink-0 object-contain"
												onLoad={(event) => handleLogoLoad(event.currentTarget)}
												onError={() => {
													if (logoIndex + 1 < logoCandidates.length)
														setLogoIndex((i) => i + 1);
													else setLogoFailed(true);
												}}
											/>
										) : null}
										<div className="min-w-0 text-center">
											<h1 className="text-base font-semibold text-[var(--theme-text,#10243E)] break-words">
												{firmCompanyName ||
													"REFRASYNTH MINERALS INDIA PRIVATE LIMITED"}
											</h1>
											<p className="mt-1 text-xs text-[var(--theme-muted,#64748B)] break-words">
												{firmCompanyAddress ||
													"Near Tarpongi TollPlaza, PO Devri, Akoli 1 Akoli, Raipur, Chhattisgarh, 493221"}
											</p>
										</div>
									</div>
								</div>
								<hr />
								<h2 className="text-sm font-semibold text-[var(--theme-text,#10243E)]">
									Order &amp; Supplier Details
								</h2>
								<hr />

								{/* Form Fields */}
								<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 text-foreground/80">
									<div className="contents">
										<FormField
											control={form.control}
											name="poNumber"
											render={({ field }) => (
												<FormItem>
													{mode === "create" ? (
														<>
															<FormLabel>PO Number</FormLabel>
															<FormControl>
																<Input
																	className="h-9"
																	readOnly
																	placeholder="Enter PO number"
																	{...field}
																/>
															</FormControl>
														</>
													) : (
														<FormControl>
															<Select
																onValueChange={field.onChange}
																value={field.value || ""}
															>
																<FormLabel>PO Number</FormLabel>
																<FormControl>
																	<SelectTrigger size="sm" className="w-full">
																		<SelectValue placeholder="Select PO" />
																	</SelectTrigger>
																</FormControl>
																<SelectContent className="po-select-menu">
																	{filterUniquePoNumbers(poMasterSheet)
																		.filter(
																			(i) =>
																				i.poNumber && i.poNumber.trim() !== "",
																		)
																		.map((i, k) => (
																			<SelectItem key={k} value={i.poNumber}>
																				{i.poNumber}
																			</SelectItem>
																		))}
																</SelectContent>
															</Select>
														</FormControl>
													)}
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="poDate"
											render={({ field }) => (
												<FormItem>
													<FormLabel>PO Date</FormLabel>
													<FormControl>
														<Input
															className="h-9"
															type="date"
															value={
																field.value && !isNaN(field.value.getTime())
																	? field.value.toISOString().split("T")[0]
																	: ""
															}
															onChange={(e) =>
																field.onChange(
																	e.target.value
																		? new Date(e.target.value)
																		: undefined,
																)
															}
														/>
													</FormControl>
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="supplierName"
											render={({ field }) => (
												<FormItem>
													{mode === "create" ? (
														<FormControl>
															<Select
																onValueChange={field.onChange}
																value={field.value || ""}
															>
																<FormLabel>Supplier Name</FormLabel>
																<FormControl>
																	<SelectTrigger size="sm" className="w-full">
																		<SelectValue placeholder="Select supplier" />
																	</SelectTrigger>
																</FormControl>
																<SelectContent className="po-select-menu">
																	{Array.from(
																		new Set(
																			indentSheet
																				.filter((i: IndentSheetItem) => {
																					const vendorName =
																						i.approvedVendorName;
																					return (
																						vendorName &&
																						typeof vendorName === "string" &&
																						vendorName.trim() !== "" &&
																						i.planned4 !== "" &&
																						i.actual4 === ""
																					);
																				})
																				.map(
																					(i) => i.approvedVendorName as string,
																				),
																		),
																	).map((supplierName, k) => (
																		<SelectItem key={k} value={supplierName}>
																			{supplierName}
																		</SelectItem>
																	))}
																</SelectContent>
															</Select>
														</FormControl>
													) : (
														<>
															<FormLabel>Supplier Name</FormLabel>
															<FormControl>
																<Input
																	className="h-9"
																	readOnly
																	placeholder="Enter supplier name"
																	{...field}
																/>
															</FormControl>
														</>
													)}
												</FormItem>
											)}
										/>
									</div>

									<div className="contents">
										{/* Supplier Address - Changed to always be editable */}
										<FormField
											control={form.control}
											name="supplierAddress"
											render={({ field }) => (
												<FormItem>
													<FormLabel>Supplier Address</FormLabel>
													<FormControl>
														<Input
															className="h-9"
															readOnly={false}
															placeholder="Enter supplier address"
															{...field}
															value={field.value || ""}
														/>
													</FormControl>
												</FormItem>
											)}
										/>

										{/* GSTIN - Changed to always be editable */}
										<FormField
											control={form.control}
											name="gstin"
											render={({ field }) => (
												<FormItem>
													<FormLabel>GSTIN</FormLabel>
													<FormControl>
														<Input
															className="h-9"
															readOnly={false}
															placeholder="Enter GSTIN"
															{...field}
															value={field.value || ""}
														/>
													</FormControl>
												</FormItem>
											)}
										/>

										{/* Supplier Email */}
										<FormField
											control={form.control}
											name="companyEmail"
											render={({ field }) => (
												<FormItem>
													<FormLabel>Supplier Email</FormLabel>
													<FormControl>
														<Input
															className="h-9"
															type="email"
															readOnly={false}
															placeholder="Enter supplier email"
															{...field}
															value={field.value || ""}
														/>
													</FormControl>
												</FormItem>
											)}
										/>
									</div>

									<div className="contents">
										<FormField
											control={form.control}
											name="deliveryDate"
											render={({ field }) => (
												<FormItem>
													<FormLabel>Delivery Date</FormLabel>
													<FormControl>
														<Input
															className="h-9"
															type="date"
															value={
																field.value && !isNaN(field.value.getTime())
																	? field.value.toISOString().split("T")[0]
																	: ""
															}
															onChange={(e) =>
																field.onChange(
																	e.target.value
																		? new Date(e.target.value)
																		: undefined,
																)
															}
														/>
													</FormControl>
												</FormItem>
											)}
										/>
										<FormField
											control={form.control}
											name="paymentTerms"
											render={({ field }) => (
												<FormItem>
													<FormLabel>Payment Terms</FormLabel>
													<Select
														onValueChange={field.onChange}
														value={field.value || ""}
													>
														<FormControl>
															<SelectTrigger size="sm" className="h-9">
																<SelectValue placeholder="Select payment terms" />
															</SelectTrigger>
														</FormControl>
														<SelectContent className="po-select-menu">
															{details?.paymentTerms?.map((term, index) => (
																<SelectItem key={index} value={term}>
																	{term}
																</SelectItem>
															))}
														</SelectContent>
													</Select>
												</FormItem>
											)}
										/>
									</div>

									{form.watch("paymentTerms") &&
										(form
											.watch("paymentTerms")
											.toLowerCase()
											.includes("delivery") ||
											(form
												.watch("paymentTerms")
												.toLowerCase()
												.includes("partly") &&
												(form
													.watch("paymentTerms")
													.toLowerCase()
													.includes("advance") ||
													form
														.watch("paymentTerms")
														.toLowerCase()
														.includes("pi")))) && (
											<div className="contents">
												<FormField
													control={form.control}
													name="numberOfDays"
													render={({ field }) => (
														<FormItem className="flex-1">
															<FormLabel>
																{form
																	.watch("paymentTerms")
																	.toLowerCase()
																	.includes("partly")
																	? "Advance %"
																	: "Number of Days"}
															</FormLabel>
															<FormControl>
																<Input
																	className="h-9"
																	type="number"
																	placeholder={
																		form
																			.watch("paymentTerms")
																			.toLowerCase()
																			.includes("partly")
																			? "Enter advance %"
																			: "Enter number of days"
																	}
																	{...field}
																/>
															</FormControl>
														</FormItem>
													)}
												/>
												{form
													.watch("paymentTerms")
													.toLowerCase()
													.includes("partly") && (
													<div className="flex-1">
														<FormLabel>Advance Amount</FormLabel>
														<div className="h-9 flex items-center px-3 border rounded-md bg-muted/50 font-semibold text-sm">
															{money(
																(totals.grand *
																	(Number(form.watch("numberOfDays")) || 0)) /
																	100,
															)}
														</div>
													</div>
												)}
											</div>
										)}
								</div>

								<hr />

								{/* Commercial Details Cards */}
								<div className="grid md:grid-cols-3 gap-3">
									<Card className="p-0 gap-0 shadow-none rounded-lg border-[var(--theme-border,#D5E3F5)]">
										<CardHeader className="bg-[var(--theme-wash,#EFF6FF)] px-3 py-2 rounded-t-lg">
											<CardTitle className="text-center">
												Our Commercial Details
											</CardTitle>
										</CardHeader>
										<CardContent className="p-3 text-xs">
											<p>
												<span className="font-semibold">GSTIN:</span>{" "}
												{firmCompanyGstin || "22AAHCP9274B1ZI"}
											</p>
											<p>
												<span className="font-semibold">Pan No.</span>{" "}
												{firmCompanyPan || "AACCJ1154B"}
											</p>
										</CardContent>
									</Card>

									<Card className="p-0 gap-0 shadow-none rounded-lg border-[var(--theme-border,#D5E3F5)]">
										<CardHeader className="bg-[var(--theme-wash,#EFF6FF)] px-3 py-2 rounded-t-lg">
											<CardTitle className="text-center">
												Billing Address
											</CardTitle>
										</CardHeader>
										<CardContent className="p-3 text-xs">
											{vendor ? (
												<>
													<p className="font-semibold text-xs">
														{firmCompanyName ||
															"REFRASYNTH MINERALS INDIA PRIVATE LIMITED"}
													</p>
													<p className="text-xs">
														{firmCompanyAddress ||
															"Near Tarpongi TollPlaza, PO Devri, Akoli 1 Akoli, Raipur, Chhattisgarh, 493221"}
													</p>
												</>
											) : (
												<p className="text-gray-400 text-center">
													Select Supplier
												</p>
											)}
										</CardContent>
									</Card>

									<Card className="p-0 gap-0 shadow-none rounded-lg border-[var(--theme-border,#D5E3F5)]">
										<CardHeader className="bg-[var(--theme-wash,#EFF6FF)] px-3 py-2 rounded-t-lg">
											<CardTitle className="text-center flex items-center justify-between">
												Destination Address
												{vendor && (
													<Button
														type="button"
														variant="ghost"
														size="sm"
														onClick={
															isEditingDestination
																? handleDestinationSave
																: handleDestinationEdit
														}
														className="h-6 w-6 p-0 hover:bg-gray-200"
													>
														{isEditingDestination ? (
															<Save size={14} className="text-green-600" />
														) : (
															<Pencil size={14} className="text-gray-600" />
														)}
													</Button>
												)}
											</CardTitle>
										</CardHeader>
										<CardContent className="p-3 text-xs">
											{vendor ? (
												<>
													<p className="font-semibold text-xs">
														{firmCompanyName ||
															"REFRASYNTH MINERALS INDIA PRIVATE LIMITED"}
													</p>
													{isEditingDestination ? (
														<div className="flex items-center gap-2 mt-1">
															<Input
																value={destinationAddress}
																onChange={(e) =>
																	setDestinationAddress(e.target.value)
																}
																className="h-7 text-sm"
																placeholder="Enter destination address"
																onKeyDown={(e) => {
																	if (e.key === "Enter") {
																		e.preventDefault();
																		handleDestinationSave();
																	} else if (e.key === "Escape") {
																		handleDestinationCancel();
																	}
																}}
																autoFocus
															/>
															<Button
																type="button"
																variant="ghost"
																size="sm"
																onClick={handleDestinationCancel}
																className="h-6 w-6 p-0 hover:bg-red-100"
															>
																<Trash size={12} className="text-red-500" />
															</Button>
														</div>
													) : (
														<p>{destinationAddress}</p>
													)}
												</>
											) : (
												<p className="text-gray-400 text-center">
													Select Supplier
												</p>
											)}
										</CardContent>
									</Card>
								</div>

								<hr />

								{/* Description */}
								<div>
									<FormField
										control={form.control}
										name="description"
										render={({ field }) => (
											<FormItem>
												<FormLabel>Description</FormLabel>
												<FormControl>
													<Textarea
														placeholder="Enter message"
														className="resize-y min-h-[58px]"
														{...field}
													/>
												</FormControl>
											</FormItem>
										)}
									/>
								</div>

								<hr />

								{/* Items Table */}
								<div className="min-w-0 grid gap-2">
									<div className="flex items-center justify-between">
										<h2 className="text-sm font-semibold text-[var(--theme-text,#10243E)]">
											PO Items
										</h2>
										<span className="text-xs text-slate-500">
											{indents.length} items selected
										</span>
									</div>
									<div
										className="po-items-scroll rounded-lg border border-[var(--theme-border,#D5E3F5)] w-full min-w-0 overflow-auto"
										style={{ maxHeight: 34 + 8 * 32 + 18 }}
									>
										<table className="po-items w-full min-w-max border-collapse text-xs">
											<thead className="sticky top-0 z-10 bg-[var(--theme-wash,#EAF2FC)]">
												<tr>
													<th>S/N</th>
													<th>Internal Code</th>
													<th>Quotation No.</th>
													<th>Product</th>
													<th>Description</th>
													<th>Qty</th>
													<th>Unit</th>
													<th>Rate</th>
													<th>Packaging (₹)</th>
													<th>Forwarding (₹)</th>
													<th>GST (%)</th>
													<th>Discount (%)</th>
													<th>Amount</th>
													<th>Action</th>
												</tr>
											</thead>
											<tbody>
												{itemsArray.fields.map((field, index) => {
													if (
														index < currentItemPage * 8 ||
														index >= (currentItemPage + 1) * 8
													)
														return null;
													const formValue = form.watch(`indents.${index}`);
													const amount = (() => {
														const base =
															(formValue?.rate || 0) *
															(formValue?.quantity || 0);
														const discounted =
															base - (base * (formValue?.discount || 0)) / 100;
														const pkg = formValue?.packaging || 0;
														const fwd = formValue?.forwarding || 0;
														const taxable = discounted + pkg + fwd;
														return (
															taxable + (taxable * (formValue?.gst || 0)) / 100
														);
													})();

													return (
														<tr key={field.id}>
															<td>{index + 1}</td>
															<td className="font-medium">
																{formValue?.indentNumber || "N/A"}
															</td>
															<td className="font-medium">
																<FormField
																	control={form.control}
																	name={`indents.${index}.quotationNumber`}
																	render={({ field }) => (
																		<FormItem className="flex justify-center">
																			<FormControl>
																				<Input
																					className="!h-6 !min-h-0 w-[80px] text-center bg-gray-50"
																					value={field.value || ""}
																					onChange={field.onChange}
																				/>
																			</FormControl>
																		</FormItem>
																	)}
																/>
															</td>
															<td
																title={formValue?.productName || "No Product"}
															>
																<span className="po-truncate">
																	{formValue?.productName || "No Product"}
																</span>
															</td>
															<td>
																<span
																	className="po-truncate"
																	title={
																		formValue?.specifications ||
																		"No description"
																	}
																>
																	{formValue?.specifications || (
																		<span className="text-muted-foreground italic">
																			No description
																		</span>
																	)}
																</span>
															</td>
															<td>
																<FormField
																	control={form.control}
																	name={`indents.${index}.quantity`}
																	render={({ field }) => (
																		<FormItem className="flex justify-center">
																			<FormControl>
																				<Input
																					type="number"
																					readOnly
																					className="!h-6 !min-h-0 w-[60px] text-center bg-gray-50 cursor-not-allowed"
																					value={field.value || 0}
																					onChange={field.onChange}
																				/>
																			</FormControl>
																		</FormItem>
																	)}
																/>
															</td>
															<td>
																<FormField
																	control={form.control}
																	name={`indents.${index}.unit`}
																	render={({ field }) => (
																		<FormItem className="flex justify-center">
																			<FormControl>
																				<Input
																					readOnly
																					className="!h-6 !min-h-0 w-[50px] text-center bg-gray-50 cursor-not-allowed"
																					value={field.value || ""}
																					onChange={field.onChange}
																				/>
																			</FormControl>
																		</FormItem>
																	)}
																/>
															</td>
															<td>
																<FormField
																	control={form.control}
																	name={`indents.${index}.rate`}
																	render={({ field }) => (
																		<FormItem className="flex justify-center">
																			<FormControl>
																				<Input
																					type="number"
																					readOnly
																					className="!h-6 !min-h-0 w-[80px] text-center bg-gray-50 cursor-not-allowed"
																					value={field.value || 0}
																					onChange={field.onChange}
																				/>
																			</FormControl>
																		</FormItem>
																	)}
																/>
															</td>
															<td>
																<FormField
																	control={form.control}
																	name={`indents.${index}.packaging`}
																	render={({ field }) => (
																		<FormItem className="flex justify-center">
																			<FormControl>
																				<Input
																					type="number"
																					className="!h-6 !min-h-0 w-[80px] text-center"
																					value={
																						field.value === undefined ||
																						field.value === null
																							? ""
																							: field.value
																					}
																					onChange={(e) => {
																						const val = e.target.value;
																						field.onChange(
																							val === "" ? "" : Number(val),
																						);
																					}}
																				/>
																			</FormControl>
																		</FormItem>
																	)}
																/>
															</td>
															<td>
																<FormField
																	control={form.control}
																	name={`indents.${index}.forwarding`}
																	render={({ field }) => (
																		<FormItem className="flex justify-center">
																			<FormControl>
																				<Input
																					type="number"
																					className="!h-6 !min-h-0 w-[80px] text-center"
																					value={
																						field.value === undefined ||
																						field.value === null
																							? ""
																							: field.value
																					}
																					onChange={(e) => {
																						const val = e.target.value;
																						field.onChange(
																							val === "" ? "" : Number(val),
																						);
																					}}
																				/>
																			</FormControl>
																		</FormItem>
																	)}
																/>
															</td>
															<td>
																<FormField
																	control={form.control}
																	name={`indents.${index}.gst`}
																	render={({ field }) => (
																		<FormItem className="flex items-center justify-center gap-1">
																			<FormControl>
																				<Input
																					type="number"
																					min={0}
																					max={100}
																					className="!h-6 !min-h-0 w-[50px] text-center"
																					value={field.value || 0}
																					onChange={(e) =>
																						field.onChange(
																							Number(e.target.value),
																						)
																					}
																				/>
																			</FormControl>
																			<span>%</span>
																		</FormItem>
																	)}
																/>
															</td>
															<td>
																<FormField
																	control={form.control}
																	name={`indents.${index}.discount`}
																	render={({ field }) => (
																		<FormItem className="flex items-center justify-center gap-1">
																			<FormControl>
																				<Input
																					type="number"
																					min={0}
																					max={100}
																					className="!h-6 !min-h-0 w-[50px] text-center"
																					value={field.value || 0}
																					onChange={(e) =>
																						field.onChange(
																							Number(e.target.value),
																						)
																					}
																				/>
																			</FormControl>
																			<span>%</span>
																		</FormItem>
																	)}
																/>
															</td>
															<td className="font-medium">
																₹{amount.toFixed(2)}
															</td>
															<td>
																<Button
																	type="button"
																	variant="ghost"
																	size="sm"
																	className="!h-6 !w-6 !p-0"
																	onClick={() => itemsArray.remove(index)}
																>
																	<Trash size={16} className="text-red-500" />
																</Button>
															</td>
														</tr>
													);
												})}
												{itemsArray.fields.length === 0 && (
													<tr>
														<td
															colSpan={14}
															className="text-center text-slate-500"
														>
															No items selected
														</td>
													</tr>
												)}
											</tbody>
										</table>
									</div>

									<div className="text-xs text-slate-500">
										<div className="flex items-center justify-between gap-2 flex-wrap">
											<span>
												Showing{" "}
												{itemsArray.fields.length ? currentItemPage * 8 + 1 : 0}
												–
												{Math.min(
													(currentItemPage + 1) * 8,
													itemsArray.fields.length,
												)}{" "}
												of {itemsArray.fields.length} items
											</span>
											<div className="flex items-center gap-1">
												{[
													["First", 0],
													["Previous", currentItemPage - 1],
													["Next", currentItemPage + 1],
													["Last", itemPageCount - 1],
												].map(([label, target], i) => (
													<span key={String(label)} className="contents">
														{i === 2 && (
															<span className="px-2">
																{currentItemPage + 1} / {itemPageCount}
															</span>
														)}
														<Button
															type="button"
															variant="outline"
															size="sm"
															disabled={
																i < 2
																	? currentItemPage === 0
																	: currentItemPage === itemPageCount - 1
															}
															onClick={() => setItemPage(Number(target))}
														>
															{label}
														</Button>
													</span>
												))}
											</div>
										</div>
									</div>
								</div>
								<hr />

								<div className="po-bottom-grid">
									{/* Terms Section */}
									<div className="po-terms">
										<button
											type="button"
											aria-expanded={termsOpen}
											onClick={() => setTermsOpen((v) => !v)}
											className="flex w-full items-center justify-between text-sm font-semibold text-[var(--theme-text,#10243E)] py-2"
										>
											<span>
												Terms &amp; Conditions ({termsArray.fields.length}/10)
											</span>
											<span aria-hidden>{termsOpen ? "⌃" : "⌄"}</span>
										</button>
										<div className="po-terms-list" hidden={!termsOpen}>
											{termsArray.fields.map((field, index) => {
												const write = readOnly === index;
												return (
													<div
														className="po-term-row flex items-center"
														key={field.id}
													>
														<span className="px-3">{index + 1}.</span>
														<FormField
															control={form.control}
															name={`terms.${index}`}
															render={({ field: termField }) => (
																<FormItem className="w-full">
																	<FormControl>
																		<Input
																			className={cn(
																				"border-transparent rounded-xs h-6 shadow-none",
																				!write
																					? ""
																					: "border-b border-b-foreground",
																			)}
																			readOnly={!write}
																			{...termField}
																		/>
																	</FormControl>
																</FormItem>
															)}
														/>
														<Button
															variant="ghost"
															type="button"
															onClick={(e) => {
																e.preventDefault();
																if (write) {
																	setReadOnly(-1);
																} else if (readOnly === -1) {
																	setReadOnly(index);
																} else {
																	toast.error(
																		`Please save term ${readOnly + 1} before editing`,
																	);
																}
															}}
														>
															{!write ? (
																<Pencil size={20} />
															) : (
																<Save size={20} />
															)}
														</Button>
														<Button
															variant="ghost"
															type="button"
															onClick={(e) => {
																e.preventDefault();
																if (readOnly === index) setReadOnly(-1);
																else if (readOnly > index)
																	setReadOnly(readOnly - 1);
																termsArray.remove(index);
															}}
														>
															<Trash className="text-red-300" size={20} />
														</Button>
													</div>
												);
											})}
										</div>

										<div
											hidden={!termsOpen}
											className={
												termsOpen
													? "po-add-term w-full flex justify-end"
													: "hidden"
											}
										>
											<Button
												className="w-48"
												variant="outline"
												type="button"
												onClick={(e) => {
													e.preventDefault();
													if (termsArray.fields.length < 10) {
														if (readOnly === -1) {
															termsArray.append("");
															setReadOnly(termsArray.fields.length);
														} else {
															toast.error(
																`Please save term ${readOnly + 1} before creating`,
															);
														}
													} else {
														toast.error("Only 10 terms are allowed");
													}
												}}
											>
												Add Term
											</Button>
										</div>
									</div>

									<div className="po-summary">
										<div className="po-summary-inner">
											<h3 className="font-semibold text-[var(--theme-text,#10243E)]">
												Order Summary
											</h3>
											{[
												["Basic Amount", totals.base],
												["Discount", -totals.discount],
												["Packaging", totals.packaging],
												["Forwarding", totals.forwarding],
												["Taxable Amount", totals.subtotal],
												["GST Amount", totals.gst],
											].map(([label, amount]) => (
												<div
													key={String(label)}
													className="flex justify-between gap-2 text-xs"
												>
													<span className="text-slate-500">{label}</span>
													<span className="tabular-nums">
														{money(Number(amount))}
													</span>
												</div>
											))}
											<div className="po-grand">
												<span>Grand Total</span>
												<span className="tabular-nums">
													{money(totals.grand)}
												</span>
											</div>
										</div>
									</div>
								</div>
								<hr />

								<div className="text-center flex justify-between gap-5 px-7 items-center"></div>
							</div>

							{/* Submit Buttons */}
							<div className="sticky bottom-0 z-20 flex flex-wrap items-center gap-2 p-3 w-full bg-white border border-[var(--theme-border,#D5E3F5)] rounded-lg shadow-sm">
								<div className="mr-auto">
									<p className="text-xs text-slate-500">
										Grand Total · {indents.length} items
									</p>
									<p className="text-lg font-semibold text-[var(--theme-link,#0866DC)]">
										{money(totals.grand)}
									</p>
								</div>
								<Button type="button" variant="outline" onClick={resetPO}>
									Reset
								</Button>
								<Button
									type="button"
									variant="secondary"
									onClick={handlePreview}
									disabled={previewBusy}
									className="!cursor-pointer"
								>
									<Eye size={16} className="mr-2" />
									{previewBusy ? "Generating…" : "Preview"}
								</Button>
								<Button
									type="submit"
									disabled={
										form.formState.isSubmitting ||
										dataLoading ||
										!vendor ||
										indents.length === 0
									}
								>
									{form.formState.isSubmitting && (
										<Loader
											size={20}
											color="white"
											aria-label="Loading Spinner"
										/>
									)}
									Save And Send PO
								</Button>
							</div>

							{/* Preview Dialog */}
							<Dialog open={showPreview} onOpenChange={setShowPreview}>
								<DialogContent className="po-preview-dialog !max-w-[95vw] w-[95vw] h-[95vh] p-0 gap-0 flex flex-col overflow-hidden">
									<DialogHeader className="px-6 py-4 border-b shrink-0">
										<DialogTitle>PO Preview</DialogTitle>
									</DialogHeader>
									<div className="flex min-h-0 flex-1 flex-col bg-slate-100">
										{previewBusy ? (
											<div className="flex flex-1 items-center justify-center gap-3">
												<Loader size={22} color="#0866DC" /> Generating PDF…
											</div>
										) : previewError ? (
											<div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
												<p className="text-sm text-red-700">{previewError}</p>
												<Button type="button" onClick={handlePreview}>
													Retry Preview
												</Button>
											</div>
										) : previewUrl ? (
											<>
												<div className="flex justify-end gap-3 border-b bg-white px-4 py-2 text-sm">
													<a
														className="text-[var(--theme-link,#0866DC)] hover:underline"
														href={previewUrl}
														target="_blank"
														rel="noopener noreferrer"
													>
														Open PDF / Print
													</a>
													<a
														className="text-[var(--theme-link,#0866DC)] hover:underline"
														href={previewUrl}
														download="Purchase-Order.pdf"
													>
														Download PDF
													</a>
												</div>
												<p className="bg-white px-4 py-1 text-xs text-slate-500">
													If the embedded PDF is blocked by your browser or
													server, use Open PDF / Print or Download PDF above.
												</p>
												<iframe
													title="Purchase Order PDF"
													src={previewUrl}
													className="min-h-0 flex-1 w-full border-0"
												/>
											</>
										) : null}
									</div>
								</DialogContent>
							</Dialog>
						</form>
					</Form>
				</div>
			</div>
		</div>
	);
};

export default CreatePO;
