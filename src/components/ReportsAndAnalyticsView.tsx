import React, { useMemo, useState } from 'react';
import {
  Download,
  Search,
  TrendingUp,
} from 'lucide-react';
import {
  CategoryTerminology,
  MONTH_NAMES,
  formatCurrency,
  getCurrentYear,
  getOrComputeMonthlyRecord,
  getYearFromMonthString,
  getYearMonths,
  parseMonthLabel,
} from '../data/initialData';
import {
  ClientEntity,
  CompanyProfile,
  ExpenseItem,
  PartnerItem,
} from '../types';
import {
  AnalyticsCategoryItem,
  AnalyticsClientRow,
  AnalyticsMonthlyRow,
  AnalyticsPartnerRow,
  downloadAnalyticsReportPdf,
} from '../utils/analyticsReportPdf';

interface ReportsAndAnalyticsViewProps {
  company: CompanyProfile;
  term: CategoryTerminology;
  clients: ClientEntity[];
  expenses: ExpenseItem[];
  partners: PartnerItem[];
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
}

function computePaidPartnerAmountForMonth(
  partner: PartnerItem,
  month: string,
  activeClients: ClientEntity[],
  allPartners: PartnerItem[]
): number {
  const monthInfo = partner.paidMonths?.[month];
  const isPaid = Boolean(monthInfo?.paid);
  const isPrimaryFallback =
    partner.id === 'part-abdul-sattar' ||
    partner.name.trim().toUpperCase().includes('ABDUL SATTAR') ||
    allPartners.length === 1;

  const linkedSchoolsTotal = activeClients.reduce((sum, c) => {
    const rec = getOrComputeMonthlyRecord(c, month);
    const explicitPartnerId = rec.partnerId || c.partnerId;
    const explicitPartnerName = (rec.partnerName || c.partnerName || '')
      .trim()
      .toUpperCase();
    const isExplicitlyThisPartner =
      explicitPartnerId === partner.id ||
      (Boolean(explicitPartnerName) &&
        explicitPartnerName === partner.name.trim().toUpperCase());
    const isExplicitlyOtherPartner =
      Boolean(explicitPartnerId && explicitPartnerId !== partner.id) &&
      allPartners.some((other) => other.id === explicitPartnerId);
    const isLinked =
      isExplicitlyThisPartner || (isPrimaryFallback && !isExplicitlyOtherPartner);
    if (!isLinked || rec.partnerPaymentEnabled === false) return sum;
    return sum + Math.max(0, Number(rec.partnerTotalPayment) || 0);
  }, 0);

  const expectedPayout =
    linkedSchoolsTotal > 0 ? linkedSchoolsTotal : partner.monthlyPayment || 0;

  if (monthInfo?.amountPaid !== undefined) {
    return Number(monthInfo.amountPaid) || 0;
  }
  return isPaid ? expectedPayout : 0;
}

function computeDirectPaidExpenseAmount(expense: ExpenseItem): number {
  const amt = Number(expense.amount) || 0;
  if (expense.amountPaid !== undefined) return Number(expense.amountPaid) || 0;
  return expense.status === 'Paid' || expense.isPaid !== false ? amt : 0;
}

export const ReportsAndAnalyticsView: React.FC<ReportsAndAnalyticsViewProps> = ({
  company,
  term,
  clients,
  expenses,
  partners,
  selectedMonth,
  setSelectedMonth,
}) => {
  const currency = company.currency || 'Rs.';
  const currentYear = getCurrentYear();
  const [reportMode, setReportMode] = useState<'monthly' | 'yearly'>('yearly');
  const [selectedYear, setSelectedYear] = useState<number>(() =>
    getYearFromMonthString(selectedMonth)
  );
  const [hoveredMonthIdx, setHoveredMonthIdx] = useState<number | null>(null);
  const [clientSearch, setClientSearch] = useState('');
  const [clientStatusFilter, setClientStatusFilter] = useState<
    'all' | 'Paid' | 'Partially Paid' | 'Unpaid'
  >('all');
  const [downloadNotice, setDownloadNotice] = useState<string | null>(null);

  const activeClients = useMemo(
    () => clients.filter((c) => c.enabled),
    [clients]
  );

  // Collect all real years present in data plus current/adjacent year
  const availableYears = useMemo(() => {
    const years = new Set<number>([currentYear, selectedYear, currentYear - 1]);
    clients.forEach((c) => {
      Object.keys(c.monthlyRecords || {}).forEach((m) => {
        const parsed = parseMonthLabel(m);
        if (parsed) years.add(parsed.year);
      });
    });
    expenses.forEach((e) => {
      const parsed = parseMonthLabel(e.month || '');
      if (parsed) years.add(parsed.year);
    });
    partners.forEach((p) => {
      Object.keys(p.paidMonths || {}).forEach((m) => {
        const parsed = parseMonthLabel(m);
        if (parsed) years.add(parsed.year);
      });
    });
    return Array.from(years).sort((a, b) => b - a);
  }, [clients, expenses, partners, currentYear, selectedYear]);

  const yearMonths = useMemo(() => getYearMonths(selectedYear), [selectedYear]);

  const computeMonthMetrics = (month: string): AnalyticsMonthlyRow => {
    let toBeCollected = 0;
    let currentBilled = 0;
    let softwareCharges = 0;
    let whatsappCharges = 0;
    let chatbotCharges = 0;
    let previousDues = 0;
    let collected = 0;
    let dues = 0;
    let paidClients = 0;
    let partialClients = 0;
    let unpaidClients = 0;

    activeClients.forEach((c) => {
      const rec = getOrComputeMonthlyRecord(c, month);
      softwareCharges += Number(rec.softwareCharges) || 0;
      whatsappCharges += Number(rec.whatsappCharges) || 0;
      chatbotCharges += Number(rec.chatbotCharges) || 0;
      previousDues += Number(rec.previousDues) || 0;
      currentBilled += Number(rec.currentMonthTotal) || 0;
      toBeCollected += Number(rec.totalAmount) || 0;
      collected += Number(rec.amountPaid) || 0;
      dues += Number(rec.remainingDues) || 0;

      if (rec.status === 'Paid') paidClients += 1;
      else if (rec.status === 'Partially Paid') partialClients += 1;
      else unpaidClients += 1;
    });

    const partnerPayouts = partners.reduce(
      (sum, p) =>
        sum + computePaidPartnerAmountForMonth(p, month, activeClients, partners),
      0
    );

    const directExpenses = expenses
      .filter(
        (e) =>
          e.month === month &&
          e.category !== 'Partner Payout' &&
          !e.partnerId
      )
      .reduce((sum, e) => sum + computeDirectPaidExpenseAmount(e), 0);

    const totalExpenses = partnerPayouts + directExpenses;
    const netBalance = collected - totalExpenses;
    const collectionRate =
      toBeCollected > 0 ? Math.round((collected / toBeCollected) * 100) : 0;

    const shortMonth = MONTH_NAMES.find((mn) => month.startsWith(mn))?.slice(0, 3) || month.slice(0, 3);

    return {
      month,
      shortMonth,
      toBeCollected,
      currentBilled,
      softwareCharges,
      whatsappCharges,
      chatbotCharges,
      previousDues,
      collected,
      directExpenses,
      partnerPayouts,
      totalExpenses,
      dues,
      netBalance,
      collectionRate,
      paidClients,
      partialClients,
      unpaidClients,
    };
  };

  const monthlyRows = useMemo(
    () => yearMonths.map((m) => computeMonthMetrics(m)),
    [yearMonths, activeClients, expenses, partners]
  );

  const selectedMonthRow = useMemo(
    () => computeMonthMetrics(selectedMonth),
    [selectedMonth, activeClients, expenses, partners]
  );

  const activePeriodMonths = useMemo(
    () => (reportMode === 'yearly' ? yearMonths : [selectedMonth]),
    [reportMode, yearMonths, selectedMonth]
  );

  const periodLabel =
    reportMode === 'yearly' ? `Year ${selectedYear}` : selectedMonth;

  const totals = useMemo(() => {
    if (reportMode === 'monthly') {
      const r = selectedMonthRow;
      return {
        toBeCollected: r.toBeCollected,
        currentBilled: r.currentBilled,
        softwareCharges: r.softwareCharges,
        whatsappCharges: r.whatsappCharges,
        chatbotCharges: r.chatbotCharges,
        previousDues: r.previousDues,
        collected: r.collected,
        directExpenses: r.directExpenses,
        partnerPayouts: r.partnerPayouts,
        totalExpenses: r.totalExpenses,
        dues: r.dues,
        netBalance: r.netBalance,
        collectionRate:
          r.toBeCollected > 0 ? Math.round((r.collected / r.toBeCollected) * 100) : 0,
        profitMargin:
          r.collected > 0 ? Math.round((r.netBalance / r.collected) * 100) : 0,
        activeClientsCount: activeClients.length,
        paidClients: r.paidClients,
        partialClients: r.partialClients,
        unpaidClients: r.unpaidClients,
      };
    }

    const sum = monthlyRows.reduce(
      (acc, r) => {
        acc.toBeCollected += r.toBeCollected;
        acc.currentBilled += r.currentBilled;
        acc.softwareCharges += r.softwareCharges;
        acc.whatsappCharges += r.whatsappCharges;
        acc.chatbotCharges += r.chatbotCharges;
        acc.previousDues += r.previousDues;
        acc.collected += r.collected;
        acc.directExpenses += r.directExpenses;
        acc.partnerPayouts += r.partnerPayouts;
        acc.totalExpenses += r.totalExpenses;
        return acc;
      },
      {
        toBeCollected: 0,
        currentBilled: 0,
        softwareCharges: 0,
        whatsappCharges: 0,
        chatbotCharges: 0,
        previousDues: 0,
        collected: 0,
        directExpenses: 0,
        partnerPayouts: 0,
        totalExpenses: 0,
      }
    );

    // Outstanding dues for the year = latest active month's carried dues (avoid double counting monthly balances)
    const activeYearRows = monthlyRows.filter(
      (r) => r.toBeCollected > 0 || r.collected > 0 || r.dues > 0
    );
    const latestActive = activeYearRows[activeYearRows.length - 1];
    const dues = latestActive ? latestActive.dues : 0;
    const paidClients = latestActive ? latestActive.paidClients : 0;
    const partialClients = latestActive ? latestActive.partialClients : 0;
    const unpaidClients = latestActive ? latestActive.unpaidClients : 0;
    const netBalance = sum.collected - sum.totalExpenses;

    return {
      ...sum,
      dues,
      netBalance,
      collectionRate:
        sum.toBeCollected > 0
          ? Math.round((sum.collected / sum.toBeCollected) * 100)
          : 0,
      profitMargin:
        sum.collected > 0 ? Math.round((netBalance / sum.collected) * 100) : 0,
      activeClientsCount: activeClients.length,
      paidClients,
      partialClients,
      unpaidClients,
    };
  }, [reportMode, selectedMonthRow, monthlyRows, activeClients.length]);

  const serviceBreakdown: AnalyticsCategoryItem[] = useMemo(() => {
    const raw = [
      {
        label: company.defaultSoftwareLabel || 'Software Charges',
        amount: totals.softwareCharges,
        color: [37, 99, 235] as [number, number, number],
      },
      {
        label: 'WhatsApp Charges',
        amount: totals.whatsappCharges,
        color: [16, 185, 129] as [number, number, number],
      },
      {
        label: company.defaultChatbotLabel || 'Chatbot Charges',
        amount: totals.chatbotCharges,
        color: [15, 23, 42] as [number, number, number],
      },
    ];
    const total = raw.reduce((s, x) => s + x.amount, 0);
    return raw.map((item) => ({
      ...item,
      percent: total > 0 ? Math.round((item.amount / total) * 100) : 0,
    }));
  }, [totals, company.defaultSoftwareLabel, company.defaultChatbotLabel]);

  const expenseBreakdown: AnalyticsCategoryItem[] = useMemo(() => {
    const map = new Map<string, number>();
    if (totals.partnerPayouts > 0) {
      map.set('Partner Payout', totals.partnerPayouts);
    }
    const periodSet = new Set(activePeriodMonths);
    expenses
      .filter(
        (e) =>
          periodSet.has(e.month) &&
          e.category !== 'Partner Payout' &&
          !e.partnerId
      )
      .forEach((e) => {
        const amt = computeDirectPaidExpenseAmount(e);
        if (amt > 0) {
          map.set(e.category || 'Other Expenses', (map.get(e.category || 'Other Expenses') || 0) + amt);
        }
      });

    const palette: Record<string, [number, number, number]> = {
      'Partner Payout': [37, 99, 235],
      Salaries: [15, 23, 42],
      'Office Expenses': [217, 119, 6],
      Marketing: [220, 38, 38],
      Internet: [2, 132, 199],
      'Other Expenses': [100, 116, 139],
    };

    const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, [, v]) => s + v, 0);
    return entries.map(([label, amount]) => ({
      label,
      amount,
      percent: total > 0 ? Math.round((amount / total) * 100) : 0,
      color: palette[label] || [100, 116, 139],
    }));
  }, [activePeriodMonths, expenses, totals.partnerPayouts]);

  const paymentMethodBreakdown: AnalyticsCategoryItem[] = useMemo(() => {
    const map = new Map<string, number>();
    const periodSet = new Set(activePeriodMonths);
    activeClients.forEach((c) => {
      periodSet.forEach((m) => {
        const rec = getOrComputeMonthlyRecord(c, m);
        (rec.payments || []).forEach((tx) => {
          const amt = Number(tx.amount) || 0;
          if (amt > 0) {
            const key = tx.method || 'Bank Transfer';
            map.set(key, (map.get(key) || 0) + amt);
          }
        });
      });
    });

    const colorMap: Record<string, [number, number, number]> = {
      'Bank Transfer': [37, 99, 235],
      Cash: [22, 163, 74],
      'Online / QR': [15, 23, 42],
      Cheque: [217, 119, 6],
    };
    const entries = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
    const total = entries.reduce((s, [, v]) => s + v, 0);
    return entries.map(([label, amount]) => ({
      label,
      amount,
      percent: total > 0 ? Math.round((amount / total) * 100) : 0,
      color: colorMap[label] || [100, 116, 139],
    }));
  }, [activeClients, activePeriodMonths]);

  const clientRows: AnalyticsClientRow[] = useMemo(() => {
    return activeClients
      .map((c) => {
        const rec = getOrComputeMonthlyRecord(c, selectedMonth);
        return {
          id: c.id,
          name: c.name,
          softwareCharges: Number(rec.softwareCharges) || 0,
          whatsappCharges: Number(rec.whatsappCharges) || 0,
          chatbotCharges: Number(rec.chatbotCharges) || 0,
          previousDues: Number(rec.previousDues) || 0,
          totalAmount: Number(rec.totalAmount) || 0,
          amountPaid: Number(rec.amountPaid) || 0,
          remainingDues: Number(rec.remainingDues) || 0,
          status: rec.status,
        };
      })
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [activeClients, selectedMonth]);

  const filteredClientRows = useMemo(() => {
    const q = clientSearch.trim().toLowerCase();
    return clientRows.filter((row) => {
      if (clientStatusFilter !== 'all' && row.status !== clientStatusFilter) {
        return false;
      }
      if (!q) return true;
      return row.name.toLowerCase().includes(q);
    });
  }, [clientRows, clientSearch, clientStatusFilter]);

  const partnerRows: AnalyticsPartnerRow[] = useMemo(() => {
    return partners
      .map((p) => {
        let totalDisbursed = 0;
        let paidMonthsCount = 0;
        activePeriodMonths.forEach((m) => {
          const amt = computePaidPartnerAmountForMonth(
            p,
            m,
            activeClients,
            partners
          );
          if (amt > 0) {
            totalDisbursed += amt;
            paidMonthsCount += 1;
          }
        });
        const statusLabel =
          reportMode === 'yearly'
            ? `${paidMonthsCount} month${paidMonthsCount === 1 ? '' : 's'} paid`
            : totalDisbursed > 0
            ? 'Paid'
            : 'Unpaid';
        return {
          name: p.name,
          payoutAmount: totalDisbursed,
          paidMonthsCount,
          statusLabel,
        };
      })
      .sort((a, b) => b.payoutAmount - a.payoutAmount);
  }, [partners, activePeriodMonths, activeClients, reportMode]);

  const handleDownloadReportPdf = (
    overrideMode?: 'monthly' | 'yearly',
    overrideMonth?: string
  ) => {
    const targetMode = overrideMode || reportMode;
    const targetMonth = overrideMonth || selectedMonth;
    const targetLabel =
      targetMode === 'yearly' ? `Year ${selectedYear}` : targetMonth;

    const targetRow =
      targetMode === 'monthly' && overrideMonth
        ? computeMonthMetrics(overrideMonth)
        : selectedMonthRow;

    const targetTotals =
      targetMode === 'monthly' && overrideMonth
        ? {
            toBeCollected: targetRow.toBeCollected,
            currentBilled: targetRow.currentBilled,
            collected: targetRow.collected,
            directExpenses: targetRow.directExpenses,
            partnerPayouts: targetRow.partnerPayouts,
            totalExpenses: targetRow.totalExpenses,
            dues: targetRow.dues,
            netBalance: targetRow.netBalance,
            collectionRate: targetRow.collectionRate,
            profitMargin:
              targetRow.collected > 0
                ? Math.round((targetRow.netBalance / targetRow.collected) * 100)
                : 0,
            activeClientsCount: activeClients.length,
            paidClients: targetRow.paidClients,
            partialClients: targetRow.partialClients,
            unpaidClients: targetRow.unpaidClients,
          }
        : totals;

    const filename = downloadAnalyticsReportPdf({
      company,
      termSingular: term.singular,
      termPlural: term.plural,
      mode: targetMode,
      periodLabel: targetLabel,
      currency,
      totals: targetTotals,
      serviceBreakdown,
      expenseBreakdown,
      paymentMethodBreakdown,
      monthlyRows,
      clientRows,
      partnerRows,
    });
    setDownloadNotice(`Downloaded "${filename}"`);
    setTimeout(() => setDownloadNotice(null), 4000);
  };

  // SVG Chart math for Yearly Bar Chart
  const maxChartVal = Math.max(
    1,
    ...monthlyRows.map((r) => Math.max(r.collected, r.totalExpenses, r.toBeCollected))
  );
  const yStep = Math.ceil(maxChartVal / 4 / 1000) * 1000 || Math.ceil(maxChartVal / 4) || 1000;
  const chartCeiling = yStep * 4;
  const chartTicks = [chartCeiling, yStep * 3, yStep * 2, yStep, 0];

  // SVG Donut math for Service Revenue Mix
  const serviceTotal = serviceBreakdown.reduce((s, x) => s + x.amount, 0);
  const donutRadius = 42;
  const donutCirc = 2 * Math.PI * donutRadius;
  let cumulativeStroke = 0;
  const donutSegments = serviceBreakdown.map((item) => {
    const frac = serviceTotal > 0 ? item.amount / serviceTotal : 0;
    const dash = frac * donutCirc;
    const offset = -cumulativeStroke;
    cumulativeStroke += dash;
    return {
      ...item,
      strokeColor: `rgb(${item.color[0]}, ${item.color[1]}, ${item.color[2]})`,
      dashArray: `${dash} ${donutCirc}`,
      dashOffset: offset,
    };
  });

  const hoveredRow = hoveredMonthIdx !== null ? monthlyRows[hoveredMonthIdx] : null;

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2.5">
            <TrendingUp className="w-5 h-5 text-blue-600 shrink-0" />
            <h1 className="text-xl font-bold text-slate-900 tracking-tight">
              Reports &amp; Analytics
            </h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            <span>{periodLabel}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>{activeClients.length} active {term.plural.toLowerCase()}</span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>Realized collections, expenses, and partner payouts</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Segmented Report Period Toggle */}
          <div
            role="tablist"
            aria-label="Report Period Type"
            className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200"
          >
            <button
              type="button"
              role="tab"
              aria-selected={reportMode === 'monthly'}
              onClick={() => setReportMode('monthly')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                reportMode === 'monthly'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Monthly
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={reportMode === 'yearly'}
              onClick={() => setReportMode('yearly')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                reportMode === 'yearly'
                  ? 'bg-white text-slate-900 shadow-xs font-semibold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yearly
            </button>
          </div>

          {reportMode === 'yearly' ? (
            <select
              aria-label="Select Report Year"
              value={selectedYear}
              onChange={(e) => {
                const yr = Number(e.target.value);
                setSelectedYear(yr);
              }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {availableYears.map((yr) => (
                <option key={yr} value={yr}>
                  Year {yr}
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Select Report Month"
              value={selectedMonth}
              onChange={(e) => {
                const m = e.target.value;
                setSelectedMonth(m);
                setSelectedYear(getYearFromMonthString(m));
              }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {yearMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={() => handleDownloadReportPdf()}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 hover:bg-slate-800 rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download {reportMode === 'yearly' ? 'Yearly' : 'Monthly'} PDF</span>
          </button>
        </div>
      </div>

      {downloadNotice && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex items-center justify-between">
          <span>{downloadNotice}</span>
          <button
            type="button"
            onClick={() => setDownloadNotice(null)}
            className="text-emerald-700 hover:underline text-xs"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Primary 4-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">
            Total to Collect
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
            {formatCurrency(totals.toBeCollected, currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
            Current billed: {formatCurrency(totals.currentBilled, currency)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">
            Collected Revenue
          </div>
          <div className="text-2xl font-bold text-emerald-700 font-mono tabular-nums mt-1.5">
            {formatCurrency(totals.collected, currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1.5">
            <span>Collection rate: </span>
            <span className="font-mono font-semibold text-slate-800 tabular-nums">
              {totals.collectionRate}%
            </span>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">
            Total Expenses
          </div>
          <div className="text-2xl font-bold text-rose-600 font-mono tabular-nums mt-1.5">
            {formatCurrency(totals.totalExpenses, currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
            Direct {formatCurrency(totals.directExpenses, currency)} · Partners{' '}
            {formatCurrency(totals.partnerPayouts, currency)}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5">
          <div className="text-xs font-medium text-slate-500">
            {totals.netBalance >= 0 ? 'Net Profit' : 'Net Deficit'}
          </div>
          <div
            className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${
              totals.netBalance >= 0 ? 'text-blue-700' : 'text-rose-600'
            }`}
          >
            {formatCurrency(totals.netBalance, currency)}
          </div>
          <div className="text-[11px] text-slate-500 mt-1.5">
            <span>Margin: </span>
            <span className="font-mono font-semibold text-slate-800 tabular-nums">
              {totals.profitMargin}%
            </span>
            <span className="mx-1.5" aria-hidden="true">·</span>
            <span>Dues: </span>
            <span className="font-mono font-semibold text-rose-600 tabular-nums">
              {formatCurrency(totals.dues, currency)}
            </span>
          </div>
        </div>
      </div>

      {/* Yearly Chart OR Monthly Status & Payment Methods */}
      {reportMode === 'yearly' ? (
        <div className="bg-white rounded-xl border border-slate-200 p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Monthly Revenue vs Expenses ({selectedYear})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Hover any month to inspect collected revenue, expenses, partner payouts, and net balance
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-600" />
                <span>Collected</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-rose-600" />
                <span>Expenses</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-3 h-0.5 bg-slate-900" />
                <span>Net Balance</span>
              </span>
            </div>
          </div>

          <div className="relative w-full overflow-x-auto">
            <svg viewBox="0 0 760 250" className="w-full min-w-[540px] h-60">
              {/* Y-Axis Gridlines */}
              {chartTicks.map((tick) => {
                const y = 210 - (tick / chartCeiling) * 180;
                return (
                  <g key={tick}>
                    <line
                      x1="56"
                      y1={y}
                      x2="744"
                      y2={y}
                      stroke="#e2e8f0"
                      strokeDasharray={tick === 0 ? undefined : '4 4'}
                    />
                    <text
                      x="48"
                      y={y + 4}
                      textAnchor="end"
                      className="text-[10px] fill-slate-500 font-mono"
                    >
                      {tick >= 1000 ? `${Math.round(tick / 1000)}k` : tick}
                    </text>
                  </g>
                );
              })}

              {/* Bars per Month */}
              {monthlyRows.map((row, idx) => {
                const groupW = (744 - 56) / 12;
                const cx = 56 + idx * groupW + groupW / 2;
                const barW = 14;
                const colH = (row.collected / chartCeiling) * 180;
                const expH = (row.totalExpenses / chartCeiling) * 180;
                const isHovered = hoveredMonthIdx === idx;
                return (
                  <g
                    key={row.month}
                    onMouseEnter={() => setHoveredMonthIdx(idx)}
                    onMouseLeave={() => setHoveredMonthIdx(null)}
                    onClick={() => {
                      setSelectedMonth(row.month);
                      setReportMode('monthly');
                    }}
                    className="cursor-pointer"
                  >
                    <rect
                      x={cx - groupW / 2}
                      y={24}
                      width={groupW}
                      height={190}
                      fill={isHovered ? '#f1f5f9' : 'transparent'}
                      rx="6"
                    />
                    {colH > 0 && (
                      <rect
                        x={cx - barW - 1}
                        y={210 - colH}
                        width={barW}
                        height={colH}
                        fill="#2563eb"
                        rx="2"
                      />
                    )}
                    {expH > 0 && (
                      <rect
                        x={cx + 1}
                        y={210 - expH}
                        width={barW}
                        height={expH}
                        fill="#dc2626"
                        rx="2"
                      />
                    )}
                    <text
                      x={cx}
                      y={230}
                      textAnchor="middle"
                      className={`text-[11px] font-medium ${
                        isHovered ? 'fill-slate-900 font-bold' : 'fill-slate-500'
                      }`}
                    >
                      {row.shortMonth}
                    </text>
                  </g>
                );
              })}

              {/* Net Balance Line */}
              <polyline
                fill="none"
                stroke="#0f172a"
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
                points={monthlyRows
                  .map((row, idx) => {
                    const groupW = (744 - 56) / 12;
                    const cx = 56 + idx * groupW + groupW / 2;
                    const clamped = Math.max(0, row.netBalance);
                    const y = 210 - (clamped / chartCeiling) * 180;
                    return `${cx},${y}`;
                  })
                  .join(' ')}
              />
            </svg>

            {hoveredRow && (
              <div className="mt-2 px-3.5 py-2.5 rounded-lg bg-slate-50 border border-slate-200 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-bold text-slate-900">{hoveredRow.month}</span>
                <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-[11px]">
                  <span className="text-slate-600">
                    Billed: <strong className="text-slate-900">{formatCurrency(hoveredRow.toBeCollected, currency)}</strong>
                  </span>
                  <span className="text-emerald-700">
                    Collected: <strong>{formatCurrency(hoveredRow.collected, currency)}</strong>
                  </span>
                  <span className="text-rose-600">
                    Expenses: <strong>{formatCurrency(hoveredRow.totalExpenses, currency)}</strong>
                  </span>
                  <span className={hoveredRow.netBalance >= 0 ? 'text-blue-700' : 'text-rose-600'}>
                    Net: <strong>{formatCurrency(hoveredRow.netBalance, currency)}</strong>
                  </span>
                  <span className="text-slate-600">
                    Recovery: <strong>{hoveredRow.collectionRate}%</strong>
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
          {/* Payment Status Distribution */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {term.singular} Payment Status ({selectedMonth})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {totals.paidClients} paid · {totals.partialClients} partial · {totals.unpaidClients} unpaid
              </p>
            </div>

            {(() => {
              const totalCount = Math.max(
                1,
                totals.paidClients + totals.partialClients + totals.unpaidClients
              );
              return (
                <div className="space-y-3">
                  <div className="w-full h-3.5 rounded-md bg-slate-100 overflow-hidden flex">
                    {totals.paidClients > 0 && (
                      <div
                        className="bg-emerald-600 h-full"
                        style={{ width: `${(totals.paidClients / totalCount) * 100}%` }}
                      />
                    )}
                    {totals.partialClients > 0 && (
                      <div
                        className="bg-amber-500 h-full"
                        style={{ width: `${(totals.partialClients / totalCount) * 100}%` }}
                      />
                    )}
                    {totals.unpaidClients > 0 && (
                      <div
                        className="bg-rose-600 h-full"
                        style={{ width: `${(totals.unpaidClients / totalCount) * 100}%` }}
                      />
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3 text-xs">
                    <div>
                      <div className="text-slate-500">Paid</div>
                      <div className="font-mono font-bold text-emerald-700 text-base tabular-nums">
                        {totals.paidClients}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Partially Paid</div>
                      <div className="font-mono font-bold text-amber-700 text-base tabular-nums">
                        {totals.partialClients}
                      </div>
                    </div>
                    <div>
                      <div className="text-slate-500">Unpaid</div>
                      <div className="font-mono font-bold text-rose-600 text-base tabular-nums">
                        {totals.unpaidClients}
                      </div>
                    </div>
                  </div>
                </div>
              );
            })()}
          </div>

          {/* Payment Methods Breakdown */}
          <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Payment Methods ({selectedMonth})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Realized inflows grouped by recorded payment method
              </p>
            </div>

            {paymentMethodBreakdown.length === 0 ? (
              <div className="py-6 text-xs text-slate-400">
                No payment transactions recorded for {selectedMonth}.
              </div>
            ) : (
              <div className="space-y-2.5">
                {paymentMethodBreakdown.map((pm) => (
                  <div key={pm.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{pm.label}</span>
                      <span className="font-mono tabular-nums text-slate-900 font-semibold">
                        {formatCurrency(pm.amount, currency)} · {pm.percent}%
                      </span>
                    </div>
                    <div className="w-full h-2 rounded-sm bg-slate-100 overflow-hidden">
                      <div
                        className="h-full rounded-sm"
                        style={{
                          width: `${pm.percent}%`,
                          backgroundColor: `rgb(${pm.color[0]}, ${pm.color[1]}, ${pm.color[2]})`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Two-Column Analytics Row: Service Revenue Mix + Expense Categories */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-stretch">
        {/* Service Revenue Mix */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Service Revenue Breakdown ({periodLabel})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Distribution of billed Software, WhatsApp, and Chatbot charges
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-center gap-6">
            <svg viewBox="0 0 110 110" className="w-28 h-28 shrink-0">
              <circle
                cx="55"
                cy="55"
                r={donutRadius}
                fill="none"
                stroke="#f1f5f9"
                strokeWidth="14"
              />
              {donutSegments.map(
                (seg) =>
                  seg.amount > 0 && (
                    <circle
                      key={seg.label}
                      cx="55"
                      cy="55"
                      r={donutRadius}
                      fill="none"
                      stroke={seg.strokeColor}
                      strokeWidth="14"
                      strokeDasharray={seg.dashArray}
                      strokeDashoffset={seg.dashOffset}
                      transform="rotate(-90 55 55)"
                    />
                  )
              )}
              <text
                x="55"
                y="53"
                textAnchor="middle"
                className="text-[10px] fill-slate-500 font-medium"
              >
                Current
              </text>
              <text
                x="55"
                y="65"
                textAnchor="middle"
                className="text-[9px] fill-slate-900 font-bold font-mono"
              >
                {serviceTotal >= 1000
                  ? `${Math.round(serviceTotal / 1000)}k`
                  : serviceTotal}
              </text>
            </svg>

            <div className="flex-1 w-full space-y-2.5 text-xs">
              {serviceBreakdown.map((item) => (
                <div
                  key={item.label}
                  className="flex items-center justify-between gap-3 py-1 border-b border-slate-100 last:border-b-0"
                >
                  <span className="inline-flex items-center gap-2 text-slate-700 font-medium">
                    <span
                      className="w-2.5 h-2.5 rounded-xs shrink-0"
                      style={{
                        backgroundColor: `rgb(${item.color[0]}, ${item.color[1]}, ${item.color[2]})`,
                      }}
                    />
                    <span>{item.label}</span>
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900">
                    {formatCurrency(item.amount, currency)} · {item.percent}%
                  </span>
                </div>
              ))}
              {totals.previousDues > 0 && (
                <div className="pt-1 text-[11px] text-slate-500 flex items-center justify-between">
                  <span>Carried Previous Dues</span>
                  <span className="font-mono tabular-nums font-medium text-rose-600">
                    {formatCurrency(totals.previousDues, currency)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Expense & Partner Payouts Breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Expense &amp; Partner Payout Categories ({periodLabel})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Realized payouts across operating expense categories
            </p>
          </div>

          {expenseBreakdown.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400">
              No realized expenses or partner payouts recorded for {periodLabel}.
            </div>
          ) : (
            <div className="space-y-3">
              {expenseBreakdown.map((item) => (
                <div key={item.label} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-medium text-slate-700">{item.label}</span>
                    <span className="font-mono tabular-nums font-semibold text-slate-900">
                      {formatCurrency(item.amount, currency)} · {item.percent}%
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-sm bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-sm"
                      style={{
                        width: `${item.percent}%`,
                        backgroundColor: `rgb(${item.color[0]}, ${item.color[1]}, ${item.color[2]})`,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Detailed Report Table: Yearly 12-Month Table OR Monthly Client Table */}
      {reportMode === 'yearly' ? (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {selectedYear} Monthly Breakdown
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Click a month row to view its detailed monthly breakdown or download its PDF
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Month</th>
                  <th className="py-2.5 px-3 text-right">To Collect</th>
                  <th className="py-2.5 px-3 text-right">Collected</th>
                  <th className="py-2.5 px-3 text-right">Direct Exp.</th>
                  <th className="py-2.5 px-3 text-right">Partner Pay</th>
                  <th className="py-2.5 px-3 text-right">Dues</th>
                  <th className="py-2.5 px-3 text-right">Net Balance</th>
                  <th className="py-2.5 px-3 text-right">Recovery</th>
                  <th className="py-2.5 px-4 text-right">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {monthlyRows.map((row) => (
                  <tr
                    key={row.month}
                    onClick={() => {
                      setSelectedMonth(row.month);
                      setReportMode('monthly');
                    }}
                    className="hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {row.month}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-800">
                      {formatCurrency(row.toBeCollected, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                      {formatCurrency(row.collected, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {formatCurrency(row.directExpenses, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-blue-700">
                      {formatCurrency(row.partnerPayouts, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-rose-600">
                      {row.dues > 0 ? formatCurrency(row.dues, currency) : '—'}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-mono tabular-nums font-semibold ${
                        row.netBalance >= 0 ? 'text-slate-900' : 'text-rose-600'
                      }`}
                    >
                      {formatCurrency(row.netBalance, currency)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-600">
                      {row.collectionRate}%
                    </td>
                    <td
                      className="py-2.5 px-4 text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => handleDownloadReportPdf('monthly', row.month)}
                        title={`Download ${row.month} PDF report`}
                        className="p-1.5 text-slate-500 hover:text-blue-700 hover:bg-blue-50 rounded-md transition-colors inline-flex items-center"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-slate-50 border-t border-slate-300 font-bold text-slate-900">
                  <td className="py-3 px-4">Total ({selectedYear})</td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {formatCurrency(totals.toBeCollected, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700">
                    {formatCurrency(totals.collected, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-700">
                    {formatCurrency(totals.directExpenses, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-blue-700">
                    {formatCurrency(totals.partnerPayouts, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums text-rose-600">
                    {formatCurrency(totals.dues, currency)}
                  </td>
                  <td
                    className={`py-3 px-3 text-right font-mono tabular-nums ${
                      totals.netBalance >= 0 ? 'text-blue-700' : 'text-rose-600'
                    }`}
                  >
                    {formatCurrency(totals.netBalance, currency)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono tabular-nums">
                    {totals.collectionRate}%
                  </td>
                  <td className="py-3 px-4" />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                {term.singular} Report ({selectedMonth})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {filteredClientRows.length} of {clientRows.length} active {term.plural.toLowerCase()}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={clientSearch}
                  onChange={(e) => setClientSearch(e.target.value)}
                  placeholder={`Search ${term.singular.toLowerCase()}...`}
                  className="pl-8 pr-3 py-1.5 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-none w-48"
                />
              </div>

              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg border border-slate-200">
                {(['all', 'Paid', 'Partially Paid', 'Unpaid'] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setClientStatusFilter(st)}
                      className={`px-2.5 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                        clientStatusFilter === st
                          ? 'bg-white text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st === 'all' ? 'All' : st === 'Partially Paid' ? 'Partial' : st}
                    </button>
                  )
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">{term.singular}</th>
                  <th className="py-2.5 px-3 text-right">Software</th>
                  <th className="py-2.5 px-3 text-right">WhatsApp</th>
                  <th className="py-2.5 px-3 text-right">Chatbot</th>
                  <th className="py-2.5 px-3 text-right">Prev. Dues</th>
                  <th className="py-2.5 px-3 text-right">Total Due</th>
                  <th className="py-2.5 px-3 text-right">Collected</th>
                  <th className="py-2.5 px-3 text-right">Balance</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredClientRows.length === 0 ? (
                  <tr>
                    <td
                      colSpan={9}
                      className="py-10 text-center text-xs text-slate-400"
                    >
                      No {term.plural.toLowerCase()} matched the current filter.
                    </td>
                  </tr>
                ) : (
                  filteredClientRows.map((row) => (
                    <tr
                      key={row.id}
                      className="hover:bg-slate-50 transition-colors"
                    >
                      <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatCurrency(row.softwareCharges, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatCurrency(row.whatsappCharges, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-700">
                        {formatCurrency(row.chatbotCharges, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        {row.previousDues > 0
                          ? formatCurrency(row.previousDues, currency)
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {formatCurrency(row.totalAmount, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-emerald-700">
                        {formatCurrency(row.amountPaid, currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-rose-600">
                        {row.remainingDues > 0
                          ? formatCurrency(row.remainingDues, currency)
                          : '—'}
                      </td>
                      <td
                        className={`py-2.5 px-4 text-right font-semibold whitespace-nowrap ${
                          row.status === 'Paid'
                            ? 'text-emerald-700'
                            : row.status === 'Partially Paid'
                            ? 'text-amber-700'
                            : 'text-rose-600'
                        }`}
                      >
                        {row.status}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Partner Payouts Summary */}
      {partnerRows.length > 0 && (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h2 className="text-sm font-bold text-slate-900">
              Partner Payouts ({periodLabel})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-2.5 px-4">Partner</th>
                  <th className="py-2.5 px-4">Status</th>
                  <th className="py-2.5 px-4 text-right">Disbursed</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {partnerRows.map((pr) => (
                  <tr key={pr.name} className="hover:bg-slate-50">
                    <td className="py-2.5 px-4 font-semibold text-slate-900">
                      {pr.name}
                    </td>
                    <td className="py-2.5 px-4 text-slate-600">
                      {pr.statusLabel}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-semibold text-blue-700">
                      {formatCurrency(pr.payoutAmount, currency)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
