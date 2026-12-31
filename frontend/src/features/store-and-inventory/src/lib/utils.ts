import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
    return twMerge(clsx(inputs));
}

export function formatDate(date: Date | string): string {
    if (!date) return '-';
    const dObj = typeof date === 'string' ? parseCustomDate(date) : date;
    if (!dObj || isNaN(dObj.getTime())) return typeof date === 'string' ? date : '-';
    
    const pad = (n: number) => n.toString().padStart(2, '0');
    return `${pad(dObj.getDate())}-${pad(dObj.getMonth() + 1)}-${dObj.getFullYear()}`;
}

export function formatDateTime(date: Date | string): string {
    if (!date) return '-';
    const dObj = typeof date === 'string' ? parseCustomDate(date) : date;
    if (!dObj || isNaN(dObj.getTime())) return typeof date === 'string' ? date : '-';
    
    const pad = (n: number) => n.toString().padStart(2, '0');
    const day = pad(dObj.getDate());
    const month = pad(dObj.getMonth() + 1);
    const year = dObj.getFullYear();
    const hours = dObj.getHours();
    const minutes = pad(dObj.getMinutes());
    const seconds = pad(dObj.getSeconds());
    const ampm = hours >= 12 ? 'PM' : 'AM';
    const hour12 = pad(hours % 12 || 12);

    return `${day}-${month}-${year} ${hour12}:${minutes}:${seconds} ${ampm}`;
}

export function formatTimestamp(date: Date | string): string {
    return formatDateTime(date);
}

/**
 * Robustly parse dates from Supabase, handling both ISO and DD/MM/YY formats
 */
export function parseCustomDate(dateStr: any): Date {
    if (!dateStr) return new Date(NaN);
    if (dateStr instanceof Date) return isNaN(dateStr.getTime()) ? new Date(NaN) : dateStr;

    if (typeof dateStr === 'string') {
        const cleanStr = dateStr.trim();
        // Stored PO dates are written as DD-MM-YYYY hh:mm:ss AM/PM.
        // Parse day-first formats before Date(), which treats ambiguous slashes
        // as month-first and cannot read the hyphenated format consistently.
        const local = cleanStr.match(/^(\d{1,2})([-\/])(\d{1,2})\2(\d{2}|\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?)?$/i);
        if (local) {
            const day = Number(local[1]), month = Number(local[3]) - 1;
            const year = Number(local[4]) + (local[4].length === 2 ? 2000 : 0);
            let hours = Number(local[5] || 0);
            const minutes = Number(local[6] || 0), seconds = Number(local[7] || 0);
            const period = local[8]?.toUpperCase();
            if (month < 0 || month > 11 || day < 1 || day > 31 || minutes > 59 || seconds > 59 ||
                (period ? hours < 1 || hours > 12 : hours > 23)) return new Date(NaN);
            if (period) hours = hours % 12 + (period === 'PM' ? 12 : 0);
            const parsed = new Date(year, month, day, hours, minutes, seconds);
            return parsed.getFullYear() === year && parsed.getMonth() === month && parsed.getDate() === day
                ? parsed : new Date(NaN);
        }
        
        // 1. Handle ISO-like timestamps from DB (e.g. "2024-03-31 10:00:00")
        // If it has hyphens and colons but no timezone indicator (Z or +/-), assume UTC
        if (cleanStr.includes('-') && cleanStr.includes(':')) {
            if (!cleanStr.match(/([+-]\d{2,4}|[A-Z]{1,4}|Z)$/)) {
                // Ensure there's a 'T' between date and time for standard ISO parsing
                const isoFormatted = cleanStr.includes(' ') ? cleanStr.replace(' ', 'T') : cleanStr;
                const withZ = isoFormatted + 'Z';
                const d = new Date(withZ);
                if (!isNaN(d.getTime())) return d;
            }
        }

        // 2. Try standard parsing (handles "2024-03-31T10:00:00Z" etc.)
        const standardDate = new Date(cleanStr);
        if (!isNaN(standardDate.getTime())) return standardDate;

    }

    return new Date(NaN);
}

export function calculateTotal(
    rate: number,
    gstPercent: number,
    discountPercent: number,
    quantity: number
): number {
    const baseAmount = rate * quantity;
    const discountedAmount = baseAmount - (baseAmount * discountPercent) / 100;
    const totalWithGst = discountedAmount + (discountedAmount * gstPercent) / 100;
    return parseFloat(totalWithGst.toFixed(2)); // Rounded to 2 decimal places
}

export function calculateSubtotal(
    items: {
        rate: number;
        quantity: number;
        discountPercent: number;
    }[]
): number {
    const total = items.reduce((sum, item) => {
        const base = item.rate * item.quantity;
        const discounted = base - (base * item.discountPercent) / 100;
        return sum + discounted;
    }, 0);

    return parseFloat(total.toFixed(2));
}

export function calculateTotalGst(
    items: {
        rate: number;
        quantity: number;
        discountPercent: number;
        gstPercent: number;
    }[]
): number {
    const totalGst = items.reduce((sum, item) => {
        const base = item.rate * item.quantity;
        const discounted = base - (base * item.discountPercent) / 100;
        const gstAmount = (discounted * item.gstPercent) / 100;
        return sum + gstAmount;
    }, 0);

    return parseFloat(totalGst.toFixed(2));
}

export function calculateGrandTotal(
    items: {
        rate: number;
        quantity: number;
        discountPercent: number;
        gstPercent: number;
    }[]
): number {
    const subtotal = calculateSubtotal(items);
    const gst = calculateTotalGst(items);
    return parseFloat((subtotal + gst).toFixed(2));
}


export function formatNumber(num: number) {
    if (num >= 1_000_000_000) {
        return (num / 1_000_000_000).toFixed(1).replace(/\.0$/, '') + 'B';
    }
    if (num >= 1_000_000) {
        return (num / 1_000_000).toFixed(1).replace(/\.0$/, '') + 'M';
    }
    if (num >= 1_000) {
        return (num / 1_000).toFixed(1).replace(/\.0$/, '') + 'k';
    }
    return num.toString();
}
