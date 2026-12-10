import {
  AccountItem,
  CategoryTerminology,
  ClientEntity,
  CompanyProfile,
  ExpenseItem,
  MonthlyLedgerRecord,
  PartnerItem,
  SoftwareCategory,
} from '../types';

export type { CategoryTerminology };

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function getYearFromMonthString(monthStr: string): number {
  const parts = monthStr.trim().split(/\s+/);
  if (parts.length >= 2) {
    const y = parseInt(parts[parts.length - 1], 10);
    if (!isNaN(y) && y >= 2000 && y <= 2100) return y;
  }
  return new Date().getFullYear();
}

export function getCurrentYear(): number {
  return new Date().getFullYear();
}

export function parseMonthLabel(monthStr: string): {
  monthIndex: number;
  year: number;
  serial: number;
} | null {
  if (!monthStr) return null;
  const parts = monthStr.trim().split(/\s+/);
  if (parts.length < 2) return null;
  const mIdx = MONTH_NAMES.indexOf(parts[0]);
  const year = parseInt(parts[parts.length - 1], 10);
  if (mIdx < 0 || isNaN(year) || year < 2000 || year > 2100) return null;
  return { monthIndex: mIdx, year, serial: year * 12 + mIdx };
}

export function getCurrentYearMonths(year?: number): string[] {
  const y = typeof year === 'number' && !isNaN(year) ? year : new Date().getFullYear();
  return MONTH_NAMES.map((m) => `${m} ${y}`);
}

/**
 * By default contains all 12 months of the current year (e.g., January 2026 ... December 2026).
 * Automatically updates every year.
 */
export const AVAILABLE_MONTHS: string[] = getCurrentYearMonths();

export function getDynamicAvailableMonths(selectedMonth?: string): string[] {
  const currentYear = new Date().getFullYear();
  const baseMonths = getCurrentYearMonths(currentYear);
  if (!selectedMonth) return baseMonths;
  const parsed = parseMonthLabel(selectedMonth);
  if (parsed && parsed.year !== currentYear) {
    const selectedYearMonths = getCurrentYearMonths(parsed.year);
    return parsed.year < currentYear
      ? [...selectedYearMonths, ...baseMonths]
      : [...baseMonths, ...selectedYearMonths];
  }
  return baseMonths;
}

export function getCurrentMonthLabel(): string {
  const now = new Date();
  const monthName = MONTH_NAMES[now.getMonth()] || 'October';
  return `${monthName} ${now.getFullYear()}`;
}

export function getYearMonths(year: number): string[] {
  return MONTH_NAMES.map((m) => `${m} ${year}`);
}

export function getPreviousMonthName(month: string): string {
  const parts = month.trim().split(/\s+/);
  if (parts.length >= 2) {
    const mName = parts[0];
    const year = parseInt(parts[parts.length - 1], 10) || new Date().getFullYear();
    const idx = MONTH_NAMES.indexOf(mName);
    if (idx > 0) {
      return `${MONTH_NAMES[idx - 1]} ${year}`;
    } else if (idx === 0) {
      return `December ${year - 1}`;
    }
  }
  const fallbackYear = new Date().getFullYear();
  return `December ${fallbackYear - 1}`;
}

export function getNextMonthName(month: string): string {
  const parts = month.trim().split(/\s+/);
  if (parts.length >= 2) {
    const mName = parts[0];
    const year = parseInt(parts[parts.length - 1], 10) || new Date().getFullYear();
    const idx = MONTH_NAMES.indexOf(mName);
    if (idx >= 0 && idx < 11) {
      return `${MONTH_NAMES[idx + 1]} ${year}`;
    } else if (idx === 11) {
      return `January ${year + 1}`;
    }
  }
  const fallbackYear = new Date().getFullYear();
  return `January ${fallbackYear + 1}`;
}

/**
 * Extracts a 1-31 day number from a user-supplied string (e.g. "05", "5 October 2026", "2026-10-05")
 * and formats it as "<DD> <Selected Month>" so Issue Date and Due Date always match the selected month.
 */
export function extractDayFromDateInput(
  input: string | undefined,
  fallbackDay: number
): string {
  if (!input || !input.trim()) {
    return String(fallbackDay).padStart(2, '0');
  }
  const trimmed = input.trim();
  // Match YYYY-MM-DD
  const isoMatch = trimmed.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (isoMatch) {
    const day = Math.min(31, Math.max(1, Number(isoMatch[3]) || fallbackDay));
    return String(day).padStart(2, '0');
  }
  // Match leading day number e.g. "05 October 2026" or "5" or "15-10-2026"
  const leadingDayMatch = trimmed.match(/^(\d{1,2})\b/);
  if (leadingDayMatch) {
    const day = Math.min(
      31,
      Math.max(1, Number(leadingDayMatch[1]) || fallbackDay)
    );
    return String(day).padStart(2, '0');
  }
  return String(fallbackDay).padStart(2, '0');
}

export function getIssueDateForMonth(
  month: string,
  customIssueDate?: string
): string {
  const defaultDay = new Date().getDate() || 1;
  const dayStr = extractDayFromDateInput(customIssueDate, defaultDay);
  return `${dayStr} ${month}`;
}

export function getDueDateForMonth(
  month: string,
  customDueDate?: string
): string {
  const defaultIssueDay = new Date().getDate() || 1;
  const defaultDueDay = Math.min(28, defaultIssueDay + 10);
  const dayStr = extractDayFromDateInput(customDueDate, defaultDueDay);
  return `${dayStr} ${month}`;
}

export const CATEGORY_MAP: Record<SoftwareCategory, CategoryTerminology> = {
  'School Management': {
    category: 'School Management',
    singular: 'School',
    plural: 'Schools',
    addressPlaceholder: '123 School Road, Lahore',
    sampleName: 'Green Valley School',
    tagline: 'Smart Solutions for Better Education',
  },
  'Store Management': {
    category: 'Store Management',
    singular: 'Store',
    plural: 'Stores',
    addressPlaceholder: '45 Commercial Market, Lahore',
    sampleName: 'Green Valley Superstore',
    tagline: 'Smart Retail & Inventory Solutions',
  },
  'Hospital Management': {
    category: 'Hospital Management',
    singular: 'Hospital',
    plural: 'Hospitals',
    addressPlaceholder: '14 Medical Complex Road, Lahore',
    sampleName: 'City Care Hospital',
    tagline: 'Digital Healthcare & Patient Management',
  },
  'Restaurant Management': {
    category: 'Restaurant Management',
    singular: 'Restaurant',
    plural: 'Restaurants',
    addressPlaceholder: '22 Food Street, Gulberg, Lahore',
    sampleName: 'Olive Garden Bistro',
    tagline: 'Modern POS & Restaurant Automation',
  },
  Other: {
    category: 'Other',
    singular: 'Client',
    plural: 'Clients',
    addressPlaceholder: '100 Business Avenue, Suite 4B',
    sampleName: 'Apex Enterprise',
    tagline: 'Enterprise Software & Cloud Solutions',
  },
};

export function getTerminology(company: CompanyProfile): CategoryTerminology {
  const base =
    CATEGORY_MAP[company.category] || CATEGORY_MAP['School Management'];
  if (company.category === 'Other' && company.customSingular) {
    return {
      ...base,
      singular: company.customSingular.trim(),
      plural:
        company.customPlural?.trim() || `${company.customSingular.trim()}s`,
    };
  }
  return base;
}

export function formatCurrency(amount: number, currency = 'Rs.'): string {
  const formatted = Math.round(amount).toLocaleString('en-US');
  return `${currency} ${formatted}`;
}

export function createPaymentTimestamp(billingMonth: string): {
  date: string;
  time: string;
  day: string;
  month: string;
} {
  const now = new Date();
  const date = now.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const time = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
  const day = now.toLocaleDateString('en-US', {
    weekday: 'long',
  });
  return {
    date,
    time,
    day,
    month: billingMonth,
  };
}

export function formatPaymentTimestamp(tx: {
  date?: string;
  time?: string;
  day?: string;
  billingMonth?: string;
}): string {
  const parts: string[] = [];
  if (tx.day) parts.push(tx.day);
  if (tx.date) parts.push(tx.date);
  if (tx.billingMonth && (!tx.date || !tx.date.includes(tx.billingMonth))) {
    parts.push(`(${tx.billingMonth})`);
  }
  if (tx.time) parts.push(`at ${tx.time}`);
  return parts.join(', ');
}

export function getClientStartMonth(client: ClientEntity): string {
  if (client.startMonth && client.startMonth.trim()) {
    return client.startMonth.trim();
  }
  // If client has records with positive charges, payments, or invoices, find earliest month
  const keys = Object.keys(client.monthlyRecords || {});
  let minSerial: number | null = null;
  let earliestMonth: string | null = null;
  for (const k of keys) {
    const rec = client.monthlyRecords[k];
    if (
      rec &&
      (rec.softwareCharges > 0 ||
        rec.amountPaid > 0 ||
        rec.invoiceGenerated ||
        (rec.totalAmount && rec.totalAmount > 0))
    ) {
      const parsed = parseMonthLabel(k);
      if (parsed && (minSerial === null || parsed.serial < minSerial)) {
        minSerial = parsed.serial;
        earliestMonth = k;
      }
    }
  }
  if (earliestMonth) return earliestMonth;

  // Otherwise derive from createdAt if available
  if (client.createdAt) {
    const ts = parseDateToTimestamp(client.createdAt);
    if (ts !== null) {
      const d = new Date(ts);
      const mName = MONTH_NAMES[d.getMonth()];
      const y = d.getFullYear();
      if (mName && y) {
        return `${mName} ${y}`;
      }
    }
  }

  if (keys.length > 0 && keys[0]) {
    return keys[0];
  }
  return getCurrentMonthLabel();
}

function findEarliestSavedMonthSerial(client: ClientEntity): number | null {
  const keys = Object.keys(client.monthlyRecords || {});
  let minSerial: number | null = null;
  for (const k of keys) {
    const parsed = parseMonthLabel(k);
    if (parsed && (minSerial === null || parsed.serial < minSerial)) {
      minSerial = parsed.serial;
    }
  }
  return minSerial;
}

export function syncPartnerWhatsappSplitForMonth(
  rec: Partial<MonthlyLedgerRecord> | undefined,
  client: ClientEntity,
  billingType: 'per_message' | 'per_month',
  whatsappCharges: number,
  softwareCharges?: number,
  chatbotCharges?: number
): {
  partnerSoftwareCharges: number;
  partnerWhatsappPerMessageCharges: number;
  partnerWhatsappPerMonthCharges: number;
  partnerWhatsappCharges: number;
  partnerChatbotCharges: number;
  partnerTotalPayment: number;
} {
  const isDisabled =
    rec?.partnerPaymentEnabled === false ||
    (rec?.partnerPaymentEnabled === undefined &&
      client.partnerPaymentEnabled === false);
  if (isDisabled) {
    return {
      partnerSoftwareCharges: 0,
      partnerWhatsappPerMessageCharges: 0,
      partnerWhatsappPerMonthCharges: 0,
      partnerWhatsappCharges: 0,
      partnerChatbotCharges: 0,
      partnerTotalPayment: 0,
    };
  }

  const resolvedSoftwareCap = Math.max(
    0,
    Number(
      softwareCharges ??
        rec?.softwareCharges ??
        (client.softwareEnabled !== false ? client.softwareCharges : 0)
    ) || 0
  );
  const resolvedChatbotCap = Math.max(
    0,
    Number(
      chatbotCharges ??
        rec?.chatbotCharges ??
        (client.chatbotEnabled !== false ? client.chatbotCharges : 0)
    ) || 0
  );
  const resolvedWhatsappCap = Math.max(0, Number(whatsappCharges) || 0);

  const rawPartnerSoftware = Math.max(
    0,
    Number(rec?.partnerSoftwareCharges ?? client.partnerSoftwareCharges ?? 0) || 0
  );
  const partnerSoftwareCharges = Math.min(resolvedSoftwareCap, rawPartnerSoftware);

  const rawPartnerChatbot = Math.max(
    0,
    Number(rec?.partnerChatbotCharges ?? client.partnerChatbotCharges ?? 0) || 0
  );
  const partnerChatbotCharges = Math.min(resolvedChatbotCap, rawPartnerChatbot);

  // Per-month WhatsApp partner cut is only available in per_month mode with positive service charges, capped to the service amount
  const hasPerMonthCharges =
    billingType === 'per_month' && resolvedWhatsappCap > 0;
  const rawPartnerPerMonth = Math.max(
    0,
    Number(
      rec?.partnerWhatsappPerMonthCharges !== undefined
        ? rec.partnerWhatsappPerMonthCharges
        : client.partnerWhatsappPerMonthCharges !== undefined
        ? client.partnerWhatsappPerMonthCharges
        : billingType === 'per_month'
        ? rec?.partnerWhatsappCharges ?? client.partnerWhatsappCharges ?? 0
        : 0
    ) || 0
  );
  const partnerWhatsappPerMonthCharges = hasPerMonthCharges
    ? Math.min(resolvedWhatsappCap, rawPartnerPerMonth)
    : 0;

  // Per-message WhatsApp partner cut is only available in per_message mode with positive service charges, capped to the service amount
  const hasPerMessageCharges =
    billingType === 'per_message' && resolvedWhatsappCap > 0;
  const rawPartnerPerMessage = Math.max(
    0,
    Number(
      rec?.partnerWhatsappPerMessageCharges !== undefined
        ? rec.partnerWhatsappPerMessageCharges
        : rec?.partnerWhatsappCharges !== undefined &&
          rec?.whatsappBillingType !== 'per_month'
        ? rec.partnerWhatsappCharges
        : 0
    ) || 0
  );
  const partnerWhatsappPerMessageCharges = hasPerMessageCharges
    ? Math.min(resolvedWhatsappCap, rawPartnerPerMessage)
    : 0;

  const partnerWhatsappCharges =
    partnerWhatsappPerMessageCharges + partnerWhatsappPerMonthCharges;
  const partnerTotalPayment =
    partnerSoftwareCharges + partnerWhatsappCharges + partnerChatbotCharges;

  return {
    partnerSoftwareCharges,
    partnerWhatsappPerMessageCharges,
    partnerWhatsappPerMonthCharges,
    partnerWhatsappCharges,
    partnerChatbotCharges,
    partnerTotalPayment,
  };
}

export function getOrComputeMonthlyRecord(
  client: ClientEntity,
  month: string,
  depth = 0
): MonthlyLedgerRecord {
  const existing = client.monthlyRecords?.[month];
  const targetParsed = parseMonthLabel(month);
  const startMonth = getClientStartMonth(client);
  const startParsed = parseMonthLabel(startMonth);

  // If this month is BEFORE the client/software started:
  // Do not add approx data or fake charges for earlier months
  const isPriorToStart = Boolean(
    targetParsed && startParsed && targetParsed.serial < startParsed.serial
  );

  const numSuffix =
    client.id.replace(/\D/g, '').slice(-3).padStart(3, '0') || '001';

  // Baseline recurring charges configured for this school (0 if service is disabled/not provided)
  const baseSoftware =
    client.softwareEnabled !== false ? Math.max(0, Number(client.softwareCharges) || 0) : 0;
  const baseBillingType = client.whatsappBillingType || 'per_message';
  const baseWhatsappRate =
    client.whatsappEnabled !== false ? Math.max(0, Number(client.whatsappRate) || 0) : 0;
  const baseDirectWhatsapp =
    client.whatsappEnabled !== false ? Math.max(0, Number(client.whatsappCharges) || 0) : 0;
  // Flat per-month WhatsApp charges recur every month; per-message WhatsApp charges start at 0 every month
  const basePerMonthWhatsappCharges =
    client.whatsappEnabled !== false && baseBillingType === 'per_month'
      ? (baseDirectWhatsapp > 0 ? baseDirectWhatsapp : baseWhatsappRate)
      : 0;
  const baseChatbot =
    client.chatbotEnabled !== false ? Math.max(0, Number(client.chatbotCharges) || 0) : 0;

  // Partner baseline cut for this school (zero if disabled, service not provided, or capped to service amount)
  const isBasePartnerDisabled = client.partnerPaymentEnabled === false;
  const basePartnerSoftware =
    isBasePartnerDisabled || client.softwareEnabled === false || baseSoftware <= 0
      ? 0
      : Math.min(baseSoftware, Math.max(0, Number(client.partnerSoftwareCharges) || 0));
  const basePartnerWhatsappPerMonth =
    isBasePartnerDisabled ||
    client.whatsappEnabled === false ||
    baseBillingType !== 'per_month' ||
    basePerMonthWhatsappCharges <= 0
      ? 0
      : Math.min(
          basePerMonthWhatsappCharges,
          Math.max(
            0,
            Number(
              client.partnerWhatsappPerMonthCharges !== undefined
                ? client.partnerWhatsappPerMonthCharges
                : client.partnerWhatsappCharges || 0
            ) || 0
          )
        );
  // At every start of month, per-message WhatsApp charges = 0 so partner per-message WhatsApp cut = 0
  const basePartnerWhatsappPerMessage = 0;
  const basePartnerWhatsapp =
    basePartnerWhatsappPerMessage + basePartnerWhatsappPerMonth;
  const basePartnerChatbot =
    isBasePartnerDisabled || client.chatbotEnabled === false || baseChatbot <= 0
      ? 0
      : Math.min(baseChatbot, Math.max(0, Number(client.partnerChatbotCharges) || 0));
  const basePartnerTotal = isBasePartnerDisabled
    ? 0
    : basePartnerSoftware + basePartnerWhatsapp + basePartnerChatbot;

  if (isPriorToStart) {
    // If user explicitly created or paid a record for this earlier month, honor it
    if (
      existing &&
      (existing.invoiceGenerated ||
        (existing.amountPaid && existing.amountPaid > 0) ||
        (existing.softwareCharges && existing.softwareCharges > 0))
    ) {
      return {
        ...existing,
        invoiceDate: getIssueDateForMonth(month, existing.invoiceDate),
        dueDate: getDueDateForMonth(month, existing.dueDate),
      };
    }
    // Otherwise return zero charges and zero dues for earlier months before using software
    return {
      month,
      softwareCharges: 0,
      whatsappBillingType: baseBillingType,
      whatsappRate: 0,
      whatsappMessages: 0,
      whatsappCharges: 0,
      chatbotCharges: 0,
      previousDues: 0,
      previousDuesLabel: '',
      currentMonthTotal: 0,
      totalAmount: 0,
      amountPaid: 0,
      remainingDues: 0,
      status: 'Paid',
      invoiceNumber: `INV-${numSuffix}`,
      invoiceDate: getIssueDateForMonth(month),
      dueDate: getDueDateForMonth(month),
      invoiceGenerated: false,
      payments: [],
      partnerId: client.partnerId,
      partnerName: client.partnerName,
      partnerPaymentEnabled: client.partnerPaymentEnabled,
      partnerSoftwareCharges: 0,
      partnerWhatsappPerMessageCharges: 0,
      partnerWhatsappPerMonthCharges: 0,
      partnerWhatsappCharges: 0,
      partnerChatbotCharges: 0,
      partnerTotalPayment: 0,
      partnerNote: client.partnerNote,
    };
  }

  // Active months from start month onward:
  const prevMonth = getPreviousMonthName(month);
  const prevParsed = parseMonthLabel(prevMonth);

  // Only recurse backwards if previous month is AT OR AFTER the school's start month
  const shouldComputePrevRecursively =
    depth < 24 &&
    prevParsed !== null &&
    startParsed !== null &&
    prevParsed.serial >= startParsed.serial &&
    (Boolean(client.monthlyRecords?.[prevMonth]) || depth < 12);

  const prevRecord = shouldComputePrevRecursively
    ? getOrComputeMonthlyRecord(client, prevMonth, depth + 1)
    : client.monthlyRecords?.[prevMonth];

  // Carry forward unpaid dues ONLY from active months after starting the software
  const carriedDues = prevRecord
    ? prevRecord.remainingDues
    : (existing?.previousDues ?? 0);
  const prevLabel =
    prevRecord && prevRecord.remainingDues > 0
      ? `Previous Dues — ${prevMonth}`
      : existing?.previousDuesLabel || `Previous Dues (${prevMonth})`;

  if (existing) {
    const hasMonthActivity = Boolean(
      existing.invoiceGenerated ||
        (existing.payments && existing.payments.length > 0) ||
        (existing.amountPaid !== undefined && Number(existing.amountPaid) !== 0)
    );

    // Keep explicit non-zero/negative custom charges, or 0 if this month already has explicit activity; otherwise inherit school base charges
    const softwareCharges =
      existing.softwareCharges !== undefined &&
      (Number(existing.softwareCharges) !== 0 || hasMonthActivity)
        ? Number(existing.softwareCharges)
        : baseSoftware;

    const rawRate =
      existing.whatsappRate !== undefined &&
      (Number(existing.whatsappRate) !== 0 || hasMonthActivity)
        ? Number(existing.whatsappRate)
        : baseWhatsappRate;
    const rawMessages =
      existing.whatsappMessages !== undefined
        ? Number(existing.whatsappMessages) || 0
        : 0;
    const computedFromPerMsg = Math.round(rawRate * rawMessages);

    const billingType =
      existing.whatsappBillingType ??
      client.whatsappBillingType ??
      (Number(existing.whatsappCharges || baseDirectWhatsapp) > 0 &&
      computedFromPerMsg === 0
        ? 'per_month'
        : 'per_message');

    const hasExplicitDirectWhatsapp =
      existing.whatsappCharges !== undefined &&
      (Number(existing.whatsappCharges) !== 0 || hasMonthActivity);
    const savedDirectWhatsapp = hasExplicitDirectWhatsapp
      ? Number(existing.whatsappCharges)
      : basePerMonthWhatsappCharges;

    let whatsappCharges =
      billingType === 'per_month'
        ? (savedDirectWhatsapp !== 0
            ? savedDirectWhatsapp
            : hasExplicitDirectWhatsapp
            ? 0
            : basePerMonthWhatsappCharges > 0
            ? basePerMonthWhatsappCharges
            : rawRate > 0
            ? rawRate
            : computedFromPerMsg)
        : computedFromPerMsg;
    if (
      billingType === 'per_month' &&
      whatsappCharges === 0 &&
      basePerMonthWhatsappCharges > 0 &&
      !hasMonthActivity &&
      !hasExplicitDirectWhatsapp
    ) {
      whatsappCharges = basePerMonthWhatsappCharges;
    }

    const effectiveMessages = billingType === 'per_month' ? 0 : rawMessages;

    const chatbotCharges =
      existing.chatbotCharges !== undefined &&
      (Number(existing.chatbotCharges) !== 0 || hasMonthActivity)
        ? Number(existing.chatbotCharges)
        : baseChatbot;

    const currentMonthTotal = softwareCharges + whatsappCharges + chatbotCharges;
    const previousDues =
      prevRecord !== undefined ? carriedDues : (existing.previousDues ?? 0);
    const totalAmount = currentMonthTotal + previousDues;
    const paidVal = Number(existing.amountPaid) || 0;
    const rawRemaining = totalAmount - paidVal;
    const remainingDues =
      totalAmount < 0 ? rawRemaining : Math.max(0, rawRemaining);
    const status =
      remainingDues <= 0
        ? 'Paid'
        : paidVal > 0
        ? 'Partially Paid'
        : 'Unpaid';

    const isRecordPartnerDisabled =
      existing.partnerPaymentEnabled === false ||
      (existing.partnerPaymentEnabled === undefined &&
        client.partnerPaymentEnabled === false);

    const softwareCap = Math.max(0, softwareCharges);
    const rawPartnerSoftware =
      existing.partnerSoftwareCharges !== undefined &&
      (Number(existing.partnerSoftwareCharges) > 0 ||
        existing.partnerPaymentEnabled !== undefined)
        ? Math.max(0, Number(existing.partnerSoftwareCharges) || 0)
        : basePartnerSoftware;
    const partnerSoftwareCharges =
      isRecordPartnerDisabled || softwareCap <= 0
        ? 0
        : Math.min(softwareCap, rawPartnerSoftware);

    // Separate WhatsApp Per-Message Cut vs WhatsApp Per-Month Cut
    // Partner cut is ONLY available for the active WhatsApp billing mode and never exceeds that service amount
    const perMonthWhatsappCharges =
      billingType === 'per_month' ? Math.max(0, whatsappCharges) : 0;
    const rawPartnerPerMonth =
      existing.partnerWhatsappPerMonthCharges !== undefined
        ? Math.max(0, Number(existing.partnerWhatsappPerMonthCharges) || 0)
        : client.partnerWhatsappPerMonthCharges !== undefined
        ? Math.max(0, Number(client.partnerWhatsappPerMonthCharges) || 0)
        : billingType === 'per_month'
        ? Math.max(
            0,
            Number(
              existing.partnerWhatsappCharges !== undefined &&
                Number(existing.partnerWhatsappCharges) > 0
                ? existing.partnerWhatsappCharges
                : client.partnerWhatsappCharges || 0
            ) || 0
          )
        : 0;
    const partnerWhatsappPerMonthCharges =
      isRecordPartnerDisabled ||
      billingType !== 'per_month' ||
      perMonthWhatsappCharges <= 0
        ? 0
        : Math.min(perMonthWhatsappCharges, rawPartnerPerMonth);

    // Partner cut for WhatsApp per-message charges automatically equals 0 whenever per-message charges = 0 (or in per_month mode)
    const perMessageWhatsappCharges =
      billingType === 'per_message' ? Math.max(0, whatsappCharges) : 0;
    const rawPartnerPerMessage =
      existing.partnerWhatsappPerMessageCharges !== undefined
        ? Math.max(0, Number(existing.partnerWhatsappPerMessageCharges) || 0)
        : existing.partnerWhatsappCharges !== undefined &&
          Number(existing.partnerWhatsappCharges) > 0
        ? Math.max(0, Number(existing.partnerWhatsappCharges) || 0)
        : Math.max(0, Number(client.partnerWhatsappPerMessageCharges) || 0);
    const partnerWhatsappPerMessageCharges =
      isRecordPartnerDisabled ||
      billingType !== 'per_message' ||
      perMessageWhatsappCharges <= 0
        ? 0
        : Math.min(perMessageWhatsappCharges, rawPartnerPerMessage);

    const partnerWhatsappCharges =
      partnerWhatsappPerMessageCharges + partnerWhatsappPerMonthCharges;

    const chatbotCap = Math.max(0, chatbotCharges);
    const rawPartnerChatbot =
      existing.partnerChatbotCharges !== undefined &&
      (Number(existing.partnerChatbotCharges) > 0 ||
        existing.partnerPaymentEnabled !== undefined)
        ? Math.max(0, Number(existing.partnerChatbotCharges) || 0)
        : basePartnerChatbot;
    const partnerChatbotCharges =
      isRecordPartnerDisabled || chatbotCap <= 0
        ? 0
        : Math.min(chatbotCap, rawPartnerChatbot);

    const partnerTotalPayment = isRecordPartnerDisabled
      ? 0
      : partnerSoftwareCharges + partnerWhatsappCharges + partnerChatbotCharges;

    return {
      ...existing,
      softwareCharges,
      whatsappBillingType: billingType,
      whatsappRate: billingType === 'per_month' ? 0 : rawRate,
      whatsappMessages: effectiveMessages,
      whatsappCharges,
      chatbotCharges,
      currentMonthTotal,
      previousDues,
      previousDuesLabel: existing.previousDuesLabel || prevLabel,
      totalAmount,
      remainingDues,
      status,
      // Carry forward partner fields from client if not explicitly set or disabled
      partnerId: isRecordPartnerDisabled
        ? undefined
        : existing.partnerId ?? client.partnerId,
      partnerName: isRecordPartnerDisabled
        ? undefined
        : existing.partnerName ?? client.partnerName,
      partnerPaymentEnabled: isRecordPartnerDisabled
        ? false
        : existing.partnerPaymentEnabled ?? client.partnerPaymentEnabled,
      partnerSoftwareCharges,
      partnerWhatsappPerMessageCharges,
      partnerWhatsappPerMonthCharges,
      partnerWhatsappCharges,
      partnerChatbotCharges,
      partnerTotalPayment,
      partnerNote: isRecordPartnerDisabled
        ? undefined
        : existing.partnerNote ?? client.partnerNote,
      // Always ensure invoiceDate and dueDate align with the selected month
      invoiceDate: getIssueDateForMonth(month, existing.invoiceDate),
      dueDate: getDueDateForMonth(month, existing.dueDate),
      invoiceGenerated: existing.invoiceGenerated ?? false,
      invoiceGeneratedAt: existing.invoiceGeneratedAt,
    };
  }

  // When no existing record is saved for this month (Start of a New Month):
  // - Software, Chatbot, and fixed Per-Month WhatsApp charges continue automatically
  // - Per-Message WhatsApp messages & charges reset to 0 at every start of month
  // - Partner cut for Per-Message WhatsApp charges automatically equals 0
  const softwareCharges = baseSoftware;
  const whatsappBillingType = baseBillingType;
  const whatsappRate = whatsappBillingType === 'per_month' ? 0 : baseWhatsappRate;
  const whatsappMessages = 0;
  const whatsappCharges =
    whatsappBillingType === 'per_month' ? basePerMonthWhatsappCharges : 0;
  const chatbotCharges = baseChatbot;
  const currentMonthTotal = softwareCharges + whatsappCharges + chatbotCharges;
  const totalAmount = currentMonthTotal + carriedDues;
  const remainingDues = totalAmount;
  const status = totalAmount === 0 ? 'Paid' : 'Unpaid';

  return {
    month,
    softwareCharges,
    whatsappBillingType,
    whatsappRate,
    whatsappMessages,
    whatsappCharges,
    chatbotCharges,
    previousDues: carriedDues,
    previousDuesLabel:
      carriedDues > 0 ? `Previous Dues — ${prevMonth}` : '',
    currentMonthTotal,
    totalAmount,
    amountPaid: 0,
    remainingDues,
    status,
    invoiceNumber: `INV-${numSuffix}`,
    invoiceDate: getIssueDateForMonth(month),
    dueDate: getDueDateForMonth(month),
    invoiceGenerated: false,
    payments: [],
    partnerId: client.partnerId,
    partnerName: client.partnerName,
    partnerPaymentEnabled: client.partnerPaymentEnabled,
    partnerSoftwareCharges: basePartnerSoftware,
    partnerWhatsappPerMessageCharges: basePartnerWhatsappPerMessage,
    partnerWhatsappPerMonthCharges: basePartnerWhatsappPerMonth,
    partnerWhatsappCharges: basePartnerWhatsapp,
    partnerChatbotCharges: basePartnerChatbot,
    partnerTotalPayment: basePartnerTotal,
    partnerNote: client.partnerNote,
  };
}

/**
 * Checks whether an invoice has actually been generated for a specific client in a specific month.
 * Invoices of one month do NOT show on the next month until the user generates them.
 */
export function isClientInvoiceGenerated(
  client: ClientEntity,
  month: string,
  receiptLog?: { clientId: string; month: string }[]
): boolean {
  if (receiptLog) {
    return receiptLog.some((r) => r.clientId === client.id && r.month === month);
  }
  const rec = client.monthlyRecords?.[month];
  return Boolean(rec?.invoiceGenerated);
}

export const INITIAL_COMPANY_PROFILE: CompanyProfile = {
  name: '',
  tagline: 'Smart Solutions for Better Education',
  phone: '',
  email: '',
  website: '',
  showQrCode: true,
  qrLabel: 'Scan to Pay',
  defaultIssueDate: '',
  defaultDueDate: '',
  invoiceHeaderTitle: 'INVOICE',
  invoiceHeaderNote:
    'Official Monthly Software & Communication Billing Statement',
  invoiceFooterThankYou: 'Thank you for your business & trust!',
  invoiceFooterTerms:
    'Please remit payment by the due date via Bank Transfer or scan the QR code to pay online.',
  invoiceTheme: 'royal-blue',
  defaultSoftwareLabel: 'Software Charges',
  defaultChatbotLabel: 'Chatbot Charges',
  category: 'School Management',
  currency: 'Rs.',
};

// Clean empty initial arrays — no pre-entered data
export const INITIAL_CLIENTS: ClientEntity[] = [];

export const INITIAL_EXPENSES: ExpenseItem[] = [];

export const INITIAL_ACCOUNTS: AccountItem[] = [];

export const INITIAL_PARTNERS: PartnerItem[] = [];

export function getMonthlyChartBaseline(monthOrYear?: string | number): {
  shortMonth: string;
  fullMonth: string;
  revenue: number;
  expenses: number;
}[] {
  const year =
    typeof monthOrYear === 'number'
      ? monthOrYear
      : typeof monthOrYear === 'string'
      ? getYearFromMonthString(monthOrYear)
      : new Date().getFullYear();

  return MONTH_NAMES.map((m) => ({
    shortMonth: m.slice(0, 3),
    fullMonth: `${m} ${year}`,
    revenue: 0,
    expenses: 0,
  }));
}

export const MONTHLY_CHART_BASELINE = getMonthlyChartBaseline();

/**
 * Parses various date string representations (e.g. '15 May 2026', '15-05-2026', '2026-05-15') to epoch time.
 */
export function parseDateToTimestamp(dateStr?: string): number | null {
  if (!dateStr || typeof dateStr !== 'string') return null;
  const clean = dateStr.trim();
  if (!clean) return null;

  // 1. Try ISO or standard parse
  const direct = Date.parse(clean);
  if (!isNaN(direct)) return direct;

  // 2. Try DD-MM-YYYY or DD/MM/YYYY
  const dmyMatch = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
  if (dmyMatch) {
    const day = parseInt(dmyMatch[1], 10);
    const month = parseInt(dmyMatch[2], 10) - 1;
    const year = parseInt(dmyMatch[3], 10);
    return new Date(year, month, day).getTime();
  }

  // 3. Try "15 May 2026" or "15th May 2026"
  const wordMatch = clean.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})$/);
  if (wordMatch) {
    const day = parseInt(wordMatch[1], 10);
    const monthName = wordMatch[2];
    const year = parseInt(wordMatch[3], 10);
    const parsed = Date.parse(`${monthName} ${day}, ${year}`);
    if (!isNaN(parsed)) return parsed;
  }

  return null;
}

/**
 * Checks whether a payment was made AFTER the invoice due date.
 */
export function isPaymentAfterDueDate(
  paymentDate?: string,
  dueDate?: string
): boolean {
  if (!paymentDate || !dueDate) return false;
  const payTime = parseDateToTimestamp(paymentDate);
  const dueTime = parseDateToTimestamp(dueDate);
  if (payTime === null || dueTime === null) return false;

  const payDay = new Date(payTime);
  payDay.setHours(0, 0, 0, 0);

  const dueDay = new Date(dueTime);
  dueDay.setHours(23, 59, 59, 999);

  return payDay.getTime() > dueDay.getTime();
}

