import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileText,
  History,
  Plus,
  Printer,
  QrCode,
  Repeat,
  RotateCcw,
  Search,
  Trash2,
  UploadCloud,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  AVAILABLE_MONTHS,
  CATEGORY_MAP,
  CategoryTerminology,
  formatCurrency,
  getIssueDateForMonth,
  getOrComputeMonthlyRecord,
  isPaymentAfterDueDate,
} from '../data/initialData';
import { compressImageDataUrl } from '../firebase';
import {
  AccountItem,
  ActiveNavTab,
  ClientEntity,
  CompanyProfile,
  DeletedHistoryItem,
  ExpenseCategory,
  ExpenseItem,
  InvoiceTheme,
  PartnerItem,
  PaymentQrCodeItem,
  PaymentTransaction,
  SoftwareCategory,
} from '../types';
import {
  downloadAllPartnersReportPdf,
  downloadPartnerReportPdf,
} from '../utils/partnerReportPdf';
import { downloadFinancialReportPdf } from '../utils/financialReportPdf';
import { downloadSchoolReportPdf } from '../utils/schoolReportPdf';
import { resolveActiveLogoUrl } from '../utils/usePWAInstall';
import { RevenueExpenseChart } from './RevenueExpenseChart';

interface FinanceAndSettingsViewsProps {
  activeTab: ActiveNavTab;
  setActiveTab: (tab: ActiveNavTab) => void;
  company: CompanyProfile;
  term: CategoryTerminology;
  clients: ClientEntity[];
  expenses: ExpenseItem[];
  partners: PartnerItem[];
  accounts?: AccountItem[];
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
  monthlyRevenue: number;
  monthlyExpenses: number;
  totalCollected: number;
  totalOutstandingDues: number;
  onAddExpense: (expense: ExpenseItem) => void;
  onAddExpenses?: (expenses: ExpenseItem[]) => void;
  onUpdateExpense?: (expense: ExpenseItem) => void;
  onDeleteExpense: (id: string) => void;
  onAddPartner: (partner: PartnerItem) => void;
  onTogglePartnerPaid: (partnerId: string, month: string) => void;
  onUpdatePartnerPayment?: (
    partnerId: string,
    month: string,
    amountPaidInput: number,
    options?: {
      mode?: 'add' | 'set';
      method?: PaymentTransaction['method'];
      note?: string;
      paymentFromAccountId?: string;
      paymentFromAccountName?: string;
      bankName?: string;
    }
  ) => void;
  onDeletePartner: (partnerId: string) => void;
  onToggleClientEnabled: (clientId: string) => void;
  onDeleteClient: (clientId: string) => void;
  onUpdateCompany: (updated: CompanyProfile) => void;
  deletedHistory?: DeletedHistoryItem[];
  onRestoreDeletedItem?: (historyId: string) => void;
  onClearDeletedItem?: (historyId: string) => void;
  onRestoreOrphanPartner?: (partner: PartnerItem) => void;
}

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Office Expenses',
  'Salaries',
  'Marketing',
  'Internet',
  'Partner Payout',
  'Other Expenses',
];

const SOFTWARE_CATEGORIES: SoftwareCategory[] = [
  'School Management',
  'Store Management',
  'Hospital Management',
  'Restaurant Management',
  'Other',
];

export const FinanceAndSettingsViews: React.FC<
  FinanceAndSettingsViewsProps
> = ({
  activeTab,
  setActiveTab,
  company,
  term,
  clients,
  expenses,
  partners,
  accounts = [],
  selectedMonth,
  setSelectedMonth,
  monthlyRevenue,
  monthlyExpenses,
  totalCollected,
  totalOutstandingDues,
  onAddExpense,
  onAddExpenses,
  onUpdateExpense,
  onDeleteExpense,
  onAddPartner,
  onTogglePartnerPaid,
  onUpdatePartnerPayment,
  onDeletePartner,
  onToggleClientEnabled,
  onDeleteClient,
  onUpdateCompany,
  deletedHistory = [],
  onRestoreDeletedItem,
  onClearDeletedItem,
  onRestoreOrphanPartner,
}) => {
  const currency = company.currency || 'Rs.';
  const activeAccounts = accounts.filter((a) => a.isActive !== false);

  // Confirmation & Undo History Modal States
  const [expenseToDelete, setExpenseToDelete] = useState<ExpenseItem | null>(null);
  const [partnerToDelete, setPartnerToDelete] = useState<PartnerItem | null>(null);
  const [partnerPaymentToClear, setPartnerPaymentToClear] = useState<{
    partner: PartnerItem;
    month: string;
    amountPaid: number;
    txCount: number;
  } | null>(null);
  const [qrToDeleteIndex, setQrToDeleteIndex] = useState<number | null>(null);
  const [showUndoHistoryModal, setShowUndoHistoryModal] = useState(false);

  const renderUndoHistoryModal = () => {
    if (!showUndoHistoryModal) return null;
    return (
      <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 shadow-2xl space-y-4 max-h-[88vh] flex flex-col">
          <div className="flex items-start justify-between pb-3 border-b border-slate-100 shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                <History className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Recently Deleted &amp; Undo History
                </h3>
                <p className="text-xs text-slate-500">
                  Restore deleted partners, cleared partner payments, or removed expenses in 1 click.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowUndoHistoryModal(false)}
              className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto space-y-2.5 pr-1">
            {deletedHistory.length === 0 ? (
              <div className="py-10 text-center space-y-2">
                <CheckCircle2 className="w-9 h-9 text-emerald-500 mx-auto" />
                <p className="text-sm font-semibold text-slate-800">
                  No recently deleted items
                </p>
                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                  Any partner, partner payment record, expense, or client deleted from now on is saved here so you can undo mistakes anytime.
                </p>
              </div>
            ) : (
              deletedHistory.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                          item.type === 'partner' || item.type === 'partner_payment'
                            ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                            : item.type === 'client_payment'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : item.type === 'expense'
                            ? 'bg-amber-50 text-amber-700 border-amber-200'
                            : 'bg-slate-100 text-slate-700 border-slate-200'
                        }`}
                      >
                        {item.type === 'partner'
                          ? 'Partner'
                          : item.type === 'partner_payment'
                          ? 'Partner Payment'
                          : item.type === 'client_payment'
                          ? `${term.singular} Payment`
                          : item.type === 'expense'
                          ? 'Expense'
                          : item.type === 'monthly_reset'
                          ? 'Monthly Reset'
                          : term.singular}
                      </span>
                      <span className="text-xs font-bold text-slate-900 truncate">
                        {item.title}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-1">
                      {item.subtitle}
                    </p>
                    <p className="text-[10px] text-slate-400 mt-0.5 font-mono">
                      Deleted: {new Date(item.deletedAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {onRestoreDeletedItem && (
                      <button
                        type="button"
                        onClick={() => {
                          onRestoreDeletedItem(item.id);
                          if (deletedHistory.length <= 1) {
                            setShowUndoHistoryModal(false);
                          }
                        }}
                        className="px-3 py-1.5 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5 shadow-xs transition-colors"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Undo / Restore</span>
                      </button>
                    )}
                    {onClearDeletedItem && (
                      <button
                        type="button"
                        onClick={() => onClearDeletedItem(item.id)}
                        title="Dismiss from history"
                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="pt-3 border-t border-slate-100 flex justify-end shrink-0">
            <button
              type="button"
              onClick={() => setShowUndoHistoryModal(false)}
              className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  };

  // 9. Expense Form State — starts clean
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expCategory, setExpCategory] =
    useState<ExpenseCategory>('Office Expenses');
  const [expPartnerId, setExpPartnerId] = useState<string>('');
  const [expStatus, setExpStatus] = useState<'Paid' | 'Partially Paid' | 'Unpaid'>('Unpaid');
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [paymentExpenseModal, setPaymentExpenseModal] = useState<ExpenseItem | null>(null);
  const [expensePaymentInput, setExpensePaymentInput] = useState('');
  const [expDate, setExpDate] = useState(() =>
    getIssueDateForMonth(selectedMonth)
  );

  useEffect(() => {
    setExpDate((prev) => getIssueDateForMonth(selectedMonth, prev));
  }, [selectedMonth]);

  // 10. Partner Form State — starts clean
  const [partnerName, setPartnerName] = useState('');
  const [partnerPhone, setPartnerPhone] = useState('');
  const [partnerMonthlyPayment, setPartnerMonthlyPayment] = useState('');
  const [detailPartnerModal, setDetailPartnerModal] = useState<PartnerItem | null>(null);
  const [paymentPartnerModal, setPaymentPartnerModal] = useState<{
    partner: PartnerItem;
    totalPayout: number;
    currentPaid: number;
  } | null>(null);
  const [partnerPaymentInput, setPartnerPaymentInput] = useState<string>('');
  const [partnerPaymentMethod, setPartnerPaymentMethod] =
    useState<PaymentTransaction['method']>('Bank Transfer');
  const [partnerPaymentNote, setPartnerPaymentNote] = useState<string>('');
  const [partnerPaymentAccount, setPartnerPaymentAccount] = useState<string>(
    () =>
      activeAccounts.length > 0 ? activeAccounts[0].accountName : ''
  );

  useEffect(() => {
    if (
      activeAccounts.length > 0 &&
      !activeAccounts.some((a) => a.accountName === partnerPaymentAccount)
    ) {
      setPartnerPaymentAccount(activeAccounts[0].accountName);
    }
  }, [activeAccounts, partnerPaymentAccount]);

  // 11. Finance Report Filter State
  const [reportScope, setReportScope] = useState<
    'Current Month' | 'Specific Month' | 'Year' | 'Custom Date Range'
  >('Current Month');
  const [customStartDate, setCustomStartDate] = useState('2026-05-01');
  const [customEndDate, setCustomEndDate] = useState('2026-05-31');

  // 12. Enable / Disable Search State
  const [enableSearch, setEnableSearch] = useState('');
  const [clientToDelete, setClientToDelete] = useState<ClientEntity | null>(
    null
  );

  // Settings State
  const [compName, setCompName] = useState(company.name);
  const [compOwnerName, setCompOwnerName] = useState(company.ownerName || '');
  const [compTagline, setCompTagline] = useState(company.tagline);
  const [compPhone, setCompPhone] = useState(company.phone);
  const [compEmail, setCompEmail] = useState(company.email);
  const [compWebsite, setCompWebsite] = useState(company.website);
  const [compCategory, setCompCategory] = useState<SoftwareCategory>(
    company.category
  );
  const [compCustomSingular, setCompCustomSingular] = useState(
    company.customSingular || 'Client'
  );
  const [compLogo, setCompLogo] = useState<string | undefined>(
    company.logoDataUrl
  );
  const [compQrCode, setCompQrCode] = useState<string | undefined>(
    company.qrCodeDataUrl
  );
  const [compQrCodes, setCompQrCodes] = useState<PaymentQrCodeItem[]>(() => {
    if (company.qrCodes && company.qrCodes.length > 0) {
      return company.qrCodes;
    }
    if (company.qrCodeDataUrl) {
      return [
        {
          id: 'qr-1',
          label: company.qrLabel || 'Primary Bank / Account',
          bankName: company.qrLabel || 'Primary Bank',
          dataUrl: company.qrCodeDataUrl,
        },
      ];
    }
    return [];
  });
  const [compShowQr, setCompShowQr] = useState<boolean>(
    company.showQrCode !== false
  );
  const [compQrLabel, setCompQrLabel] = useState<string>(
    company.qrLabel || 'Scan to Pay'
  );
  const [compDefaultIssueDate, setCompDefaultIssueDate] = useState<string>(
    company.defaultIssueDate || ''
  );
  const [compDefaultDueDate, setCompDefaultDueDate] = useState<string>(
    company.defaultDueDate || ''
  );
  const [compHeaderTitle, setCompHeaderTitle] = useState<string>(
    company.invoiceHeaderTitle || 'INVOICE'
  );
  const [compHeaderNote, setCompHeaderNote] = useState<string>(
    company.invoiceHeaderNote ||
      'Official Monthly Software & Communication Billing Statement'
  );
  const [compDefaultInvoiceNote, setCompDefaultInvoiceNote] = useState<string>(
    company.defaultInvoiceNote || ''
  );
  const [compFooterThankYou, setCompFooterThankYou] = useState<string>(
    company.invoiceFooterThankYou || 'Thank you for your business & trust!'
  );
  const [compFooterTerms, setCompFooterTerms] = useState<string>(
    company.invoiceFooterTerms ||
      'Please remit payment by the due date via Bank Transfer or scan the QR code to pay online.'
  );
  const [compInvoiceTheme, setCompInvoiceTheme] = useState<InvoiceTheme>(
    company.invoiceTheme || 'royal-blue'
  );
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Sync settings form state whenever company profile updates from Firestore or Invoice Editor
  useEffect(() => {
    setCompName(company.name);
    setCompOwnerName(company.ownerName || '');
    setCompTagline(company.tagline);
    setCompPhone(company.phone);
    setCompEmail(company.email);
    setCompWebsite(company.website);
    setCompCategory(company.category);
    setCompLogo(company.logoDataUrl);
    setCompQrCode(company.qrCodeDataUrl);
    if (company.qrCodes && company.qrCodes.length > 0) {
      setCompQrCodes(company.qrCodes);
    } else if (company.qrCodeDataUrl) {
      setCompQrCodes([
        {
          id: 'qr-1',
          label: company.qrLabel || 'Primary Bank / Account',
          bankName: company.qrLabel || 'Primary Bank',
          dataUrl: company.qrCodeDataUrl,
        },
      ]);
    }
    setCompShowQr(company.showQrCode !== false);
    setCompQrLabel(company.qrLabel || 'Scan to Pay');
    setCompDefaultIssueDate(company.defaultIssueDate || '');
    setCompDefaultDueDate(company.defaultDueDate || '');
    setCompHeaderTitle(company.invoiceHeaderTitle || 'INVOICE');
    setCompHeaderNote(
      company.invoiceHeaderNote ||
        'Official Monthly Software & Communication Billing Statement'
    );
    setCompDefaultInvoiceNote(company.defaultInvoiceNote || '');
    setCompFooterThankYou(
      company.invoiceFooterThankYou || 'Thank you for your business & trust!'
    );
    setCompFooterTerms(
      company.invoiceFooterTerms ||
        'Please remit payment by the due date via Bank Transfer or scan the QR code to pay online.'
    );
    setCompInvoiceTheme(company.invoiceTheme || 'royal-blue');
  }, [company]);

  const monthExpensesList = expenses.filter((e) => e.month === selectedMonth);

  const computePartnerPayoutForMonth = (p: PartnerItem, month: string) => {
    const isAbdulSattar =
      p.id === 'part-abdul-sattar' ||
      p.name.trim().toUpperCase().includes('ABDUL SATTAR') ||
      partners.length === 1;
    const schoolsCut = clients
      .filter((c) => c.enabled)
      .map((c) => {
        const r = getOrComputeMonthlyRecord(c, month);
        const explicitPartnerId = r.partnerId || c.partnerId;
        const isExplicitlyThis =
          explicitPartnerId === p.id ||
          (r.partnerName || c.partnerName || '').trim().toUpperCase() ===
            p.name.trim().toUpperCase();
        const isExplicitlyOther =
          Boolean(explicitPartnerId && explicitPartnerId !== p.id) &&
          partners.some((other) => other.id === explicitPartnerId);
        if (
          (!isExplicitlyThis && !(isAbdulSattar && !isExplicitlyOther)) ||
          r.partnerPaymentEnabled === false
        ) {
          return 0;
        }
        return Math.max(0, Number(r.partnerTotalPayment ?? 0) || 0);
      })
      .reduce((sum, val) => sum + val, 0);
    return schoolsCut > 0 ? schoolsCut : p.monthlyPayment;
  };

  const partnerPayoutsTotal = partners.reduce((sum, p) => {
    const monthRec = p.paidMonths[selectedMonth];
    const fullPayout = computePartnerPayoutForMonth(p, selectedMonth);
    if (monthRec?.amountPaid !== undefined && Number(monthRec.amountPaid) > 0) {
      return sum + Number(monthRec.amountPaid);
    }
    if (monthRec?.paid) {
      return sum + fullPayout;
    }
    return sum;
  }, 0);

  const totalAmountToBeCollected = clients
    .filter((c) => c.enabled)
    .reduce(
      (sum, c) => sum + getOrComputeMonthlyRecord(c, selectedMonth).totalAmount,
      0
    );

  const totalAllPartnersCut =
    partners.length > 0
      ? partners.reduce(
          (sum, p) => sum + computePartnerPayoutForMonth(p, selectedMonth),
          0
        )
      : clients
          .filter((c) => c.enabled)
          .reduce((sum, c) => {
            const r = getOrComputeMonthlyRecord(c, selectedMonth);
            if (r.partnerPaymentEnabled === false) return sum;
            return sum + Math.max(0, Number(r.partnerTotalPayment ?? 0) || 0);
          }, 0);

  // 9. EXPENSES VIEW (Matches Screen 9)
  if (activeTab === 'expenses') {
    const netBalance = monthlyRevenue - monthlyExpenses;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Expenses</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Track salaries, office expenses, marketing, internet, and partner payouts for{' '}
              <strong>{selectedMonth}</strong>
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowUndoHistoryModal(true)}
              className={`px-3 py-2 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 transition-colors ${
                deletedHistory.length > 0
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo / Deleted ({deletedHistory.length})</span>
            </button>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white"
            >
              {AVAILABLE_MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Add Expense Form */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6">
            <h2 className="text-base font-bold text-slate-900 mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Plus className={`w-4 h-4 ${editingExpenseId ? 'text-amber-600' : 'text-blue-600'}`} />
                <span>{editingExpenseId ? 'Edit Expense' : 'Add Expense'}</span>
              </div>
              {editingExpenseId && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpenseId(null);
                    setExpDesc('');
                    setExpAmount('');
                    setExpStatus('Unpaid');
                  }}
                  className="text-xs font-medium text-slate-500 hover:text-slate-800 underline"
                >
                  Cancel Edit
                </button>
              )}
            </h2>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const linkedPartner = partners.find(
                  (p) => p.id === expPartnerId
                );
                const descText = expDesc.trim() || 'Office Expense';
                const amtNum = Math.max(0, Number(expAmount) || 0);
                const dateText = expDate.trim() || '15-05-2026';

                if (editingExpenseId) {
                  const targetExp =
                    monthExpensesList.find((e) => e.id === editingExpenseId) ||
                    expenses.find((e) => e.id === editingExpenseId);
                  if (targetExp && onUpdateExpense) {
                    const paidAmt =
                      expStatus === 'Paid'
                        ? amtNum
                        : expStatus === 'Partially Paid'
                        ? Math.min(amtNum, targetExp.amountPaid || Math.round(amtNum / 2))
                        : 0;
                    onUpdateExpense({
                      ...targetExp,
                      description: descText,
                      amount: amtNum,
                      category: expCategory,
                      date: dateText,
                      month: selectedMonth,
                      status: expStatus,
                      isPaid: expStatus === 'Paid',
                      amountPaid: paidAmt,
                      partnerId: linkedPartner?.id,
                      partnerName: linkedPartner?.name,
                    });
                  }
                  setEditingExpenseId(null);
                } else {
                  // Expenses other than partner are strictly for this selected month only
                  const newExp: ExpenseItem = {
                    id: `exp-${Date.now()}`,
                    description: descText,
                    amount: amtNum,
                    category: expCategory,
                    date: dateText,
                    month: selectedMonth,
                    partnerId: linkedPartner?.id,
                    partnerName: linkedPartner?.name,
                    status: expStatus,
                    isPaid: expStatus === 'Paid',
                    amountPaid: expStatus === 'Paid' ? amtNum : 0,
                  };
                  onAddExpense(newExp);
                }

                setExpDesc('');
                setExpAmount('');
                setExpStatus('Unpaid');
              }}
              className="space-y-4 text-xs"
            >
              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Description
                </label>
                <input
                  type="text"
                  required
                  value={expDesc}
                  onChange={(e) => setExpDesc(e.target.value)}
                  placeholder="e.g., Office Rent"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Amount ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    required
                    value={expAmount}
                    onChange={(e) => setExpAmount(e.target.value)}
                    placeholder="20000"
                    className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-600 mb-1">
                    Category
                  </label>
                  <select
                    value={expCategory}
                    onChange={(e) =>
                      setExpCategory(e.target.value as ExpenseCategory)
                    }
                    className="w-full px-3 py-2.5 text-xs rounded-lg border border-slate-200 bg-white focus:border-blue-600 focus:outline-none"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Partner (Optional)
                </label>
                <select
                  value={expPartnerId}
                  onChange={(e) => setExpPartnerId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-slate-200 bg-white focus:border-blue-600 focus:outline-none"
                >
                  <option value="">Select Partner</option>
                  {[...partners]
                    .sort((a, b) => a.name.localeCompare(b.name))
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatCurrency(p.monthlyPayment, currency)})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Payment Status
                </label>
                <select
                  value={expStatus}
                  onChange={(e) =>
                    setExpStatus(
                      e.target.value as 'Paid' | 'Partially Paid' | 'Unpaid'
                    )
                  }
                  className="w-full px-3.5 py-2.5 text-xs rounded-lg border border-slate-200 bg-white focus:border-blue-600 focus:outline-none font-semibold text-slate-800"
                >
                  <option value="Unpaid">Unpaid (Pending payment)</option>
                  <option value="Partially Paid">Partially Paid</option>
                  <option value="Paid">Paid in Full</option>
                </select>
              </div>

              <div>
                <label className="block font-medium text-slate-600 mb-1">
                  Date
                </label>
                <input
                  type="text"
                  value={expDate}
                  onChange={(e) => setExpDate(e.target.value)}
                  placeholder="15-05-2026"
                  className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
                />
              </div>

              {/* Month Scope Indicator */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-600 text-xs flex items-center gap-2">
                <Calendar className="w-4 h-4 text-blue-600 shrink-0" />
                <span>
                  This expense will only apply to <strong>{selectedMonth}</strong> and will not reoccur in other months.
                </span>
              </div>

              <button
                type="submit"
                className={`w-full py-2.5 px-4 text-white font-semibold text-sm rounded-lg transition-colors ${
                  editingExpenseId
                    ? 'bg-amber-600 hover:bg-amber-700'
                    : 'bg-blue-600 hover:bg-blue-700'
                }`}
              >
                {editingExpenseId ? 'Update Expense' : 'Add Expense'}
              </button>
            </form>
          </div>

          {/* Right: Recent Expenses Table + Bottom Formula Bar */}
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-xl border border-slate-200 p-6">
              <h2 className="text-base font-bold text-slate-900 mb-4">
                Recent Expenses ({selectedMonth})
              </h2>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                      <th className="py-3 px-3">Description</th>
                      <th className="py-3 px-3 text-right">Amount</th>
                      <th className="py-3 px-3">Category</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3">Date</th>
                      <th className="py-3 px-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-xs">
                    {monthExpensesList.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-8 text-center text-slate-400"
                        >
                          No expenses logged for {selectedMonth}.
                        </td>
                      </tr>
                    ) : (
                      monthExpensesList.map((exp) => (
                        <tr key={exp.id} className="hover:bg-slate-50/80">
                          <td className="py-3.5 px-3 font-semibold text-slate-900">
                            {exp.description}
                            {exp.partnerName && (
                              <span className="ml-1.5 text-[11px] font-normal text-blue-600">
                                ({exp.partnerName})
                              </span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {formatCurrency(exp.amount, currency)}
                          </td>
                          <td className="py-3.5 px-3 text-slate-600">
                            {exp.category}
                          </td>
                          <td className="py-3.5 px-3">
                            {(() => {
                              const status =
                                exp.status ||
                                (exp.amountPaid !== undefined &&
                                exp.amountPaid >= exp.amount
                                  ? 'Paid'
                                  : exp.amountPaid && exp.amountPaid > 0
                                  ? 'Partially Paid'
                                  : 'Unpaid');
                              const badgeColor =
                                status === 'Paid'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : status === 'Partially Paid'
                                  ? 'bg-amber-50 text-amber-700 border-amber-200'
                                  : 'bg-rose-50 text-rose-700 border-rose-200';
                              const dotColor =
                                status === 'Paid'
                                  ? 'bg-emerald-600'
                                  : status === 'Partially Paid'
                                  ? 'bg-amber-500'
                                  : 'bg-rose-600';
                              return (
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold inline-flex items-center gap-1.5 border ${badgeColor}`}
                                >
                                  <span className={`w-1.5 h-1.5 rounded-full ${dotColor}`} />
                                  <span>{status}</span>
                                  {exp.amountPaid !== undefined && exp.amountPaid > 0 && exp.amountPaid < exp.amount && (
                                    <span className="font-mono text-[10px] ml-1">
                                      ({formatCurrency(exp.amountPaid, currency)})
                                    </span>
                                  )}
                                </span>
                              );
                            })()}
                          </td>
                          <td className="py-3.5 px-3 font-mono text-slate-500">
                            {exp.date}
                          </td>
                          <td className="py-3.5 px-3 text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingExpenseId(exp.id);
                                  setExpDesc(exp.description);
                                  setExpAmount(String(exp.amount));
                                  setExpCategory(exp.category);
                                  setExpStatus(
                                    exp.status ||
                                      (exp.amountPaid !== undefined &&
                                      exp.amountPaid >= exp.amount
                                        ? 'Paid'
                                        : exp.amountPaid && exp.amountPaid > 0
                                        ? 'Partially Paid'
                                        : 'Unpaid')
                                  );
                                  setExpDate(exp.date);
                                  setExpPartnerId(exp.partnerId || '');
                                }}
                                className="p-1.5 text-slate-400 hover:text-blue-600 rounded-lg transition-colors"
                                title="Edit Expense"
                              >
                                <Edit3 className="w-4 h-4" />
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (!onUpdateExpense) return;
                                  onUpdateExpense({
                                    ...exp,
                                    amountPaid: exp.amount,
                                    status: 'Paid',
                                    isPaid: true,
                                  });
                                }}
                                className="px-2.5 py-1 text-[11px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors shadow-2xs"
                                title="Click to instantly mark expense as Paid in Full"
                              >
                                Pay
                              </button>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setPaymentExpenseModal(exp);
                                  setExpensePaymentInput(
                                    String(
                                      Math.max(
                                        0,
                                        exp.amount - (exp.amountPaid || 0)
                                      )
                                    )
                                  );
                                }}
                                className="px-2 py-1 text-[11px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors shadow-2xs"
                                title="Make Partial Payment"
                              >
                                Partial
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpenseToDelete(exp)}
                                className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                                title="Remove Expense"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Bottom Formula Summary Bar (Monthly Revenue - Expenses = Net Balance) */}
            <div className="bg-white rounded-xl border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-4">
              <div>
                <div className="text-xs text-slate-500">Monthly Revenue</div>
                <div className="text-lg font-bold text-emerald-600 font-mono tabular-nums">
                  {formatCurrency(monthlyRevenue, currency)}{' '}
                  <span className="text-xs font-semibold text-slate-400">
                    / {formatCurrency(totalAmountToBeCollected, currency)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Out of {formatCurrency(totalAmountToBeCollected, currency)} total to be collected
                </div>
              </div>
              <div className="text-lg font-bold text-slate-300">−</div>
              <div>
                <div className="text-xs text-slate-500">Monthly Expenses</div>
                <div className="text-lg font-bold text-rose-600 font-mono tabular-nums">
                  {formatCurrency(monthlyExpenses, currency)}{' '}
                  <span className="text-xs font-semibold text-slate-400">
                    / {formatCurrency(totalAllPartnersCut, currency)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">
                  Out of {formatCurrency(totalAllPartnersCut, currency)} total partner payment cut
                </div>
              </div>
              <div className="text-lg font-bold text-slate-300">=</div>
              <div className="bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-2.5">
                <div className="text-xs font-medium text-emerald-700">
                  Net Balance
                </div>
                <div className="text-lg font-bold text-emerald-600 font-mono tabular-nums">
                  {formatCurrency(netBalance, currency)}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Quick Payment / Partial Payment Modal for Expense */}
        {paymentExpenseModal && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs">
            <div className="bg-white rounded-2xl shadow-2xl max-w-md w-full p-6 space-y-4 animate-in fade-in zoom-in-95 duration-200">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Make Expense Payment</h3>
                    <p className="text-xs text-slate-500">{paymentExpenseModal.description}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentExpenseModal(null)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {(() => {
                const totalAmt = paymentExpenseModal.amount;
                const alreadyPaid = paymentExpenseModal.amountPaid || 0;
                const maxPayable = Math.max(0, totalAmt - alreadyPaid);
                const entering = Math.max(0, Number(expensePaymentInput) || 0);
                const remainingDues = Math.max(0, totalAmt - alreadyPaid - entering);

                return (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      if (!onUpdateExpense) return;
                      const payAmt = Math.max(0, Number(expensePaymentInput) || 0);
                      const newTotalPaid = Math.min(totalAmt, alreadyPaid + payAmt);
                      const isFull = newTotalPaid >= totalAmt;
                      const newStatus: 'Paid' | 'Partially Paid' | 'Unpaid' =
                        isFull
                          ? 'Paid'
                          : newTotalPaid > 0
                          ? 'Partially Paid'
                          : 'Unpaid';

                      onUpdateExpense({
                        ...paymentExpenseModal,
                        amountPaid: newTotalPaid,
                        status: newStatus,
                        isPaid: isFull,
                      });
                      setPaymentExpenseModal(null);
                    }}
                    className="space-y-4 text-xs"
                  >
                    <div className="grid grid-cols-3 gap-2">
                      <div className="p-2.5 bg-slate-50 rounded-xl border border-slate-200">
                        <div className="text-slate-500 text-[10px]">Total Amount</div>
                        <div className="text-xs font-bold font-mono text-slate-900 mt-0.5">
                          {formatCurrency(totalAmt, currency)}
                        </div>
                      </div>
                      <div className="p-2.5 bg-emerald-50/50 rounded-xl border border-emerald-200">
                        <div className="text-emerald-700 text-[10px]">Already Paid</div>
                        <div className="text-xs font-bold font-mono text-emerald-800 mt-0.5">
                          {formatCurrency(alreadyPaid, currency)}
                        </div>
                      </div>
                      <div className="p-2.5 bg-rose-50/50 rounded-xl border border-rose-200">
                        <div className="text-rose-700 text-[10px]">Remaining Dues</div>
                        <div className="text-xs font-bold font-mono text-rose-800 mt-0.5">
                          {formatCurrency(remainingDues, currency)}
                        </div>
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="font-medium text-slate-700">
                          Payment Amount ({currency})
                        </label>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setExpensePaymentInput(String(maxPayable))}
                            className="px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 hover:bg-emerald-100 rounded border border-emerald-200"
                          >
                            Full Due ({formatCurrency(maxPayable, currency)})
                          </button>
                          {maxPayable > 0 && (
                            <button
                              type="button"
                              onClick={() => setExpensePaymentInput(String(Math.round(maxPayable / 2)))}
                              className="px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 rounded border border-amber-200"
                            >
                              50% ({formatCurrency(Math.round(maxPayable / 2), currency)})
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="number"
                        min={0}
                        max={maxPayable}
                        value={expensePaymentInput}
                        onChange={(e) => setExpensePaymentInput(e.target.value)}
                        placeholder="Enter amount to pay"
                        className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
                        autoFocus
                      />
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setPaymentExpenseModal(null)}
                        className="px-4 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-4 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-xs"
                      >
                        Record Payment
                      </button>
                    </div>
                  </form>
                );
              })()}
            </div>
          </div>
        )}

        {/* Delete Expense Confirmation Modal */}
        {expenseToDelete && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Confirm Delete Expense
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Are you sure you want to delete{' '}
                    <strong>{expenseToDelete.description}</strong> (
                    <span className="font-mono font-semibold text-rose-600">
                      {formatCurrency(expenseToDelete.amount, currency)}
                    </span>
                    )?
                  </p>
                  {expenseToDelete.category === 'Partner Payout' && (
                    <p className="text-[11px] text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-2">
                      Note: This is a Partner Payout expense. You can undo this later from &ldquo;Undo / Deleted&rdquo;.
                    </p>
                  )}
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setExpenseToDelete(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteExpense(expenseToDelete.id);
                    setExpenseToDelete(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                >
                  Yes, Delete Expense
                </button>
              </div>
            </div>
          </div>
        )}

        {renderUndoHistoryModal()}
      </div>
    );
  }

  // 10. PARTNERS VIEW (Matches Screen 10)
  if (activeTab === 'partners') {
    const remainingAfterPartners = monthlyRevenue - partnerPayoutsTotal;

    // Helper to get linked schools for a specific partner in the selected month
    const getPartnerSchoolsData = (partnerId: string) => {
      const targetPartner = partners.find((p) => p.id === partnerId);
      const isAbdulSattar =
        partnerId === 'part-abdul-sattar' ||
        Boolean(
          targetPartner &&
            targetPartner.name.trim().toUpperCase().includes('ABDUL SATTAR')
        ) ||
        partners.length === 1;

      return clients
        .filter((c) => c.enabled)
        .map((c) => {
          const rec = getOrComputeMonthlyRecord(c, selectedMonth);
          const explicitPartnerId = rec.partnerId || c.partnerId;
          const explicitPartnerName = (rec.partnerName || c.partnerName || '')
            .trim()
            .toUpperCase();
          const isExplicitlyThisPartner =
            explicitPartnerId === partnerId ||
            (targetPartner &&
              explicitPartnerName &&
              explicitPartnerName ===
                targetPartner.name.trim().toUpperCase());
          const isExplicitlyOtherPartner =
            Boolean(explicitPartnerId && explicitPartnerId !== partnerId) &&
            partners.some((other) => other.id === explicitPartnerId);
          const swPay =
            rec.partnerPaymentEnabled === false
              ? 0
              : Math.max(0, Number(rec.partnerSoftwareCharges ?? 0) || 0);
          const waMsgPay =
            rec.partnerPaymentEnabled === false
              ? 0
              : Math.max(0, Number(rec.partnerWhatsappPerMessageCharges ?? 0) || 0);
          const waMonthPay =
            rec.partnerPaymentEnabled === false
              ? 0
              : Math.max(0, Number(rec.partnerWhatsappPerMonthCharges ?? 0) || 0);
          const waPay =
            rec.partnerPaymentEnabled === false
              ? 0
              : Math.max(0, Number(rec.partnerWhatsappCharges ?? 0) || 0);
          const cbPay =
            rec.partnerPaymentEnabled === false
              ? 0
              : Math.max(0, Number(rec.partnerChatbotCharges ?? 0) || 0);
          const totalPay =
            rec.partnerPaymentEnabled === false
              ? 0
              : Math.max(
                  0,
                  Number(rec.partnerTotalPayment ?? swPay + waPay + cbPay) || 0
                );
          const contributesToPartner =
            rec.partnerPaymentEnabled !== false &&
            (totalPay > 0 || swPay > 0 || waPay > 0 || cbPay > 0);
          const isLinked =
            contributesToPartner &&
            (isExplicitlyThisPartner ||
              (isAbdulSattar && !isExplicitlyOtherPartner));

          return {
            client: c,
            record: rec,
            isLinked,
            softwareCharges: Number(rec.softwareCharges || 0),
            whatsappCharges: Number(rec.whatsappCharges || 0),
            chatbotCharges: Number(rec.chatbotCharges || 0),
            softwarePay: swPay,
            whatsappPerMsgPay: waMsgPay,
            whatsappPerMonthPay: waMonthPay,
            whatsappPay: waPay,
            chatbotPay: cbPay,
            totalPay,
            schoolTotal: rec.totalAmount || rec.currentMonthTotal,
            currentMonthTotal: rec.currentMonthTotal,
            schoolPaid: rec.amountPaid,
            schoolRemaining: rec.remainingDues,
            schoolStatus: rec.status,
            schoolPayments: rec.payments || [],
            partnerNote: rec.partnerNote || c.partnerNote,
          };
        })
        .filter((item) => item.isLinked)
        .sort((a, b) => a.client.name.localeCompare(b.client.name));
    };

    // Aggregate totals across all partners for this month
    const allPartnerLinkedRecords = clients
      .filter((c) => c.enabled)
      .map((c) => {
        const rec = getOrComputeMonthlyRecord(c, selectedMonth);
        const swPay =
          rec.partnerPaymentEnabled === false
            ? 0
            : Math.max(0, Number(rec.partnerSoftwareCharges ?? 0) || 0);
        const waPay =
          rec.partnerPaymentEnabled === false
            ? 0
            : Math.max(0, Number(rec.partnerWhatsappCharges ?? 0) || 0);
        const cbPay =
          rec.partnerPaymentEnabled === false
            ? 0
            : Math.max(0, Number(rec.partnerChatbotCharges ?? 0) || 0);
        const totPay =
          rec.partnerPaymentEnabled === false
            ? 0
            : Math.max(
                0,
                Number(rec.partnerTotalPayment ?? swPay + waPay + cbPay) || 0
              );
        const isLinked =
          rec.partnerPaymentEnabled !== false &&
          Boolean(
            (rec.partnerId && rec.partnerPaymentEnabled) ||
              (c.partnerId && c.partnerPaymentEnabled) ||
              totPay > 0 ||
              partners.length > 0
          );
        return {
          isLinked,
          softwarePay: isLinked ? swPay : 0,
          whatsappPay: isLinked ? waPay : 0,
          chatbotPay: isLinked ? cbPay : 0,
          totalPay: isLinked ? totPay : 0,
        };
      })
      .filter((x) => x.isLinked);

    const totalPartnerSoftwareAll = allPartnerLinkedRecords.reduce(
      (sum, x) => sum + x.softwarePay,
      0
    );
    const totalPartnerWhatsappAll = allPartnerLinkedRecords.reduce(
      (sum, x) => sum + x.whatsappPay,
      0
    );
    const totalPartnerChatbotAll = allPartnerLinkedRecords.reduce(
      (sum, x) => sum + x.chatbotPay,
      0
    );
    const totalAllPartnersDues = Math.max(
      0,
      totalAllPartnersCut - partnerPayoutsTotal
    );

    const activeDetailPartner = detailPartnerModal
      ? partners.find((p) => p.id === detailPartnerModal.id) ||
        detailPartnerModal
      : null;
    const modalPartnerSchools = activeDetailPartner
      ? getPartnerSchoolsData(activeDetailPartner.id)
      : [];
    const modalTotalPayout = activeDetailPartner
      ? modalPartnerSchools.reduce((sum, s) => sum + s.totalPay, 0) ||
        activeDetailPartner.monthlyPayment
      : 0;
    const modalMonthRec = activeDetailPartner?.paidMonths[selectedMonth];
    const modalAmountPaid =
      modalMonthRec?.amountPaid !== undefined
        ? Number(modalMonthRec.amountPaid)
        : modalMonthRec?.paid
        ? modalTotalPayout
        : 0;
    const modalPartnerDues = Math.max(0, modalTotalPayout - modalAmountPaid);
    const modalSoftwarePayout = activeDetailPartner
      ? modalPartnerSchools.reduce((sum, s) => sum + s.softwarePay, 0)
      : 0;
    const modalWhatsappPayout = activeDetailPartner
      ? modalPartnerSchools.reduce((sum, s) => sum + s.whatsappPay, 0)
      : 0;
    const modalChatbotPayout = activeDetailPartner
      ? modalPartnerSchools.reduce((sum, s) => sum + s.chatbotPay, 0)
      : 0;
    const modalTotalSchoolRevenue = activeDetailPartner
      ? modalPartnerSchools.reduce((sum, s) => sum + s.schoolTotal, 0)
      : 0;
    const modalTotalSchoolPaid = activeDetailPartner
      ? modalPartnerSchools.reduce((sum, s) => sum + s.schoolPaid, 0)
      : 0;
    const modalTotalSchoolRemaining = activeDetailPartner
      ? modalPartnerSchools.reduce((sum, s) => sum + s.schoolRemaining, 0)
      : 0;

    // Detect any missing/deleted partner references in existing school records or Partner Payout expenses
    const recoverablePartnersMap = new Map<
      string,
      {
        id: string;
        name: string;
        monthlyCut: number;
        linkedSchoolNames: string[];
        paidMonths: PartnerItem['paidMonths'];
        reason: string;
      }
    >();

    clients.forEach((c) => {
      const recordsToScan = [
        getOrComputeMonthlyRecord(c, selectedMonth),
        ...Object.values(c.monthlyRecords || {}),
      ];
      let matchedPid = c.partnerId;
      let matchedPname = (c.partnerName || '').trim();
      let matchedCut = 0;
      let hasPartnerFlag = Boolean(c.partnerPaymentEnabled);

      for (const rec of recordsToScan) {
        if (rec.partnerId && !matchedPid) matchedPid = rec.partnerId;
        if (rec.partnerName?.trim() && !matchedPname) {
          matchedPname = rec.partnerName.trim();
        }
        if (rec.partnerPaymentEnabled) hasPartnerFlag = true;
        const sw = Number(rec.partnerSoftwareCharges ?? c.partnerSoftwareCharges ?? 0);
        const wa = Number(rec.partnerWhatsappCharges ?? c.partnerWhatsappCharges ?? 0);
        const cb = Number(rec.partnerChatbotCharges ?? c.partnerChatbotCharges ?? 0);
        const tot = Number(rec.partnerTotalPayment ?? c.partnerTotalPayment ?? 0);
        const recCut = tot > 0 ? tot : sw + wa + cb;
        if (recCut > matchedCut) matchedCut = recCut;
      }

      if ((matchedPid || matchedPname) && (hasPartnerFlag || matchedCut > 0)) {
        const exists = partners.some(
          (p) =>
            (matchedPid && p.id === matchedPid) ||
            (matchedPname && p.name.trim().toLowerCase() === matchedPname.toLowerCase())
        );
        if (!exists) {
          const key =
            matchedPid ||
            `recovered-${matchedPname.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
          const prev = recoverablePartnersMap.get(key);
          const alreadyListedSchool = prev?.linkedSchoolNames.includes(c.name);
          recoverablePartnersMap.set(key, {
            id: key,
            name: matchedPname || 'Recovered Partner',
            monthlyCut: (prev?.monthlyCut || 0) + (alreadyListedSchool ? 0 : matchedCut),
            linkedSchoolNames: alreadyListedSchool
              ? prev!.linkedSchoolNames
              : [...(prev?.linkedSchoolNames || []), c.name],
            paidMonths: prev?.paidMonths || {},
            reason: 'Found in School Partner Cuts',
          });
        }
      }
    });

    expenses
      .filter(
        (e) =>
          e.category === 'Partner Payout' ||
          e.id.startsWith('exp-partner-') ||
          Boolean(e.partnerId)
      )
      .forEach((e) => {
        let pid = e.partnerId;
        if (!pid && e.id.startsWith('exp-partner-') && e.month) {
          const monthSuffix = `-${e.month.replace(/\s+/g, '-')}`;
          if (e.id.endsWith(monthSuffix)) {
            pid = e.id.slice('exp-partner-'.length, e.id.length - monthSuffix.length);
          }
        }
        let pname = (e.partnerName || '').trim();
        if (!pname && e.description) {
          const descMatch = e.description.match(/—\s*([^(]+?)(?:\s*\(|$)/);
          if (descMatch && descMatch[1]) {
            pname = descMatch[1].trim();
          }
        }
        if (!pid && !pname) return;

        const existingPartner = partners.find(
          (p) =>
            (pid && p.id === pid) ||
            (pname && p.name.trim().toLowerCase() === pname.toLowerCase())
        );

        if (!existingPartner) {
          const key = pid || `recovered-${pname.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
          const prev = recoverablePartnersMap.get(key);
          const nextPaidMonths = { ...(prev?.paidMonths || {}) };
          const amt = Number(e.amountPaid ?? e.amount) || 0;
          if (e.month && amt > 0) {
            nextPaidMonths[e.month] = {
              paid: true,
              amountPaid: amt,
              paidDate: e.date,
              expenseId: e.id,
              payments: [
                {
                  id: `rec-tx-${e.id}`,
                  date: e.date,
                  amount: amt,
                  method: (e.paymentMethod as PaymentTransaction['method']) || 'Bank Transfer',
                  billingMonth: e.month,
                  paymentFromAccountId: e.paymentFromAccountId,
                  paymentFromAccountName: e.paymentFromAccountName,
                  note: e.description,
                },
              ],
            };
          }
          recoverablePartnersMap.set(key, {
            id: key,
            name: pname || prev?.name || 'Recovered Partner',
            monthlyCut: prev?.monthlyCut || amt,
            linkedSchoolNames: prev?.linkedSchoolNames || [],
            paidMonths: nextPaidMonths,
            reason: prev
              ? 'Found in School Cuts & Payout Expenses'
              : 'Found in Partner Payout Expenses',
          });
        } else {
          // Partner exists, check if paidMonths[e.month] was wiped while payout expense still exists
          const monthRec = existingPartner.paidMonths?.[e.month];
          const recordedAmt = Number(monthRec?.amountPaid || 0);
          const expAmt = Number(e.amountPaid ?? e.amount) || 0;
          if (e.month && expAmt > 0 && recordedAmt === 0 && !monthRec?.paid) {
            const prev = recoverablePartnersMap.get(existingPartner.id);
            const nextPaidMonths = {
              ...(prev?.paidMonths || existingPartner.paidMonths || {}),
              [e.month]: {
                paid: true,
                amountPaid: expAmt,
                paidDate: e.date,
                expenseId: e.id,
                payments: [
                  {
                    id: `rec-tx-${e.id}`,
                    date: e.date,
                    amount: expAmt,
                    method: (e.paymentMethod as PaymentTransaction['method']) || 'Bank Transfer',
                    billingMonth: e.month,
                    paymentFromAccountId: e.paymentFromAccountId,
                    paymentFromAccountName: e.paymentFromAccountName,
                    note: `Recovered from Expense Log (${e.description})`,
                  },
                ],
              },
            };
            recoverablePartnersMap.set(existingPartner.id, {
              id: existingPartner.id,
              name: existingPartner.name,
              monthlyCut: existingPartner.monthlyPayment || expAmt,
              linkedSchoolNames: [],
              paidMonths: nextPaidMonths,
              reason: `Payout expense found for ${e.month} (${formatCurrency(expAmt, currency)})`,
            });
          }
        }
      });

    const recoverablePartnersList = Array.from(recoverablePartnersMap.values());

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Partners</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Manage partners, school service commissions, customer remaining balances, and monthly payouts for{' '}
              <strong>{selectedMonth}</strong>.
            </p>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowUndoHistoryModal(true)}
              className={`px-3 py-2 text-xs font-semibold rounded-lg border inline-flex items-center gap-1.5 transition-colors ${
                deletedHistory.length > 0
                  ? 'bg-indigo-50 text-indigo-700 border-indigo-200 hover:bg-indigo-100'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Undo / Deleted ({deletedHistory.length})</span>
            </button>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white shadow-xs focus:border-blue-600 focus:outline-none"
            >
              {AVAILABLE_MONTHS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Automatic Recovery Banner for Missing / Out-of-Sync Partner Records */}
        {recoverablePartnersList.length > 0 && onRestoreOrphanPartner && (
          <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 space-y-3 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-lg bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                <RotateCcw className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0">
                <h3 className="text-sm font-bold text-amber-950">
                  Recoverable Partner Details Found in Existing Records ({recoverablePartnersList.length})
                </h3>
                <p className="text-xs text-amber-800 mt-0.5">
                  We detected partner assignments or payout expenses in your workspace that are missing from the active Partners list. Click restore to recover them immediately:
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {recoverablePartnersList.map((rp) => (
                <div
                  key={rp.id}
                  className="bg-white rounded-lg border border-amber-200 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-900 truncate">
                      {rp.name}
                    </div>
                    <div className="text-[11px] text-slate-600">
                      {rp.reason}
                      {rp.linkedSchoolNames.length > 0 &&
                        ` · ${rp.linkedSchoolNames.length} ${rp.linkedSchoolNames.length === 1 ? term.singular : term.plural}`}
                    </div>
                    {rp.monthlyCut > 0 && (
                      <div className="text-[11px] font-mono font-semibold text-indigo-700 mt-0.5">
                        Cut: {formatCurrency(rp.monthlyCut, currency)}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onRestoreOrphanPartner({
                        id: rp.id,
                        name: rp.name,
                        phone: '',
                        monthlyPayment: rp.monthlyCut,
                        paidMonths: rp.paidMonths,
                      })
                    }
                    className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5 shrink-0 shadow-xs"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Partner Revenue & Customer Remaining Summary Blocks */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">
              Total {term.plural} Revenue ({selectedMonth})
            </div>
            <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
              {formatCurrency(monthlyRevenue, currency)}{' '}
              <span className="text-xs font-semibold text-slate-400">
                / {formatCurrency(totalAmountToBeCollected, currency)}
              </span>
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Out of {formatCurrency(totalAmountToBeCollected, currency)} total to be collected
            </div>
          </div>

          <div className="bg-white rounded-xl border border-rose-200 bg-rose-50/20 p-4">
            <div className="text-xs font-medium text-rose-900">
              Remaining Amount from {term.plural}
            </div>
            <div className="text-xl font-bold text-rose-600 font-mono tabular-nums mt-1">
              {formatCurrency(totalOutstandingDues, currency)}
            </div>
            <div className="text-[11px] text-rose-500 mt-0.5">
              Pending dues to be received from customers
            </div>
          </div>

          <div className="bg-white rounded-xl border border-indigo-200 bg-indigo-50/20 p-4">
            <div className="text-xs font-medium text-indigo-900">
              Total Partner Cut ({selectedMonth})
            </div>
            <div className="text-xl font-bold text-indigo-600 font-mono tabular-nums mt-1">
              {formatCurrency(totalAllPartnersCut, currency)}
            </div>
            <div className="text-[11px] text-indigo-600 mt-0.5 flex items-center justify-between gap-2">
              <span>Paid: {formatCurrency(partnerPayoutsTotal, currency)}</span>
              <span className="text-rose-600 font-semibold">
                Dues: {formatCurrency(totalAllPartnersDues, currency)}
              </span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/20 p-4">
            <div className="text-xs font-medium text-slate-600">
              Net Revenue After Partners
            </div>
            <div className="text-xl font-bold text-emerald-600 font-mono tabular-nums mt-1">
              {formatCurrency(remainingAfterPartners, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-0.5">
              Net profit retained by company
            </div>
          </div>
        </div>

        {/* Separate Partner Payouts by Service Category */}
        <div className="bg-indigo-900 text-white rounded-xl p-4 shadow-sm space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-indigo-300" />
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-200">
                Partner Payment Breakdown by Service ({selectedMonth})
              </span>
            </div>
            <span className="text-xs font-mono font-bold text-indigo-200">
              Grand Total: {formatCurrency(partnerPayoutsTotal, currency)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="bg-indigo-950/60 border border-indigo-700/50 rounded-lg p-3">
              <div className="text-[11px] text-indigo-300 font-medium">
                Total Software Charges to Partner
              </div>
              <div className="text-lg font-bold font-mono text-white mt-1">
                {formatCurrency(totalPartnerSoftwareAll, currency)}
              </div>
              <div className="text-[10px] text-indigo-400 mt-0.5">
                Software commissions share
              </div>
            </div>

            <div className="bg-indigo-950/60 border border-indigo-700/50 rounded-lg p-3">
              <div className="text-[11px] text-indigo-300 font-medium">
                Total WhatsApp Charges to Partner
              </div>
              <div className="text-lg font-bold font-mono text-white mt-1">
                {formatCurrency(totalPartnerWhatsappAll, currency)}
              </div>
              <div className="text-[10px] text-indigo-400 mt-0.5">
                WhatsApp messaging share
              </div>
            </div>

            <div className="bg-indigo-950/60 border border-indigo-700/50 rounded-lg p-3">
              <div className="text-[11px] text-indigo-300 font-medium">
                Total Chatbot Charges to Partner
              </div>
              <div className="text-lg font-bold font-mono text-white mt-1">
                {formatCurrency(totalPartnerChatbotAll, currency)}
              </div>
              <div className="text-[10px] text-indigo-400 mt-0.5">
                AI chatbot service share
              </div>
            </div>
          </div>
        </div>

        {/* Add Partner Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="text-sm font-bold text-slate-900 mb-1 flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-600" />
            <span>Add Partner</span>
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Add partners to link with {term.plural.toLowerCase()} and automatically compute per-service commission payouts.
          </p>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const newPartner: PartnerItem = {
                id: `part-${Date.now()}`,
                name: partnerName.trim() || 'Ali Raza',
                phone: partnerPhone.trim() || '+92 300 9876543',
                monthlyPayment: Math.max(0, Number(partnerMonthlyPayment) || 0),
                paidMonths: {
                  [selectedMonth]: { paid: false },
                },
              };
              onAddPartner(newPartner);
              setPartnerName('');
              setPartnerPhone('');
              setPartnerMonthlyPayment('');
            }}
            className="grid grid-cols-1 sm:grid-cols-4 gap-4 items-end text-xs"
          >
            <div>
              <label className="block font-medium text-slate-600 mb-1.5">
                Partner Name
              </label>
              <input
                type="text"
                required
                value={partnerName}
                onChange={(e) => setPartnerName(e.target.value)}
                placeholder="e.g., Ali Raza"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                required
                value={partnerPhone}
                onChange={(e) => setPartnerPhone(e.target.value)}
                placeholder="+92 300 9876543"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-600 mb-1.5">
                Default / Flat Monthly Payment ({currency})
              </label>
              <input
                type="number"
                min={0}
                value={partnerMonthlyPayment}
                onChange={(e) => setPartnerMonthlyPayment(e.target.value)}
                placeholder="Optional or 0"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="py-2.5 px-5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-lg transition-colors"
            >
              Add Partner
            </button>
          </form>
        </div>

        {/* Partners List & School Breakdown */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Partners List ({selectedMonth})
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Shows all partners, their linked {term.plural.toLowerCase()}, customer remaining amounts, and payment cuts.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {partners.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    const allPartnerData = [...partners]
                      .sort((a, b) => a.name.localeCompare(b.name))
                      .map((p) => {
                      const schools = getPartnerSchoolsData(p.id);
                      const totalSoftware = schools.reduce((sum, s) => sum + s.softwarePay, 0);
                      const totalWhatsapp = schools.reduce((sum, s) => sum + s.whatsappPay, 0);
                      const totalChatbot = schools.reduce((sum, s) => sum + s.chatbotPay, 0);
                      const totalPayCalc = schools.reduce((sum, s) => sum + s.totalPay, 0);
                      const totalPayout = totalPayCalc > 0 ? totalPayCalc : p.monthlyPayment;
                      const isPaid = Boolean(p.paidMonths[selectedMonth]?.paid);
                      return {
                        partner: p,
                        schools,
                        totalSoftware,
                        totalWhatsapp,
                        totalChatbot,
                        totalPayout,
                        isPaid,
                      };
                    });
                    downloadAllPartnersReportPdf({
                      partners,
                      allPartnerData,
                      company,
                      selectedMonth,
                      currency,
                    });
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-1.5 shadow-2xs transition-colors"
                  title="Download PDF report summarizing all partners"
                >
                  <Download className="w-3.5 h-3.5 text-indigo-600" />
                  <span>All Partners PDF</span>
                </button>
              )}
              <span className="px-3 py-1 bg-slate-100 rounded-lg text-xs font-semibold text-slate-700">
                {partners.length} {partners.length === 1 ? 'Partner' : 'Partners'} Total
              </span>
            </div>
          </div>

          {partners.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No partners added yet. Use the form above to register your first partner.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {[...partners]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((p) => {
                const partnerSchools = getPartnerSchoolsData(p.id);
                const schoolPayoutsSum = partnerSchools.reduce(
                  (sum, s) => sum + s.totalPay,
                  0
                );
                const partnerSoftwareSum = partnerSchools.reduce(
                  (sum, s) => sum + s.softwarePay,
                  0
                );
                const partnerWhatsappPerMsgSum = partnerSchools.reduce(
                  (sum, s) => sum + s.whatsappPerMsgPay,
                  0
                );
                const partnerWhatsappPerMonthSum = partnerSchools.reduce(
                  (sum, s) => sum + s.whatsappPerMonthPay,
                  0
                );
                const partnerWhatsappSum = partnerSchools.reduce(
                  (sum, s) => sum + s.whatsappPay,
                  0
                );
                const partnerChatbotSum = partnerSchools.reduce(
                  (sum, s) => sum + s.chatbotPay,
                  0
                );
                const schoolRemainingSum = partnerSchools.reduce(
                  (sum, s) => sum + s.schoolRemaining,
                  0
                );
                const schoolPaidSum = partnerSchools.reduce(
                  (sum, s) => sum + s.schoolPaid,
                  0
                );
                const schoolBilledSum = partnerSchools.reduce(
                  (sum, s) => sum + s.schoolTotal,
                  0
                );
                const finalPayout =
                  schoolPayoutsSum > 0 ? schoolPayoutsSum : p.monthlyPayment;
                const monthRec = p.paidMonths[selectedMonth];
                const isMarkedPaid = Boolean(monthRec?.paid);
                const partnerAmountPaid =
                  monthRec?.amountPaid !== undefined
                    ? Number(monthRec.amountPaid)
                    : isMarkedPaid
                    ? finalPayout
                    : 0;
                const partnerRemainingDues = Math.max(
                  0,
                  finalPayout - partnerAmountPaid
                );
                const isFullyPaid =
                  isMarkedPaid ||
                  (finalPayout > 0 && partnerAmountPaid >= finalPayout);
                const isPartiallyPaid =
                  !isFullyPaid && partnerAmountPaid > 0;
                const isPaid = isFullyPaid;

                return (
                  <div
                    key={p.id}
                    className="py-4 space-y-3 hover:bg-slate-50/50 p-3 rounded-xl transition-colors border border-transparent hover:border-slate-200"
                  >
                    {/* Partner Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold text-sm shrink-0">
                          <Users className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <span>{p.name}</span>
                            <span className="text-xs font-mono font-normal text-slate-500">
                              ({p.phone})
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5 flex items-center gap-2 flex-wrap">
                            <span>
                              Contributing {term.plural}:{' '}
                              <strong>
                                {partnerSchools.length}{' '}
                                {partnerSchools.length === 1
                                  ? term.singular
                                  : term.plural}
                              </strong>
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Right Action & Payout Block */}
                      <div className="flex flex-wrap items-center gap-3">
                        <div className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl px-3 py-1.5 text-right">
                          <div>
                            <div className="text-[10px] text-slate-500">
                              Total Partner Cut
                            </div>
                            <div className="text-sm font-bold text-indigo-600 font-mono tabular-nums">
                              {formatCurrency(finalPayout, currency)}
                            </div>
                          </div>
                          <div className="h-6 w-px bg-slate-200" />
                          <div>
                            <div className="text-[10px] text-slate-500">
                              Paid to Partner
                            </div>
                            <div className="text-sm font-bold text-emerald-600 font-mono tabular-nums">
                              {formatCurrency(partnerAmountPaid, currency)}
                            </div>
                          </div>
                          <div className="h-6 w-px bg-slate-200" />
                          <div>
                            <div className="text-[10px] text-slate-500">
                              Partner Dues
                            </div>
                            <div
                              className={`text-sm font-bold font-mono tabular-nums ${
                                partnerRemainingDues > 0
                                  ? 'text-rose-600'
                                  : 'text-emerald-600'
                              }`}
                            >
                              {formatCurrency(partnerRemainingDues, currency)}
                            </div>
                          </div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold text-xs px-2.5 py-1 rounded-full ${
                            isFullyPaid
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : isPartiallyPaid
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isFullyPaid
                                ? 'bg-emerald-600'
                                : isPartiallyPaid
                                ? 'bg-amber-500'
                                : 'bg-rose-500'
                            }`}
                          />
                          <span>
                            {isFullyPaid
                              ? 'Paid'
                              : isPartiallyPaid
                              ? 'Partially Paid'
                              : 'Unpaid'}
                          </span>
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            downloadPartnerReportPdf({
                              partner: p,
                              partnerSchools,
                              company,
                              selectedMonth,
                              currency,
                              isPaid: isFullyPaid,
                              amountPaid: partnerAmountPaid,
                            });
                          }}
                          className="px-3 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-50 border border-slate-200 rounded-lg transition-colors flex items-center gap-1.5 shadow-2xs"
                          title="Download PDF invoice & report of institutes, software, WhatsApp, chatbot charges, payment, and dues for this partner"
                        >
                          <Download className="w-3.5 h-3.5 text-indigo-600" />
                          <span>PDF Report</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setDetailPartnerModal(p)}
                          className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
                          title="See detailed breakdown of service charges and remaining customer balance"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          <span>See Details</span>
                        </button>

                        <button
                          type="button"
                          disabled={finalPayout - partnerAmountPaid <= 0}
                          onClick={() => {
                            const remainingToPay = Math.max(
                              0,
                              finalPayout - partnerAmountPaid
                            );
                            setPaymentPartnerModal({
                              partner: p,
                              totalPayout: finalPayout,
                              currentPaid: partnerAmountPaid,
                            });
                            setPartnerPaymentInput(
                              String(
                                remainingToPay > 0
                                  ? remainingToPay
                                  : finalPayout
                              )
                            );
                            setPartnerPaymentNote('');
                          }}
                          className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1.5 shadow-xs ${
                            finalPayout - partnerAmountPaid <= 0
                              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              : 'bg-emerald-600 text-white hover:bg-emerald-700'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>
                            {partnerAmountPaid > 0 && partnerRemainingDues > 0
                              ? 'Add Next Payment'
                              : 'Make Payment'}
                          </span>
                        </button>

                        {(isFullyPaid || isPartiallyPaid) && (
                          <button
                            type="button"
                            onClick={() =>
                              setPartnerPaymentToClear({
                                partner: p,
                                month: selectedMonth,
                                amountPaid: partnerAmountPaid,
                                txCount: monthRec?.payments?.length || (partnerAmountPaid > 0 ? 1 : 0),
                              })
                            }
                            className="px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors flex items-center gap-1 bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-700 border border-slate-200"
                            title="Mark partner as Unpaid and remove from monthly expenses"
                          >
                            <span>Mark Unpaid</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => setPartnerToDelete(p)}
                          className="p-1.5 text-slate-400 hover:text-rose-600 rounded-lg transition-colors"
                          title="Delete Partner"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>

                    {/* Separate Service Payouts summary pill row for this partner */}
                    {partnerSchools.length > 0 && (
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 bg-indigo-50/50 p-2.5 rounded-lg border border-indigo-100 text-xs">
                        <div>
                          <span className="text-[10px] text-slate-500 block">Software Cut to {p.name}</span>
                          <span className="font-mono font-semibold text-indigo-900">
                            {formatCurrency(partnerSoftwareSum, currency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">WhatsApp Cut to {p.name}</span>
                          <span className="font-mono font-semibold text-indigo-900">
                            {formatCurrency(partnerWhatsappSum, currency)}
                          </span>
                          {(partnerWhatsappPerMsgSum > 0 || partnerWhatsappPerMonthSum > 0) && (
                            <span className="text-[9.5px] text-slate-500 block">
                              Per-Msg: {formatCurrency(partnerWhatsappPerMsgSum, currency)} · Per-Mo: {formatCurrency(partnerWhatsappPerMonthSum, currency)}
                            </span>
                          )}
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Chatbot Cut to {p.name}</span>
                          <span className="font-mono font-semibold text-indigo-900">
                            {formatCurrency(partnerChatbotSum, currency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Amount Paid to {p.name}</span>
                          <span className="font-mono font-bold text-emerald-700">
                            {formatCurrency(partnerAmountPaid, currency)}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] text-slate-500 block">Remaining Partner Dues</span>
                          <span
                            className={`font-mono font-bold ${
                              partnerRemainingDues > 0
                                ? 'text-rose-600'
                                : 'text-emerald-600'
                            }`}
                          >
                            {formatCurrency(partnerRemainingDues, currency)}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* Partner Payment History Log (Installments with Time, Date, Day & Month) */}
                    {((monthRec?.payments && monthRec.payments.length > 0) ||
                      (partnerAmountPaid > 0 && monthRec?.paidDate)) && (
                      <div className="bg-emerald-50/60 border border-emerald-200 rounded-xl p-3 space-y-2 text-xs">
                        <div className="flex items-center justify-between flex-wrap gap-2">
                          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-900">
                            Partner Payment Record — {p.name} ({selectedMonth})
                          </span>
                          <span className="text-[11px] font-mono font-semibold text-emerald-800">
                            Total Paid: {formatCurrency(partnerAmountPaid, currency)} · Remaining Dues: {formatCurrency(partnerRemainingDues, currency)}
                          </span>
                        </div>
                        <div className="divide-y divide-emerald-200/60 bg-white rounded-lg border border-emerald-100 overflow-hidden">
                          {(monthRec?.payments && monthRec.payments.length > 0
                            ? monthRec.payments
                            : [
                                {
                                  id: 'legacy-pay',
                                  amount: partnerAmountPaid,
                                  date: monthRec?.paidDate || `15 ${selectedMonth}`,
                                  time: monthRec?.paidTime || '—',
                                  day: monthRec?.paidDay || '—',
                                  billingMonth: selectedMonth,
                                  method: 'Bank Transfer' as const,
                                },
                              ]
                          ).map((tx, idx, arr) => (
                            <div
                              key={tx.id || idx}
                              className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px]"
                            >
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 font-mono font-bold text-[10px]">
                                  #{arr.length - idx}
                                </span>
                                <span className="font-semibold text-slate-800">
                                  {tx.day ? `${tx.day}, ` : ''}
                                  {tx.date}
                                </span>
                                <span className="text-slate-500">
                                  · Month: <strong>{tx.billingMonth || selectedMonth}</strong>
                                </span>
                                {tx.time && (
                                  <span className="text-indigo-700 font-mono font-medium">
                                    · Time: {tx.time}
                                  </span>
                                )}
                                <span className="text-slate-500">
                                  · {tx.method}
                                  {tx.note ? ` (${tx.note})` : ''}
                                </span>
                              </div>
                              <span className="font-mono font-bold text-emerald-700">
                                +{formatCurrency(tx.amount, currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Assigned Schools by School Name + Remaining Customer Amount + How Much Paid from Each School */}
                    <div className="bg-slate-50/80 rounded-xl p-3.5 border border-slate-200/80 space-y-3">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600 flex items-center justify-between flex-wrap gap-2">
                        <span>
                          Contributing {term.plural} for {p.name} ({partnerSchools.length} {partnerSchools.length === 1 ? term.singular : term.plural}):
                        </span>
                        {partnerSchools.length > 0 && (
                          <div className="flex items-center gap-3 font-mono text-xs flex-wrap">
                            <span className="text-indigo-700 font-semibold">
                              Total Partner Cut: {formatCurrency(finalPayout, currency)}
                            </span>
                            <span className="text-emerald-700 font-semibold">
                              Paid: {formatCurrency(partnerAmountPaid, currency)}
                            </span>
                            <span
                              className={`font-bold ${
                                partnerRemainingDues > 0
                                  ? 'text-rose-600'
                                  : 'text-emerald-600'
                              }`}
                            >
                              Partner Dues: {formatCurrency(partnerRemainingDues, currency)}
                            </span>
                          </div>
                        )}
                      </div>

                      {partnerSchools.length === 0 ? (
                        <div className="text-xs text-slate-400 italic py-1">
                          No contributing {term.plural.toLowerCase()} for {p.name} in {selectedMonth}.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
                          {partnerSchools.map((item) => (
                            <div
                              key={item.client.id}
                              className="bg-white p-3.5 rounded-xl border border-slate-200 flex flex-col justify-between gap-2.5 shadow-2xs"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="text-xs font-bold text-slate-900 truncate">
                                    🏫 {item.client.name}
                                  </div>
                                  <div className="text-[10px] text-slate-400 font-mono truncate">
                                    {item.client.phone} {item.client.address ? `· ${item.client.address}` : ''}
                                  </div>
                                </div>
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-indigo-50 text-indigo-700 border border-indigo-200 shrink-0">
                                  Cut: {formatCurrency(item.totalPay, currency)}
                                </span>
                              </div>

                              {/* School Charges Paid to User (Software, WhatsApp, Chatbot) */}
                              <div className="bg-blue-50/40 border border-blue-100 rounded-lg p-2 text-[11px]">
                                <div className="text-[10px] font-semibold text-blue-900 mb-1">
                                  {term.singular} Charges (Software / WhatsApp / Chatbot):
                                </div>
                                <div className="grid grid-cols-3 gap-1.5 font-mono">
                                  <div>
                                    <span className="text-[9px] text-slate-500 block font-sans">Software</span>
                                    <span className="font-semibold text-slate-800">
                                      {formatCurrency(item.softwareCharges, currency)}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] text-slate-500 block font-sans">WhatsApp</span>
                                    <span className="font-semibold text-slate-800">
                                      {formatCurrency(item.whatsappCharges, currency)}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] text-slate-500 block font-sans">Chatbot</span>
                                    <span className="font-semibold text-slate-800">
                                      {formatCurrency(item.chatbotCharges, currency)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* Partner's Cut Breakdown from this School */}
                              <div className="bg-indigo-50/50 border border-indigo-100 rounded-lg p-2 text-[11px]">
                                <div className="text-[10px] font-semibold text-indigo-900 mb-1">
                                  {p.name} Partner Cut (Software / WhatsApp / Chatbot):
                                </div>
                                <div className="grid grid-cols-3 gap-1.5 font-mono">
                                  <div>
                                    <span className="text-[9px] text-indigo-500 block font-sans">SW Cut</span>
                                    <span className="font-semibold text-indigo-800">
                                      {formatCurrency(item.softwarePay, currency)}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] text-indigo-500 block font-sans">WA Cut</span>
                                    <span className="font-semibold text-indigo-800">
                                      {formatCurrency(item.whatsappPay, currency)}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-[9px] text-indigo-500 block font-sans">CB Cut</span>
                                    <span className="font-semibold text-indigo-800">
                                      {formatCurrency(item.chatbotPay, currency)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              {/* School Payment Status & Timestamps */}
                              {item.schoolPayments && item.schoolPayments.length > 0 && (
                                <div className="bg-emerald-50/50 border border-emerald-100 rounded-lg p-2 text-[10px] space-y-1">
                                  <div className="font-semibold text-emerald-900 flex items-center justify-between">
                                    <span>{term.singular} Payment History:</span>
                                    <span className="font-mono">
                                      Paid: {formatCurrency(item.schoolPaid, currency)}
                                    </span>
                                  </div>
                                  {item.schoolPayments.map((sp, sIdx) => (
                                    <div
                                      key={sp.id || sIdx}
                                      className="flex items-center justify-between gap-2 text-slate-600 font-mono"
                                    >
                                      <span>
                                        {sp.day ? `${sp.day}, ` : ''}
                                        {sp.date} ({sp.billingMonth || selectedMonth})
                                        {sp.time ? ` · ${sp.time}` : ''}
                                      </span>
                                      <span className="font-bold text-emerald-700">
                                        +{formatCurrency(sp.amount, currency)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}

                              <div className="text-[11px] text-slate-600 flex items-center justify-between gap-2 pt-0.5">
                                <span>
                                  Total Cut to {p.name}:{' '}
                                  <strong className="text-indigo-700 font-mono">
                                    {formatCurrency(item.totalPay, currency)}
                                  </strong>
                                </span>
                                <button
                                  type="button"
                                  onClick={() => setDetailPartnerModal(p)}
                                  className="px-2.5 py-1 text-[11px] font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-md transition-colors shrink-0 flex items-center gap-1"
                                >
                                  <Eye className="w-3 h-3" />
                                  <span>Full Detail</span>
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Partner Revenue Deduction Bar */}
          <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div>
              <span className="text-slate-500">Monthly Revenue: </span>
              <span className="font-mono font-bold text-slate-900">
                {formatCurrency(monthlyRevenue, currency)} /{' '}
                {formatCurrency(totalAmountToBeCollected, currency)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Total Customer Remaining: </span>
              <span className="font-mono font-bold text-rose-600">
                {formatCurrency(totalOutstandingDues, currency)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">
                Partner Payments (Paid in {selectedMonth}):{' '}
              </span>
              <span className="font-mono font-bold text-indigo-600">
                {formatCurrency(partnerPayoutsTotal, currency)} /{' '}
                {formatCurrency(totalAllPartnersCut, currency)}
              </span>
            </div>
            <div>
              <span className="text-slate-500">Remaining Revenue: </span>
              <span className="font-mono font-bold text-emerald-600">
                {formatCurrency(remainingAfterPartners, currency)}
              </span>
            </div>
          </div>
        </div>

        {/* Centered Make Partner Payment Modal */}
        {paymentPartnerModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl space-y-5 animate-in fade-in zoom-in-95 duration-150 max-h-[92vh] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent">
              <div className="flex items-start justify-between border-b border-slate-100 pb-3.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center font-bold">
                    <CreditCard className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Make Partner Payment
                    </h3>
                    <p className="text-xs text-slate-500">
                      {paymentPartnerModal.partner.name} ·{' '}
                      <strong>{selectedMonth}</strong>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentPartnerModal(null)}
                  className="text-slate-400 hover:text-slate-600 p-1"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {(() => {
                const livePartner =
                  partners.find(
                    (p) => p.id === paymentPartnerModal.partner.id
                  ) || paymentPartnerModal.partner;
                const monthRec = livePartner.paidMonths[selectedMonth];
                const alreadyPaid =
                  monthRec?.amountPaid !== undefined
                    ? Number(monthRec.amountPaid)
                    : monthRec?.paid
                    ? paymentPartnerModal.totalPayout
                    : paymentPartnerModal.currentPaid;
                const remainingBeforePay = Math.max(
                  0,
                  paymentPartnerModal.totalPayout - alreadyPaid
                );
                const enteredAmount = Math.max(
                  0,
                  Number(partnerPaymentInput) || 0
                );
                const newTotalPaid = alreadyPaid + enteredAmount;
                const liveDues = Math.max(
                  0,
                  paymentPartnerModal.totalPayout - newTotalPaid
                );
                const liveStatus =
                  newTotalPaid <= 0
                    ? 'Unpaid'
                    : newTotalPaid >= paymentPartnerModal.totalPayout &&
                      paymentPartnerModal.totalPayout > 0
                    ? 'Paid in Full'
                    : 'Partially Paid';
                const existingPayments = monthRec?.payments || [];

                return (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const matchedAcc = activeAccounts.find(
                        (a) =>
                          a.accountName === partnerPaymentAccount ||
                          a.id === partnerPaymentAccount
                      );
                      const resolvedAccountName =
                        matchedAcc?.accountName ||
                        partnerPaymentAccount ||
                        'Cash Account';
                      const resolvedAccountId = matchedAcc?.id;
                      if (onUpdatePartnerPayment) {
                        onUpdatePartnerPayment(
                          paymentPartnerModal.partner.id,
                          selectedMonth,
                          enteredAmount,
                          {
                            mode: 'add',
                            method: partnerPaymentMethod,
                            note: partnerPaymentNote.trim() || undefined,
                            paymentFromAccountId: resolvedAccountId,
                            paymentFromAccountName: resolvedAccountName,
                            bankName: resolvedAccountName,
                          }
                        );
                      } else {
                        onTogglePartnerPaid(
                          paymentPartnerModal.partner.id,
                          selectedMonth
                        );
                      }
                      setPaymentPartnerModal(null);
                    }}
                    className="space-y-4 text-xs"
                  >
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      <div className="p-2.5 rounded-xl bg-indigo-50 border border-indigo-200">
                        <div className="text-[10px] text-indigo-700 font-medium">
                          Total Partner Cut
                        </div>
                        <div className="text-xs font-bold text-indigo-900 font-mono mt-1">
                          {formatCurrency(
                            paymentPartnerModal.totalPayout,
                            currency
                          )}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-slate-100 border border-slate-200">
                        <div className="text-[10px] text-slate-600 font-medium">
                          Already Paid
                        </div>
                        <div className="text-xs font-bold text-slate-900 font-mono mt-1">
                          {formatCurrency(alreadyPaid, currency)}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200">
                        <div className="text-[10px] text-emerald-700 font-medium">
                          New Total Paid
                        </div>
                        <div className="text-xs font-bold text-emerald-800 font-mono mt-1">
                          {formatCurrency(newTotalPaid, currency)}
                        </div>
                      </div>

                      <div className="p-2.5 rounded-xl bg-rose-50 border border-rose-200">
                        <div className="text-[10px] text-rose-700 font-medium">
                          Remaining Dues
                        </div>
                        <div className="text-xs font-bold text-rose-700 font-mono mt-1">
                          {formatCurrency(liveDues, currency)}
                        </div>
                      </div>
                    </div>

                    {/* Previous Installments Paid */}
                    {existingPayments.length > 0 && (
                      <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          Previous Payments in {selectedMonth} ({existingPayments.length})
                        </div>
                        <div className="max-h-28 overflow-y-auto divide-y divide-slate-200/60">
                          {existingPayments.map((tx, i) => (
                            <div
                              key={tx.id || i}
                              className="py-1 flex items-center justify-between gap-2 text-[11px]"
                            >
                              <span className="text-slate-600 font-mono">
                                {tx.day ? `${tx.day}, ` : ''}
                                {tx.date}
                                {tx.time ? ` · ${tx.time}` : ''} (
                                {tx.paymentFromAccountName || tx.bankName
                                  ? `${tx.paymentFromAccountName || tx.bankName} · `
                                  : ''}
                                {tx.method})
                              </span>
                              <span className="font-mono font-bold text-emerald-700">
                                +{formatCurrency(tx.amount, currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    <div>
                      <div className="flex items-center justify-between mb-1.5">
                        <label className="font-semibold text-slate-700">
                          Add Payment Amount Now ({currency})
                        </label>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            liveStatus === 'Paid in Full'
                              ? 'bg-emerald-100 text-emerald-800'
                              : liveStatus === 'Partially Paid'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-rose-100 text-rose-800'
                          }`}
                        >
                          {liveStatus}
                        </span>
                      </div>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        required
                        value={partnerPaymentInput}
                        onChange={(e) => setPartnerPaymentInput(e.target.value)}
                        placeholder="Enter amount paying now to partner"
                        className="w-full px-3.5 py-2.5 text-base font-mono font-bold rounded-xl border border-slate-300 focus:border-emerald-600 focus:outline-none"
                      />
                      <p className="text-[11px] text-slate-500 mt-1.5">
                        This payment (+{formatCurrency(enteredAmount, currency)}) will be added to Already Paid ({formatCurrency(alreadyPaid, currency)}) = <strong>{formatCurrency(newTotalPaid, currency)}</strong> and deducted from Partner Dues (Remaining: <strong>{formatCurrency(liveDues, currency)}</strong>). Exact time, date, day, and month are recorded automatically.
                      </p>
                    </div>

                    {/* Payment Method & Account Selection */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 mb-1">
                          Payment Method
                        </label>
                        <select
                          value={partnerPaymentMethod}
                          onChange={(e) => {
                            const m = e.target.value as PaymentTransaction['method'];
                            setPartnerPaymentMethod(m);
                            if (m === 'Cash') {
                              setPartnerPaymentAccount('');
                            }
                          }}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white"
                        >
                          <option value="Bank Transfer">Bank Transfer</option>
                          <option value="Cash">Cash</option>
                          <option value="Online / QR">Online / QR</option>
                          <option value="Cheque">Cheque</option>
                        </select>
                      </div>

                      <div>
                        <div className="flex items-center justify-between mb-1">
                          <label className="block text-[11px] font-semibold text-slate-700">
                            Payment From Account {partnerPaymentMethod !== 'Cash' && <span className="text-rose-500">*</span>}
                          </label>
                          <button
                            type="button"
                            onClick={() => {
                              setPaymentPartnerModal(null);
                              setDetailPartnerModal(null);
                              setActiveTab('accounts');
                            }}
                            className="text-[10px] text-blue-600 hover:underline font-semibold"
                          >
                            + Manage Accounts
                          </button>
                        </div>
                        <select
                          required={partnerPaymentMethod !== 'Cash'}
                          value={partnerPaymentAccount}
                          onChange={(e) => {
                            const b = e.target.value;
                            setPartnerPaymentAccount(b);
                          }}
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-medium"
                        >
                          <option value="">
                            {partnerPaymentMethod === 'Cash' ? 'None (Cash Payment)' : 'Select Account'}
                          </option>
                          {activeAccounts.map((acc) => (
                            <option key={acc.id} value={acc.accountName}>
                              {acc.accountName}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Note / Reference (Optional)
                      </label>
                      <input
                        type="text"
                        value={partnerPaymentNote}
                        onChange={(e) =>
                          setPartnerPaymentNote(e.target.value)
                        }
                        placeholder="e.g. Installment #2, Bank Ref"
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                      />
                    </div>

                    {/* Quick Amount Buttons */}
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setPartnerPaymentInput(
                            String(
                              remainingBeforePay > 0
                                ? remainingBeforePay
                                : paymentPartnerModal.totalPayout
                            )
                          )
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold text-[11px] transition-colors"
                      >
                        Pay Remaining Dues (
                        {formatCurrency(
                          remainingBeforePay > 0
                            ? remainingBeforePay
                            : paymentPartnerModal.totalPayout,
                          currency
                        )}
                        )
                      </button>
                      {remainingBeforePay > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setPartnerPaymentInput(
                              String(Math.round(remainingBeforePay / 2))
                            )
                          }
                          className="px-2.5 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 font-semibold text-[11px] transition-colors"
                        >
                          50% of Remaining (
                          {formatCurrency(
                            Math.round(remainingBeforePay / 2),
                            currency
                          )}
                          )
                        </button>
                      )}
                      {alreadyPaid > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            const targetP = paymentPartnerModal.partner;
                            const rec = targetP.paidMonths[selectedMonth];
                            setPaymentPartnerModal(null);
                            setPartnerPaymentToClear({
                              partner: targetP,
                              month: selectedMonth,
                              amountPaid: alreadyPaid,
                              txCount: rec?.payments?.length || 1,
                            });
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 font-semibold text-[11px] transition-colors"
                        >
                          Reset All to Unpaid (0)
                        </button>
                      )}
                    </div>

                    <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setPaymentPartnerModal(null)}
                        className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        className="px-5 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors shadow-xs"
                      >
                        Add &amp; Save Payment
                      </button>
                    </div>
                  </form>
                );
              })()}
            </div>
          </div>
        )}

        {/* Confirmation Modal: Clear Partner Payment Details (Mark Unpaid) */}
        {partnerPaymentToClear && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
                  <AlertTriangle className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Confirm Clear Partner Payment Details?
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    You are about to mark{' '}
                    <strong>{partnerPaymentToClear.partner.name}</strong> as{' '}
                    <span className="text-rose-600 font-semibold">Unpaid</span> for{' '}
                    <strong>{partnerPaymentToClear.month}</strong>.
                  </p>
                  <div className="mt-2.5 p-2.5 rounded-lg bg-rose-50/70 border border-rose-200 text-[11px] text-rose-900 space-y-1">
                    <div>
                      • Cleared Paid Amount:{' '}
                      <strong className="font-mono">
                        {formatCurrency(partnerPaymentToClear.amountPaid, currency)}
                      </strong>
                    </div>
                    <div>
                      • Payment Installment Records Affected:{' '}
                      <strong>{partnerPaymentToClear.txCount}</strong>
                    </div>
                    <div className="text-slate-600 pt-0.5">
                      A snapshot will be saved in <strong>Undo / Deleted</strong> so you can restore it anytime.
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPartnerPaymentToClear(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = partnerPaymentToClear;
                    if (onUpdatePartnerPayment) {
                      onUpdatePartnerPayment(target.partner.id, target.month, 0, {
                        mode: 'set',
                      });
                    } else {
                      onTogglePartnerPaid(target.partner.id, target.month);
                    }
                    setPartnerPaymentToClear(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                >
                  Yes, Mark Unpaid
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Confirmation Modal: Delete Partner */}
        {partnerToDelete && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Confirm Delete Partner?
                  </h3>
                  <p className="text-xs text-slate-600 mt-1">
                    Are you sure you want to delete partner{' '}
                    <strong>{partnerToDelete.name}</strong> and remove their payout expense records?
                  </p>
                  <div className="mt-2.5 p-2.5 rounded-lg bg-slate-50 border border-slate-200 text-[11px] text-slate-700 space-y-1">
                    <div>• Phone: {partnerToDelete.phone || 'Not set'}</div>
                    <div>
                      • Saved Paid Months:{' '}
                      <strong>
                        {
                          Object.values(partnerToDelete.paidMonths || {}).filter(
                            (m) => m && (m.paid || Number(m.amountPaid) > 0)
                          ).length
                        }
                      </strong>
                    </div>
                    <div className="text-indigo-700 font-medium pt-0.5">
                      Don&apos;t worry — a complete backup will be saved in &ldquo;Undo / Deleted&rdquo;.
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setPartnerToDelete(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeletePartner(partnerToDelete.id);
                    setPartnerToDelete(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                >
                  Yes, Delete Partner
                </button>
              </div>
            </div>
          </div>
        )}

        {renderUndoHistoryModal()}

        {/* Detailed Partner & School Service Commission Modal ("See Details") */}
        {activeDetailPartner && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 shadow-2xl space-y-5 max-h-[92vh] overflow-y-auto">
              <div className="flex items-start justify-between border-b border-slate-100 pb-4">
                <div>
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-lg bg-indigo-50 text-indigo-600 flex items-center justify-center font-bold">
                      <Users className="w-4 h-4" />
                    </div>
                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        Partner Payout Details — {activeDetailPartner.name}
                      </h3>
                      <p className="text-xs text-slate-500">
                        Phone: {activeDetailPartner.phone} · Billing Month:{' '}
                        <strong>{selectedMonth}</strong>
                      </p>
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const remainingToPay = Math.max(
                        0,
                        modalTotalPayout - modalAmountPaid
                      );
                      setPaymentPartnerModal({
                        partner: activeDetailPartner,
                        totalPayout: modalTotalPayout,
                        currentPaid: modalAmountPaid,
                      });
                      setPartnerPaymentInput(
                        String(
                          remainingToPay > 0
                            ? remainingToPay
                            : modalTotalPayout
                        )
                      );
                      setPartnerPaymentNote('');
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <CreditCard className="w-3.5 h-3.5" />
                    <span>
                      {modalAmountPaid > 0 && modalPartnerDues > 0
                        ? 'Add Next Payment'
                        : 'Make Payment'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      downloadPartnerReportPdf({
                        partner: activeDetailPartner,
                        partnerSchools: modalPartnerSchools,
                        company,
                        selectedMonth,
                        currency,
                        isPaid:
                          Boolean(modalMonthRec?.paid) ||
                          (modalTotalPayout > 0 &&
                            modalAmountPaid >= modalTotalPayout),
                        amountPaid: modalAmountPaid,
                      });
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 shadow-xs transition-colors"
                    title="Download PDF report for this partner only"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF Report</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailPartnerModal(null)}
                    className="text-slate-400 hover:text-slate-600 p-1"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>

              {/* Top Summary Metrics for this Partner */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="p-3 rounded-xl bg-indigo-50 border border-indigo-200 text-xs">
                  <div className="text-slate-600 font-medium">
                    Total Partner Cut
                  </div>
                  <div className="text-base font-bold text-indigo-700 font-mono tabular-nums mt-1">
                    {formatCurrency(modalTotalPayout, currency)}
                  </div>
                  <div className="text-[10px] text-indigo-500 mt-0.5">
                    {modalPartnerSchools.length} Contributing {modalPartnerSchools.length === 1 ? term.singular : term.plural} ({selectedMonth})
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs">
                  <div className="text-emerald-800 font-medium">
                    Paid to Partner
                  </div>
                  <div className="text-base font-bold text-emerald-700 font-mono tabular-nums mt-1">
                    {formatCurrency(modalAmountPaid, currency)}
                  </div>
                  <div className="text-[10px] text-emerald-600 mt-0.5">
                    {modalAmountPaid >= modalTotalPayout && modalTotalPayout > 0
                      ? 'Paid in Full'
                      : modalAmountPaid > 0
                      ? 'Partially Paid'
                      : 'Unpaid'}
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs">
                  <div className="text-rose-800 font-medium">
                    Partner Dues
                  </div>
                  <div className="text-base font-bold text-rose-600 font-mono tabular-nums mt-1">
                    {formatCurrency(modalPartnerDues, currency)}
                  </div>
                  <div className="text-[10px] text-rose-500 mt-0.5">
                    Remaining to pay partner
                  </div>
                </div>
              </div>

              {/* Service Payouts to this Partner */}
              <div className="grid grid-cols-3 gap-2.5 p-3 rounded-xl bg-indigo-50/70 border border-indigo-200 text-xs">
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Software Cut to Partner</div>
                  <div className="text-sm font-bold text-indigo-900 font-mono mt-0.5">
                    {formatCurrency(modalSoftwarePayout, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-600">WhatsApp Cut to Partner</div>
                  <div className="text-sm font-bold text-indigo-900 font-mono mt-0.5">
                    {formatCurrency(modalWhatsappPayout, currency)}
                  </div>
                </div>
                <div>
                  <div className="text-[11px] font-medium text-slate-600">Chatbot Cut to Partner</div>
                  <div className="text-sm font-bold text-indigo-900 font-mono mt-0.5">
                    {formatCurrency(modalChatbotPayout, currency)}
                  </div>
                </div>
              </div>

              {/* Partner Payment History Table inside "See Details" Modal */}
              {((modalMonthRec?.payments && modalMonthRec.payments.length > 0) ||
                (modalAmountPaid > 0 && modalMonthRec?.paidDate)) && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/40 overflow-hidden">
                  <div className="px-4 py-2.5 bg-emerald-100/60 border-b border-emerald-200 flex items-center justify-between">
                    <span className="text-xs font-bold text-emerald-950">
                      Partner Payment History (Day, Date, Month &amp; Time)
                    </span>
                    <span className="text-xs font-mono font-bold text-emerald-800">
                      Total Paid: {formatCurrency(modalAmountPaid, currency)}
                    </span>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs border-collapse">
                      <thead>
                        <tr className="border-b border-emerald-200/70 text-[11px] font-semibold text-emerald-900 bg-white/60">
                          <th className="py-2 px-3">#</th>
                          <th className="py-2 px-3">Day</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Month</th>
                          <th className="py-2 px-3">Time</th>
                          <th className="py-2 px-3">Paid From Account</th>
                          <th className="py-2 px-3">Method / Note</th>
                          <th className="py-2 px-3 text-right">Amount Paid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-emerald-100 bg-white">
                        {(modalMonthRec?.payments &&
                        modalMonthRec.payments.length > 0
                          ? modalMonthRec.payments
                          : [
                              {
                                id: 'legacy-modal-pay',
                                amount: modalAmountPaid,
                                date:
                                  modalMonthRec?.paidDate ||
                                  `15 ${selectedMonth}`,
                                time: modalMonthRec?.paidTime || '—',
                                day: modalMonthRec?.paidDay || '—',
                                billingMonth: selectedMonth,
                                method: 'Bank Transfer' as const,
                                paymentFromAccountName: '—',
                              },
                            ]
                        ).map((tx, idx, arr) => (
                          <tr key={tx.id || idx}>
                            <td className="py-2 px-3 font-mono text-slate-500">
                              #{arr.length - idx}
                            </td>
                            <td className="py-2 px-3 font-medium text-slate-800">
                              {tx.day || '—'}
                            </td>
                            <td className="py-2 px-3 font-mono text-slate-800">
                              {tx.date}
                            </td>
                            <td className="py-2 px-3 text-slate-700">
                              {tx.billingMonth || selectedMonth}
                            </td>
                            <td className="py-2 px-3 font-mono text-indigo-700 font-medium">
                              {tx.time || '—'}
                            </td>
                            <td className="py-2 px-3 font-semibold text-slate-800">
                              {tx.paymentFromAccountName || tx.bankName || '—'}
                            </td>
                            <td className="py-2 px-3 text-slate-600">
                              {tx.method}
                              {tx.note ? ` · ${tx.note}` : ''}
                            </td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-emerald-700">
                              +{formatCurrency(tx.amount, currency)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Service Charges Breakdown by School */}
              <div className="space-y-4">
                <h4 className="text-xs font-bold uppercase tracking-wider text-slate-700">
                  Itemized Partner Cut Breakdown by Contributing {term.singular}
                </h4>

                {modalPartnerSchools.length === 0 ? (
                  <div className="p-6 text-center text-xs text-slate-400 bg-slate-50 rounded-xl border border-slate-200">
                    No contributing {term.plural.toLowerCase()} for this partner in {selectedMonth}. Fixed monthly payment: {formatCurrency(activeDetailPartner.monthlyPayment, currency)}.
                  </div>
                ) : (
                  modalPartnerSchools.map((item) => (
                    <div
                      key={item.client.id}
                      className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs"
                    >
                      {/* School Header */}
                      <div className="bg-slate-50 px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <div className="text-sm font-bold text-slate-900 flex items-center gap-2">
                            <span>🏫 {item.client.name}</span>
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {item.client.address || 'No address'} · Contact:{' '}
                            {item.client.phone}
                          </div>
                        </div>

                        <div className="text-right">
                          <div className="text-[11px] text-slate-500">
                            Partner Cut from this {term.singular.toLowerCase()}
                          </div>
                          <div className="text-sm font-bold text-indigo-600 font-mono">
                            {formatCurrency(item.totalPay, currency)}
                          </div>
                        </div>
                      </div>

                      {/* Service Breakdown Table */}
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs border-collapse">
                          <thead>
                            <tr className="border-b border-slate-100 text-[11px] font-semibold text-slate-500 bg-slate-50/50">
                              <th className="py-2.5 px-4">Service</th>
                              <th className="py-2.5 px-4 text-right">
                                {term.singular} Charged
                              </th>
                              <th className="py-2.5 px-4 text-right text-indigo-700">
                                Paid to Partner
                              </th>
                              <th className="py-2.5 px-4 text-right text-emerald-700">
                                Company Retained
                              </th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            <tr>
                              <td className="py-2.5 px-4 font-medium text-slate-800">
                                Software Management
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                                {formatCurrency(item.record.softwareCharges, currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-indigo-600">
                                {formatCurrency(item.softwarePay, currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-emerald-600">
                                {formatCurrency(
                                  Math.max(
                                    0,
                                    item.record.softwareCharges - item.softwarePay
                                  ),
                                  currency
                                )}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-2.5 px-4 font-medium text-slate-800">
                                <div>WhatsApp Communication</div>
                                <div className="text-[10px] text-slate-400 font-mono">
                                  {item.record.whatsappBillingType === 'per_month'
                                    ? 'Flat Monthly Charges'
                                    : `${item.record.whatsappRate} × ${item.record.whatsappMessages.toLocaleString()} msgs`}
                                </div>
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                                {formatCurrency(item.record.whatsappCharges, currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-indigo-600">
                                {formatCurrency(item.whatsappPay, currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-emerald-600">
                                {formatCurrency(
                                  Math.max(
                                    0,
                                    item.record.whatsappCharges - item.whatsappPay
                                  ),
                                  currency
                                )}
                              </td>
                            </tr>
                            <tr>
                              <td className="py-2.5 px-4 font-medium text-slate-800">
                                AI Chatbot
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-slate-700">
                                {formatCurrency(item.record.chatbotCharges, currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono font-semibold text-indigo-600">
                                {formatCurrency(item.chatbotPay, currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-emerald-600">
                                {formatCurrency(
                                  Math.max(
                                    0,
                                    item.record.chatbotCharges - item.chatbotPay
                                  ),
                                  currency
                                )}
                              </td>
                            </tr>
                            <tr className="bg-slate-50/80 font-bold border-t border-slate-200">
                              <td className="py-2.5 px-4 text-slate-900">
                                Total from {item.client.name}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-slate-900">
                                {formatCurrency(item.schoolTotal, currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-indigo-700 text-sm">
                                {formatCurrency(item.totalPay, currency)}
                              </td>
                              <td className="py-2.5 px-4 text-right font-mono text-emerald-700 text-sm">
                                {formatCurrency(
                                  Math.max(0, item.schoolTotal - item.totalPay),
                                  currency
                                )}
                              </td>
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {item.partnerNote && (
                        <div className="px-4 py-2 bg-indigo-50/50 border-t border-indigo-100 text-[11px] text-indigo-900">
                          <strong>Note:</strong> {item.partnerNote}
                        </div>
                      )}

                      {item.schoolPayments && item.schoolPayments.length > 0 && (
                        <div className="px-4 py-2.5 bg-emerald-50/60 border-t border-emerald-100 text-[11px] space-y-1">
                          <div className="font-semibold text-emerald-900 flex items-center justify-between">
                            <span>
                              {term.singular} Payment History ({item.client.name}):
                            </span>
                            <span className="font-mono font-bold text-emerald-800">
                              Paid: {formatCurrency(item.schoolPaid, currency)}
                            </span>
                          </div>
                          {item.schoolPayments.map((sp, spIdx) => (
                            <div
                              key={sp.id || spIdx}
                              className="flex flex-wrap items-center justify-between gap-2 text-slate-700 font-mono"
                            >
                              <span>
                                {sp.day ? `${sp.day}, ` : ''}
                                {sp.date} · Month: {sp.billingMonth || selectedMonth}
                                {sp.time ? ` · Time: ${sp.time}` : ''} ({sp.method})
                              </span>
                              <span className="font-bold text-emerald-700">
                                +{formatCurrency(sp.amount, currency)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ))
                )}
              </div>

              {/* Modal Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      downloadPartnerReportPdf({
                        partner: activeDetailPartner,
                        partnerSchools: modalPartnerSchools,
                        company,
                        selectedMonth,
                        currency,
                        isPaid:
                          Boolean(modalMonthRec?.paid) ||
                          (modalTotalPayout > 0 &&
                            modalAmountPaid >= modalTotalPayout),
                        amountPaid: modalAmountPaid,
                      });
                    }}
                    className="px-3.5 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 shadow-xs transition-colors"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download PDF Report</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      window.print();
                    }}
                    className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg flex items-center gap-1.5 transition-colors"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    <span>Print Payout Statement</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setDetailPartnerModal(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // 11. MONTHLY & YEARLY FINANCE REPORT (Matches Screen 11)
  if (activeTab === 'finance-report') {
    const isYearScope = reportScope === 'Year';

    const calculateMonthlyFinancialRow = (m: string) => {
      const activeClients = clients.filter((c) => c.enabled);
      const toBeCollected = activeClients.reduce(
        (sum, c) => sum + getOrComputeMonthlyRecord(c, m).totalAmount,
        0
      );
      const collected = activeClients.reduce(
        (sum, c) => sum + getOrComputeMonthlyRecord(c, m).amountPaid,
        0
      );
      const dues = activeClients.reduce(
        (sum, c) => sum + getOrComputeMonthlyRecord(c, m).remainingDues,
        0
      );
      const partnerExp = partners.reduce((sum, p) => {
        const pRec = p.paidMonths?.[m];
        if (pRec?.amountPaid !== undefined && Number(pRec.amountPaid) > 0) {
          return sum + Number(pRec.amountPaid);
        }
        if (pRec?.paid) {
          return sum + computePartnerPayoutForMonth(p, m);
        }
        return sum;
      }, 0);
      const directExp = expenses
        .filter((e) => e.month === m || e.date?.startsWith(m))
        .reduce((sum, e) => sum + e.amount, 0);
      const totalExp = partnerExp + directExp;
      const netBalance = collected - totalExp;

      return {
        month: m,
        toBeCollected,
        collected,
        expenses: totalExp,
        dues,
        netBalance,
        rate:
          toBeCollected > 0
            ? Math.round((collected / toBeCollected) * 100)
            : 0,
      };
    };

    // Filter out completely empty future/unbilled months to strictly avoid showing projected/expected numbers
    const allMonthlyRows = AVAILABLE_MONTHS.map(calculateMonthlyFinancialRow);
    const realizedMonthlyRows = allMonthlyRows.filter(
      (r) =>
        r.toBeCollected > 0 ||
        r.collected > 0 ||
        r.expenses > 0 ||
        r.dues > 0 ||
        r.month === selectedMonth
    );

    const activeSelectedRow = calculateMonthlyFinancialRow(selectedMonth);

    const displayToBeCollected = isYearScope
      ? realizedMonthlyRows.reduce((sum, r) => sum + r.toBeCollected, 0)
      : activeSelectedRow.toBeCollected;
    const displayCollected = isYearScope
      ? realizedMonthlyRows.reduce((sum, r) => sum + r.collected, 0)
      : activeSelectedRow.collected;
    const displayExpenses = isYearScope
      ? realizedMonthlyRows.reduce((sum, r) => sum + r.expenses, 0)
      : activeSelectedRow.expenses;
    const displayDues = isYearScope
      ? realizedMonthlyRows.reduce((sum, r) => sum + r.dues, 0)
      : activeSelectedRow.dues;
    const displayNetBalance = displayCollected - displayExpenses;

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Finance Report</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Comprehensive monthly &amp; yearly realized financial ledger and revenue reports
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={reportScope}
              onChange={(e) =>
                setReportScope(e.target.value as typeof reportScope)
              }
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800"
            >
              <option value="Current Month">This Month</option>
              <option value="Specific Month">Specific Month</option>
              <option value="Year">Full Year (2026)</option>
              <option value="Custom Date Range">Custom Date Range</option>
            </select>
            <button
              onClick={() =>
                downloadFinancialReportPdf({
                  company,
                  selectedMonth,
                  reportScope,
                  currency,
                  totalToBeCollected: displayToBeCollected,
                  totalCollected: displayCollected,
                  totalExpenses: displayExpenses,
                  totalDues: displayDues,
                  monthlyBreakdown: realizedMonthlyRows,
                })
              }
              className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              Download {isYearScope ? 'Yearly' : 'Monthly'} PDF Report
            </button>

            {reportScope === 'Specific Month' && (
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800"
              >
                {AVAILABLE_MONTHS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            )}

            {reportScope === 'Custom Date Range' && (
              <div className="flex items-center gap-2 text-xs">
                <Calendar className="w-4 h-4 text-slate-400" />
                <input
                  type="date"
                  value={customStartDate}
                  onChange={(e) => setCustomStartDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={customEndDate}
                  onChange={(e) => setCustomEndDate(e.target.value)}
                  className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                />
              </div>
            )}
          </div>
        </div>

        {/* Summary Cards in Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="text-xs font-medium text-slate-500">
              Total To Be Collected {isYearScope ? '(Full Year)' : `(${selectedMonth})`}
            </div>
            <div className="text-xl sm:text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
              {formatCurrency(displayToBeCollected, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Sum of all client bills and carried forward balances
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="text-xs font-medium text-slate-500">
              Amount Collected (Payments Received)
            </div>
            <div className="text-xl sm:text-2xl font-bold text-emerald-600 font-mono tabular-nums mt-1.5">
              {formatCurrency(displayCollected, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Realized payments received from schools
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="text-xs font-medium text-slate-500">
              Partner Payments (Monthly Expenses)
            </div>
            <div className="text-xl sm:text-2xl font-bold text-blue-600 font-mono tabular-nums mt-1.5">
              {formatCurrency(displayExpenses, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Realized payouts disbursed to partners and operating expenses
            </div>
          </div>

          <div className="bg-white rounded-xl border border-rose-200 bg-rose-50/20 p-5">
            <div className="text-xs font-medium text-slate-600">
              Outstanding Dues {isYearScope ? '(Current Outstanding)' : `(${selectedMonth})`}
            </div>
            <div className="text-2xl font-bold text-rose-600 font-mono tabular-nums mt-1.5">
              {formatCurrency(displayDues, currency)}
            </div>
            <div className="text-[11px] text-rose-600/80 mt-1">
              Unpaid balances remaining to be recovered
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/20 p-5">
            <div className="text-xs font-medium text-slate-600">
              Net Balance (Collected - Expenses)
            </div>
            <div className="text-2xl font-bold text-emerald-600 font-mono tabular-nums mt-1.5">
              {formatCurrency(displayNetBalance, currency)}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Net operating profit after partner distributions
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5">
            <div className="text-xs font-medium text-slate-500">
              Collection Efficiency
            </div>
            <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1.5">
              {displayToBeCollected > 0
                ? `${Math.round((displayCollected / displayToBeCollected) * 100)}%`
                : '100%'}
            </div>
            <div className="text-[11px] text-slate-500 mt-1">
              Ratio of payments collected vs total expected
            </div>
          </div>
        </div>

        {/* Realized Monthly Revenue & Dues Ledger Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
          <div className="p-4 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Monthly Realized Revenue &amp; Dues Breakdown
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Detailed month-by-month accounting of amounts to be collected, payments received, partner payouts, and dues (excluding unbilled future months)
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                downloadFinancialReportPdf({
                  company,
                  selectedMonth,
                  reportScope: 'Year',
                  currency,
                  totalToBeCollected: displayToBeCollected,
                  totalCollected: displayCollected,
                  totalExpenses: displayExpenses,
                  totalDues: displayDues,
                  monthlyBreakdown: realizedMonthlyRows,
                })
              }
              className="px-3 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 rounded-lg flex items-center gap-1.5 transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Download All Months PDF
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-semibold">
                  <th className="py-3 px-4">Billing Month</th>
                  <th className="py-3 px-4 text-right">To Collect</th>
                  <th className="py-3 px-4 text-right">Collected (Received)</th>
                  <th className="py-3 px-4 text-right">Expenses (Partner Payouts)</th>
                  <th className="py-3 px-4 text-right">Remaining Dues</th>
                  <th className="py-3 px-4 text-right">Net Balance</th>
                  <th className="py-3 px-4 text-center">Collection %</th>
                  <th className="py-3 px-4 text-center">PDF</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {realizedMonthlyRows.map((row) => {
                  const isCurrent = row.month === selectedMonth;
                  return (
                    <tr
                      key={row.month}
                      className={`hover:bg-slate-50/80 transition-colors ${
                        isCurrent ? 'bg-blue-50/30' : ''
                      }`}
                    >
                      <td className="py-3 px-4 font-semibold text-slate-900 flex items-center gap-2">
                        <span>{row.month}</span>
                        {isCurrent && (
                          <span className="text-[10px] font-bold uppercase tracking-wider bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded">
                            Selected
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-slate-800">
                        {formatCurrency(row.toBeCollected, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-600">
                        {formatCurrency(row.collected, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-medium text-blue-600">
                        {formatCurrency(row.expenses, currency)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-rose-600">
                        {row.dues > 0 ? formatCurrency(row.dues, currency) : '—'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold text-emerald-700">
                        {formatCurrency(row.netBalance, currency)}
                      </td>
                      <td className="py-3 px-4 text-center font-mono">
                        <span
                          className={`inline-block px-2 py-0.5 rounded text-[11px] font-bold ${
                            row.rate >= 100
                              ? 'bg-emerald-100 text-emerald-800'
                              : row.rate > 0
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {row.rate}%
                        </span>
                      </td>
                      <td className="py-3 px-4 text-center">
                        <button
                          type="button"
                          onClick={() =>
                            downloadFinancialReportPdf({
                              company,
                              selectedMonth: row.month,
                              reportScope: 'Specific Month',
                              currency,
                              totalToBeCollected: row.toBeCollected,
                              totalCollected: row.collected,
                              totalExpenses: row.expenses,
                              totalDues: row.dues,
                              monthlyBreakdown: [row],
                            })
                          }
                          title={`Download ${row.month} Financial Report PDF`}
                          className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-indigo-50 rounded-lg transition-colors inline-flex items-center gap-1"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="bg-slate-100/80 font-bold border-t-2 border-slate-300 text-slate-900">
                  <td className="py-3 px-4">Total Realized (YTD)</td>
                  <td className="py-3 px-4 text-right font-mono">
                    {formatCurrency(
                      realizedMonthlyRows.reduce(
                        (sum, r) => sum + r.toBeCollected,
                        0
                      ),
                      currency
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-700">
                    {formatCurrency(
                      realizedMonthlyRows.reduce(
                        (sum, r) => sum + r.collected,
                        0
                      ),
                      currency
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-blue-700">
                    {formatCurrency(
                      realizedMonthlyRows.reduce(
                        (sum, r) => sum + r.expenses,
                        0
                      ),
                      currency
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-rose-700">
                    {formatCurrency(
                      realizedMonthlyRows.reduce((sum, r) => sum + r.dues, 0),
                      currency
                    )}
                  </td>
                  <td className="py-3 px-4 text-right font-mono text-emerald-800">
                    {formatCurrency(
                      realizedMonthlyRows.reduce(
                        (sum, r) => sum + r.netBalance,
                        0
                      ),
                      currency
                    )}
                  </td>
                  <td className="py-3 px-4 text-center font-mono">
                    {(() => {
                      const totalToCollect = realizedMonthlyRows.reduce(
                        (sum, r) => sum + r.toBeCollected,
                        0
                      );
                      const totalColl = realizedMonthlyRows.reduce(
                        (sum, r) => sum + r.collected,
                        0
                      );
                      return totalToCollect > 0
                        ? `${Math.round((totalColl / totalToCollect) * 100)}%`
                        : '100%';
                    })()}
                  </td>
                  <td className="py-3 px-4 text-center">
                    <button
                      type="button"
                      onClick={() =>
                        downloadFinancialReportPdf({
                          company,
                          selectedMonth,
                          reportScope: 'Year',
                          currency,
                          totalToBeCollected: displayToBeCollected,
                          totalCollected: displayCollected,
                          totalExpenses: displayExpenses,
                          totalDues: displayDues,
                          monthlyBreakdown: realizedMonthlyRows,
                        })
                      }
                      title="Download Full Year Financial PDF"
                      className="px-2 py-1 text-[11px] font-semibold text-indigo-700 bg-indigo-100 hover:bg-indigo-200 rounded transition-colors"
                    >
                      All PDF
                    </button>
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>

        {/* Monthly Overview Chart */}
        <RevenueExpenseChart
          title="Monthly Financial Overview"
          activeMonth={selectedMonth}
          activeMonthRevenue={displayCollected}
          activeMonthExpenses={displayExpenses}
          activeMonthToBeCollected={displayToBeCollected}
          currency={currency}
          showExpenses={true}
          monthlyBreakdown={realizedMonthlyRows}
        />
      </div>
    );
  }

  // 12. ENABLE / DISABLE CLIENT VIEW (Matches Screen 12)
  if (activeTab === 'enable-disable') {
    const filteredClients = clients
      .filter((c) =>
        c.name.toLowerCase().includes(enableSearch.toLowerCase())
      )
      .sort((a, b) => a.name.localeCompare(b.name));

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">{term.plural}</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Enable or disable {term.plural.toLowerCase()}. Disabled {term.plural.toLowerCase()} are paused from active monthly billing while retaining full historical records.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setActiveTab('add-client')}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add {term.singular}</span>
          </button>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={enableSearch}
              onChange={(e) => setEnableSearch(e.target.value)}
              placeholder={`Search ${term.singular.toLowerCase()}...`}
              className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-none"
            />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 text-[11px] font-semibold text-slate-500">
                  <th className="py-3 px-4">{term.singular} Name</th>
                  <th className="py-3 px-4">Address &amp; Contact</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {filteredClients.map((client) => (
                  <tr key={client.id} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-4 font-semibold text-slate-900">
                      {client.name}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500">
                      {client.address} ·{' '}
                      <span className="font-mono">{client.phone}</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-flex items-center gap-1.5 font-semibold text-xs ${
                          client.enabled ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            client.enabled ? 'bg-emerald-600' : 'bg-rose-600'
                          }`}
                        />
                        <span>{client.enabled ? 'Enabled' : 'Disabled'}</span>
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="flex items-center justify-end gap-3">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={client.enabled}
                          onClick={() => onToggleClientEnabled(client.id)}
                          className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                            client.enabled ? 'bg-blue-600' : 'bg-slate-200'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                              client.enabled ? 'translate-x-6' : 'translate-x-1'
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setClientToDelete(client)}
                          title={`Delete ${term.singular}`}
                          className="px-2.5 py-1.5 text-xs font-medium text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {clientToDelete && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                  <Trash2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Delete {term.singular}?
                  </h3>
                  <p className="text-xs text-slate-500">
                    Are you sure you want to permanently delete{' '}
                    <strong>{clientToDelete.name}</strong>?
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setClientToDelete(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteClient(clientToDelete.id);
                    setClientToDelete(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                >
                  Delete {term.singular}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // SETTINGS VIEW (Company Profile, Logo, QR Code, Issue/Due Dates, Header/Footer & Terminology)
  const handleLogoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      if (typeof reader.result === 'string') {
        const compressed =
          (await compressImageDataUrl(reader.result, 180)) || reader.result;
        setCompLogo(compressed);
      }
    };
    reader.readAsDataURL(file);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">
          Company &amp; Invoice Settings
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Change company logo, add multiple payment QR codes for invoice footer, configure default Issue Date &amp; Due Date, and customize Default Invoice Header, Note &amp; Footer
        </p>
      </div>

      {settingsSaved && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-600" />
          <span>
            Settings saved! Logo, all QR codes, Issue/Due dates, and Default Invoice Header/Note/Footer updated.
          </span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          onUpdateCompany({
            ...company,
            name: compName.trim() || 'Your Company Name',
            ownerName: compOwnerName.trim() || undefined,
            tagline: compTagline.trim() || CATEGORY_MAP[compCategory].tagline,
            phone: compPhone.trim(),
            email: compEmail.trim(),
            website: compWebsite.trim(),
            category: compCategory,
            customSingular:
              compCategory === 'Other' ? compCustomSingular : undefined,
            customPlural:
              compCategory === 'Other' ? `${compCustomSingular}s` : undefined,
            logoDataUrl: resolveActiveLogoUrl(compLogo),
            qrCodeDataUrl: compQrCodes[0]?.dataUrl || compQrCode,
            qrCodes: compQrCodes,
            showQrCode: compShowQr,
            qrLabel: compQrCodes[0]?.bankName || compQrCodes[0]?.label || compQrLabel.trim() || 'Scan to Pay',
            defaultIssueDate: compDefaultIssueDate.trim(),
            defaultDueDate: compDefaultDueDate.trim(),
            invoiceHeaderTitle: compHeaderTitle.trim() || 'INVOICE',
            invoiceHeaderNote: compHeaderNote.trim(),
            defaultInvoiceNote: compDefaultInvoiceNote.trim(),
            invoiceFooterThankYou:
              compFooterThankYou.trim() ||
              'Thank you for your business & trust!',
            invoiceFooterTerms: compFooterTerms.trim(),
            invoiceTheme: compInvoiceTheme,
          });
          setSettingsSaved(true);
          setTimeout(() => setSettingsSaved(false), 4000);
        }}
        className="space-y-6 text-xs"
      >
        {/* Card 1: Company Profile & Software Category */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2.5">
            1. Company Details &amp; Software Category
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Company Name
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={compName}
                  onChange={(e) => setCompName(e.target.value)}
                  placeholder="Enter your company name"
                  className="w-full pl-10 pr-3.5 py-2.5 text-sm rounded-lg border border-slate-200"
                />
              </div>
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Academy Owner Name
              </label>
              <input
                type="text"
                value={compOwnerName}
                onChange={(e) => setCompOwnerName(e.target.value)}
                placeholder="Enter academy owner name"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Software Category (Dynamic Terminology)
              </label>
              <select
                value={compCategory}
                onChange={(e) => {
                  const cat = e.target.value as SoftwareCategory;
                  setCompCategory(cat);
                  setCompTagline(CATEGORY_MAP[cat].tagline);
                }}
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 bg-white"
              >
                {SOFTWARE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {compCategory === 'Other' && (
            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Custom Entity Name (Singular)
              </label>
              <input
                type="text"
                value={compCustomSingular}
                onChange={(e) => setCompCustomSingular(e.target.value)}
                placeholder="e.g., Clinic, Gym, Branch"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                type="text"
                value={compPhone}
                onChange={(e) => setCompPhone(e.target.value)}
                placeholder="+92 300 1234567"
                className="w-full px-3.5 py-2.5 text-sm font-mono rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Support Email
              </label>
              <input
                type="email"
                value={compEmail}
                onChange={(e) => setCompEmail(e.target.value)}
                placeholder="support@company.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Website
              </label>
              <input
                type="text"
                value={compWebsite}
                onChange={(e) => setCompWebsite(e.target.value)}
                placeholder="www.company.com"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200"
              />
            </div>
          </div>
        </div>

        {/* Card 2: Change Company Logo & Add Bank Payment QR Codes */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                2. Company Logo &amp; Bank Payment QR Codes
              </h2>
              <p className="text-[11px] text-slate-500">
                Add one or more bank accounts with QR codes (Meezan Bank, HBL, JazzCash, EasyPaisa, Raast, etc.)
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const newId = `qr-${Date.now()}`;
                setCompQrCodes((prev) => [
                  ...prev,
                  {
                    id: newId,
                    label: `Bank Account ${prev.length + 1}`,
                    bankName: `Bank ${prev.length + 1}`,
                    dataUrl: '',
                  },
                ]);
                setCompShowQr(true);
              }}
              className="px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Bank QR Code</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Company Logo Upload (4 cols) */}
            <div className="md:col-span-4 space-y-2">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700">
                  Company Logo
                </label>
                {compLogo && (
                  <button
                    type="button"
                    onClick={() => setCompLogo(undefined)}
                    className="text-rose-600 hover:underline text-[11px]"
                  >
                    Remove
                  </button>
                )}
              </div>
              <label className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-xl p-4 flex flex-col items-center justify-center gap-2 cursor-pointer bg-slate-50/60 min-h-[140px] text-center">
                <img
                  src={resolveActiveLogoUrl(compLogo)}
                  alt="Company Logo"
                  referrerPolicy="no-referrer"
                  className="h-14 w-auto object-contain rounded bg-white p-1 border border-slate-200 shadow-xs"
                />
                <span className="text-[11px] font-medium text-slate-700">
                  Click to replace logo
                </span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleLogoChange}
                  className="hidden"
                />
              </label>
            </div>

            {/* Multiple Bank Accounts & QR Codes List (8 cols) */}
            <div className="md:col-span-8 space-y-3">
              <div className="flex items-center justify-between">
                <label className="font-semibold text-slate-700 flex items-center gap-1.5">
                  <CreditCard className="w-4 h-4 text-blue-600" />
                  <span>Configured Bank Accounts &amp; QR Codes ({compQrCodes.length})</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer text-xs">
                  <input
                    type="checkbox"
                    checked={compShowQr}
                    onChange={(e) => setCompShowQr(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  <span className="font-medium text-slate-700">
                    Show QR Codes on Invoice
                  </span>
                </label>
              </div>

              {compQrCodes.length === 0 ? (
                <div className="p-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/50 text-center space-y-2">
                  <p className="text-xs text-slate-500">
                    No bank QR codes added yet. Click &quot;Add Bank QR Code&quot; to add your first payment bank (e.g. Meezan Bank, HBL, JazzCash).
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setCompQrCodes([
                        {
                          id: `qr-${Date.now()}`,
                          label: 'Meezan Bank',
                          bankName: 'Meezan Bank',
                          dataUrl: '',
                        },
                      ]);
                      setCompShowQr(true);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg inline-flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Meezan Bank QR</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-3 max-h-[360px] overflow-y-auto pr-1">
                  {compQrCodes.map((qrItem, idx) => (
                    <div
                      key={qrItem.id || `qr-${idx}`}
                      className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold text-[10px] flex items-center justify-center">
                            {idx + 1}
                          </span>
                          <span className="font-bold text-xs text-slate-800">
                            {qrItem.bankName || qrItem.label || `Bank ${idx + 1}`}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => setQrToDeleteIndex(idx)}
                          className="text-rose-600 hover:text-rose-700 text-xs font-medium flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-center">
                        <div className="sm:col-span-7 space-y-2">
                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Bank / Wallet Name
                            </label>
                            <input
                              type="text"
                              value={qrItem.bankName ?? qrItem.label}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCompQrCodes((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          bankName: val,
                                          label: val,
                                        }
                                      : item
                                  )
                                );
                              }}
                              placeholder="e.g. Meezan Bank, HBL, JazzCash, EasyPaisa, Raast"
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-medium"
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-medium text-slate-600 mb-1">
                              Account Title / Number (Optional)
                            </label>
                            <input
                              type="text"
                              value={qrItem.accountNumber ?? ''}
                              onChange={(e) => {
                                const val = e.target.value;
                                setCompQrCodes((prev) =>
                                  prev.map((item, i) =>
                                    i === idx
                                      ? {
                                          ...item,
                                          accountNumber: val,
                                        }
                                      : item
                                  )
                                );
                              }}
                              placeholder="e.g. 0101-0104567890 / Title: Enterprise Ltd"
                              className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white font-mono"
                            />
                          </div>
                        </div>

                        {/* QR Image preview & upload */}
                        <div className="sm:col-span-5">
                          <label className="border-2 border-dashed border-slate-200 hover:border-blue-400 rounded-lg p-2.5 flex flex-col items-center justify-center gap-1.5 cursor-pointer bg-white min-h-[90px] text-center">
                            {qrItem.dataUrl ? (
                              <img
                                src={qrItem.dataUrl}
                                alt={qrItem.bankName || 'QR Code'}
                                className="h-12 w-12 object-contain rounded border border-slate-200 bg-white p-0.5"
                              />
                            ) : (
                              <UploadCloud className="w-5 h-5 text-blue-600" />
                            )}
                            <span className="text-[10px] font-medium text-slate-700">
                              {qrItem.dataUrl ? 'Change QR Image' : 'Upload QR Image'}
                            </span>
                            <input
                              type="file"
                              accept="image/*"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const reader = new FileReader();
                                reader.onload = async () => {
                                  if (typeof reader.result === 'string') {
                                    const compressed =
                                      (await compressImageDataUrl(
                                        reader.result,
                                        240
                                      )) || reader.result;
                                    setCompQrCodes((prev) => {
                                      const next = prev.map((item, i) =>
                                        i === idx
                                          ? { ...item, dataUrl: compressed }
                                          : item
                                      );
                                      onUpdateCompany({
                                        ...company,
                                        qrCodes: next,
                                        qrCodeDataUrl:
                                          next[0]?.dataUrl ||
                                          company.qrCodeDataUrl,
                                        showQrCode: true,
                                      });
                                      return next;
                                    });
                                    setCompShowQr(true);
                                  }
                                };
                                reader.readAsDataURL(file);
                              }}
                              className="hidden"
                            />
                          </label>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Card 3: Issue Date, Due Date & Default Invoice Header / Footer */}
        <div className="bg-white rounded-xl border border-slate-200 p-6 space-y-4">
          <h2 className="text-sm font-bold text-slate-900 border-b border-slate-100 pb-2.5">
            3. Default Issue Date, Due Date &amp; Invoice Header / Footer
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Default Issue Date (Optional)
              </label>
              <input
                type="text"
                value={compDefaultIssueDate}
                onChange={(e) => setCompDefaultIssueDate(e.target.value)}
                placeholder="e.g., 15 May 2026 (auto if blank)"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Default Due Date (Optional)
              </label>
              <input
                type="text"
                value={compDefaultDueDate}
                onChange={(e) => setCompDefaultDueDate(e.target.value)}
                placeholder="e.g., 25 May 2026 (auto if blank)"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Default Invoice Theme
              </label>
              <select
                value={compInvoiceTheme}
                onChange={(e) =>
                  setCompInvoiceTheme(e.target.value as InvoiceTheme)
                }
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 bg-white"
              >
                <option value="royal-blue">Royal Blue Executive</option>
                <option value="midnight-slate">Midnight Slate</option>
                <option value="emerald-executive">Emerald Executive</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Invoice Header Title
              </label>
              <input
                type="text"
                value={compHeaderTitle}
                onChange={(e) => setCompHeaderTitle(e.target.value)}
                placeholder="INVOICE"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200 font-semibold"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Invoice Header Tagline
              </label>
              <input
                type="text"
                value={compTagline}
                onChange={(e) => setCompTagline(e.target.value)}
                placeholder="Smart Solutions for Better Education"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">
              Invoice Header Subtitle / Statement Note
            </label>
            <input
              type="text"
              value={compHeaderNote}
              onChange={(e) => setCompHeaderNote(e.target.value)}
              placeholder="Official Monthly Software & Communication Billing Statement"
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200"
            />
          </div>

          <div>
            <label className="block font-medium text-slate-700 mb-1.5">
              Default Invoice Note / Special Instructions (Optional)
            </label>
            <textarea
              rows={2}
              value={compDefaultInvoiceNote}
              onChange={(e) => setCompDefaultInvoiceNote(e.target.value)}
              placeholder="Optional note to display on generated invoices (can also be edited per invoice)..."
              className="w-full px-3.5 py-2 text-sm rounded-lg border border-amber-200 bg-amber-50/20 focus:bg-white focus:border-amber-500 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Invoice Footer Thank-You Heading
              </label>
              <input
                type="text"
                value={compFooterThankYou}
                onChange={(e) => setCompFooterThankYou(e.target.value)}
                placeholder="Thank you for your business & trust!"
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>

            <div>
              <label className="block font-medium text-slate-700 mb-1.5">
                Invoice Footer Payment Terms / Bank Details
              </label>
              <input
                type="text"
                value={compFooterTerms}
                onChange={(e) => setCompFooterTerms(e.target.value)}
                placeholder="Please remit payment by the due date via Bank Transfer..."
                className="w-full px-3.5 py-2 text-sm rounded-lg border border-slate-200"
              />
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-lg transition-colors"
            >
              Save All Settings
            </button>
          </div>
        </div>
      </form>

      {/* Delete Bank/Wallet QR Confirmation Modal */}
      {qrToDeleteIndex !== null && compQrCodes[qrToDeleteIndex] && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Delete Payment QR / Bank?
                </h3>
                <p className="text-xs text-slate-600 mt-1">
                  Are you sure you want to remove{' '}
                  <strong>
                    {compQrCodes[qrToDeleteIndex].bankName ||
                      compQrCodes[qrToDeleteIndex].label ||
                      'this bank QR'}
                  </strong>
                  ?
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setQrToDeleteIndex(null)}
                className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetIdx = qrToDeleteIndex;
                  setCompQrCodes((prev) =>
                    prev.filter((_, i) => i !== targetIdx)
                  );
                  setQrToDeleteIndex(null);
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
              >
                Yes, Remove
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
