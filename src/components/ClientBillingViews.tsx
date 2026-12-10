import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileText,
  History,
  Layers,
  MessageCircle,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Search,
  Sparkles,
  Trash2,
  TrendingDown,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import {
  AVAILABLE_MONTHS,
  CategoryTerminology,
  formatCurrency,
  getCurrentMonthLabel,
  getDueDateForMonth,
  getDynamicAvailableMonths,
  getIssueDateForMonth,
  getOrComputeMonthlyRecord,
  getPreviousMonthName,
  isClientInvoiceGenerated,
  isPaymentAfterDueDate,
  syncPartnerWhatsappSplitForMonth,
} from '../data/initialData';
import {
  AccountItem,
  ActiveNavTab,
  ClientEntity,
  CompanyProfile,
  ExpenseItem,
  MonthlyLedgerRecord,
  PartnerItem,
  PaymentTransaction,
} from '../types';
import { RevenueExpenseChart } from './RevenueExpenseChart';
import { downloadSchoolReportPdf } from '../utils/schoolReportPdf';
import {
  buildEditableInvoiceFromClient,
  buildWhatsAppInvoiceShareData,
  triggerDesktopPdfAndWhatsAppSync,
} from '../utils/invoicePdf';

interface ClientBillingViewsProps {
  activeTab: ActiveNavTab;
  setActiveTab: (tab: ActiveNavTab) => void;
  company: CompanyProfile;
  term: CategoryTerminology;
  clients: ClientEntity[];
  expenses?: ExpenseItem[];
  partners?: PartnerItem[];
  accounts?: AccountItem[];
  selectedMonth: string;
  setSelectedMonth: (m: string) => void;
  monthlyRevenue: number;
  monthlyExpenses: number;
  partnerPayoutsTotal: number;
  onResetMonthlyExpenses?: () => void;
  onSaveClient: (client: ClientEntity, isNew: boolean) => void;
  onDeleteClient: (clientId: string) => void;
  onRecordPaymentWithCharges: (
    clientId: string,
    month: string,
    softwareCharges: number,
    whatsappRate: number,
    whatsappMessages: number,
    chatbotCharges: number,
    amountPaidNow: number,
    method: PaymentTransaction['method'],
    note: string,
    whatsappBillingType?: 'per_message' | 'per_month',
    whatsappCharges?: number,
    paymentFromAccountId?: string,
    paymentFromAccountName?: string,
    bankName?: string,
    priorMonthPayments?: { month: string; amount: number }[]
  ) => void;
  onUndoLastClientPayment?: (clientId: string, month: string) => void;
  onGenerateInvoiceWithCharges: (
    clientId: string,
    month: string,
    softwareCharges: number,
    whatsappRate: number,
    whatsappMessages: number,
    chatbotCharges: number
  ) => void;
  onQuickDownloadInvoice: (clientId: string, month: string) => void;
  onQuickPrintInvoice: (clientId: string, month: string) => void;
  onQuickWhatsAppInvoice: (clientId: string, month: string) => void;
  onDeleteInvoice?: (clientId: string, month: string) => void;
  monthlyBreakdown?: Array<{
    month: string;
    toBeCollected: number;
    collected: number;
    expenses: number;
    netBalance?: number;
  }>;
  onGenerateAllMonthlyInvoices?: (
    month: string
  ) => Promise<{ count: number; totalAmount: number } | void> | void;
}

export const ClientBillingViews: React.FC<ClientBillingViewsProps> = ({
  activeTab,
  setActiveTab,
  company,
  term,
  clients,
  expenses = [],
  partners = [],
  accounts = [],
  selectedMonth,
  setSelectedMonth,
  monthlyRevenue,
  monthlyExpenses,
  partnerPayoutsTotal,
  monthlyBreakdown,
  onResetMonthlyExpenses,
  onSaveClient,
  onDeleteClient,
  onRecordPaymentWithCharges,
  onUndoLastClientPayment,
  onGenerateInvoiceWithCharges,
  onQuickDownloadInvoice,
  onQuickPrintInvoice,
  onQuickWhatsAppInvoice,
  onDeleteInvoice,
  onGenerateAllMonthlyInvoices,
}) => {
  const currency = company.currency || 'Rs.';
  const activeClients = clients.filter((c) => c.enabled).sort((a, b) => a.name.localeCompare(b.name));
  const sortedPartners = [...partners].sort((a, b) => a.name.localeCompare(b.name));
  const activeAccounts = accounts.filter((a) => a.isActive !== false);

  // Batch Generation State
  const [showBatchModal, setShowBatchModal] = useState(false);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [batchSuccessBanner, setBatchSuccessBanner] = useState<string | null>(
    null
  );

  // Add / Edit Client Form State — starts clean when adding a new school
  const [editingClientId, setEditingClientId] = useState<string | null>(null);
  const [clientName, setClientName] = useState('');
  const [clientAddress, setClientAddress] = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientOwnerName, setClientOwnerName] = useState('');
  const [softwareEnabled, setSoftwareEnabled] = useState(true);
  const [softwareCharges, setSoftwareCharges] = useState<string>('');
  const [whatsappEnabled, setWhatsappEnabled] = useState(true);
  const [whatsappBillingType, setWhatsappBillingType] = useState<
    'per_message' | 'per_month'
  >('per_message');
  const [whatsappRate, setWhatsappRate] = useState<string>('');
  const [whatsappMessages, setWhatsappMessages] = useState<string>('');
  const [whatsappMonthlyCharges, setWhatsappMonthlyCharges] =
    useState<string>('');
  const [chatbotEnabled, setChatbotEnabled] = useState(true);
  const [chatbotCharges, setChatbotCharges] = useState<string>('');
  // Partner Payment State
  const [partnerPaymentEnabled, setPartnerPaymentEnabled] = useState(false);
  const [partnerId, setPartnerId] = useState<string>('');
  const [partnerSoftwareCharges, setPartnerSoftwareCharges] =
    useState<string>('');
  const [partnerWhatsappPerMessageCharges, setPartnerWhatsappPerMessageCharges] =
    useState<string>('0');
  const [partnerWhatsappPerMonthCharges, setPartnerWhatsappPerMonthCharges] =
    useState<string>('');
  const [partnerChatbotCharges, setPartnerChatbotCharges] =
    useState<string>('');
  const [partnerNote, setPartnerNote] = useState<string>('');
  const [partnerCutCapWarning, setPartnerCutCapWarning] = useState<string | null>(
    null
  );

  const [clientSavedBanner, setClientSavedBanner] = useState<string | null>(
    null
  );

  // Check & Balance Filters
  const [cbSearch, setCbSearch] = useState('');
  const [cbStatusFilter, setCbStatusFilter] = useState<
    'All' | 'Paid' | 'Partially Paid' | 'Unpaid' | 'With Dues'
  >('All');
  const [cbPeriodFilter, setCbPeriodFilter] = useState<
    'This Month' | 'Previous Month' | 'Custom Month' | 'Yearly'
  >('This Month');

  const liveCurrentMonth = getCurrentMonthLabel();
  const dynamicMonths = getDynamicAvailableMonths(selectedMonth);

  // Keep Check & Balance period filter synced when real-time month advances or selectedMonth changes
  useEffect(() => {
    const currentNow = getCurrentMonthLabel();
    const prevNow = getPreviousMonthName(currentNow);
    if (selectedMonth === currentNow && cbPeriodFilter !== 'Yearly') {
      setCbPeriodFilter('This Month');
    } else if (selectedMonth === prevNow && cbPeriodFilter !== 'Yearly') {
      setCbPeriodFilter('Previous Month');
    }
  }, [selectedMonth]);

  // Make Payment Modal State (Screen 7) — pre-filled with the school's saved charges & WhatsApp rate/messages
  const [paymentModalClient, setPaymentModalClient] =
    useState<ClientEntity | null>(null);
  const [modalSoftwareCharges, setModalSoftwareCharges] = useState<number>(0);
  const [modalWhatsappBillingType, setModalWhatsappBillingType] = useState<
    'per_message' | 'per_month'
  >('per_message');
  const [modalWhatsappRate, setModalWhatsappRate] = useState<number>(0);
  const [modalWhatsappMessages, setModalWhatsappMessages] = useState<number>(0);
  const [modalWhatsappMonthlyCharges, setModalWhatsappMonthlyCharges] =
    useState<number>(0);
  const [modalChatbotCharges, setModalChatbotCharges] = useState<number>(0);
  const [paymentInputAmount, setPaymentInputAmount] = useState<string>('');
  const [priorMonthPaymentsInput, setPriorMonthPaymentsInput] = useState<
    Record<string, string>
  >({});
  const [selectedBank, setSelectedBank] = useState<string>('');
  const [paymentMethod, setPaymentMethod] =
    useState<PaymentTransaction['method']>('Bank Transfer');
  const [paymentNote, setPaymentNote] = useState<string>('');

  // School Report & History Modal States
  const [reportModalClient, setReportModalClient] =
    useState<ClientEntity | null>(null);

  // History Modal State
  const [historyModalClient, setHistoryModalClient] =
    useState<ClientEntity | null>(null);
  const [deleteModalClient, setDeleteModalClient] =
    useState<ClientEntity | null>(null);

  // Check & Balance Send Unpaid Invoices Modal State
  const [showSendUnpaidModal, setShowSendUnpaidModal] = useState(false);
  const [unpaidSentMap, setUnpaidSentMap] = useState<Record<string, boolean>>({});
  const [unpaidCopiedClientId, setUnpaidCopiedClientId] = useState<string | null>(null);
  const [unpaidBatchCopied, setUnpaidBatchCopied] = useState(false);
  const [isBatchDownloadingUnpaid, setIsBatchDownloadingUnpaid] = useState(false);
  const [undoPaymentConfirmTarget, setUndoPaymentConfirmTarget] = useState<{
    client: ClientEntity;
    month: string;
    record: MonthlyLedgerRecord;
    lastTx?: PaymentTransaction;
  } | null>(null);
  const [deleteInvoiceTarget, setDeleteInvoiceTarget] = useState<{
    clientId: string;
    clientName: string;
    month: string;
    invoiceNumber: string;
  } | null>(null);

  // Invoices Generator Selection (Screen 8) — pre-filled with the selected school's WhatsApp rate & messages
  const [invGeneratorClientId, setInvGeneratorClientId] = useState<string>(
    clients[0]?.id || ''
  );
  const [genSoftwareCharges, setGenSoftwareCharges] = useState<number>(0);
  const [genWhatsappRate, setGenWhatsappRate] = useState<number>(0);
  const [genWhatsappMessages, setGenWhatsappMessages] = useState<number>(0);
  const [genChatbotCharges, setGenChatbotCharges] = useState<number>(0);
  const [invListFilter, setInvListFilter] = useState<
    'generated' | 'pending' | 'all'
  >('generated');
  const [selectedInvoiceClientIds, setSelectedInvoiceClientIds] = useState<string[]>([]);
  const [showBulkWhatsAppModal, setShowBulkWhatsAppModal] = useState(false);
  const [bulkWhatsAppSentMap, setBulkWhatsAppSentMap] = useState<Record<string, boolean>>({});
  const [bulkWhatsAppCopiedId, setBulkWhatsAppCopiedId] = useState<string | null>(null);

  // Keep Invoice Generator fields synced and pre-filled with the selected school's saved amounts & WhatsApp rate/messages
  useEffect(() => {
    const targetId = invGeneratorClientId || clients[0]?.id || '';
    if (targetId && targetId !== invGeneratorClientId) {
      setInvGeneratorClientId(targetId);
    }
    const client = clients.find((c) => c.id === targetId);
    if (client) {
      const rec = getOrComputeMonthlyRecord(client, selectedMonth);
      setGenSoftwareCharges(rec.softwareCharges);
      const isPerMonth =
        rec.whatsappBillingType === 'per_month' ||
        client.whatsappBillingType === 'per_month';
      if (isPerMonth) {
        setGenWhatsappRate(
          rec.whatsappCharges !== undefined && rec.whatsappCharges > 0
            ? rec.whatsappCharges
            : client.whatsappCharges !== undefined && client.whatsappCharges > 0
            ? client.whatsappCharges
            : 0
        );
        setGenWhatsappMessages(1);
      } else {
        setGenWhatsappRate(rec.whatsappRate);
        setGenWhatsappMessages(rec.whatsappMessages);
      }
      setGenChatbotCharges(rec.chatbotCharges);
    }
  }, [invGeneratorClientId, clients, selectedMonth]);

  const loadClientIntoForm = (c: ClientEntity) => {
    const monthRec = getOrComputeMonthlyRecord(c, selectedMonth);
    const billingType =
      monthRec.whatsappBillingType || c.whatsappBillingType || 'per_message';
    setEditingClientId(c.id);
    setClientName(c.name);
    setClientAddress(c.address);
    setClientPhone(c.phone);
    setClientOwnerName(c.ownerName || '');
    setSoftwareEnabled(c.softwareEnabled);
    setSoftwareCharges(String(monthRec.softwareCharges ?? c.softwareCharges));
    setWhatsappEnabled(c.whatsappEnabled);
    setWhatsappBillingType(billingType);
    if (billingType === 'per_month') {
      setWhatsappMonthlyCharges(
        monthRec.whatsappCharges !== undefined
          ? String(monthRec.whatsappCharges)
          : c.whatsappCharges !== undefined
          ? String(c.whatsappCharges)
          : ''
      );
      setWhatsappRate('');
      setWhatsappMessages('');
    } else {
      setWhatsappRate(
        monthRec.whatsappRate !== undefined
          ? String(monthRec.whatsappRate)
          : String(c.whatsappRate)
      );
      setWhatsappMessages(String(monthRec.whatsappMessages ?? 0));
      setWhatsappMonthlyCharges('');
    }
    setChatbotEnabled(c.chatbotEnabled);
    setChatbotCharges(String(monthRec.chatbotCharges ?? c.chatbotCharges));
    // Load partner payment settings
    setPartnerPaymentEnabled(
      monthRec?.partnerPaymentEnabled ?? c.partnerPaymentEnabled ?? false
    );
    setPartnerId(monthRec?.partnerId ?? c.partnerId ?? '');
    const swAmount = c.softwareEnabled
      ? Math.max(0, Number(monthRec.softwareCharges ?? c.softwareCharges) || 0)
      : 0;
    const waAmount = c.whatsappEnabled
      ? Math.max(0, Number(monthRec.whatsappCharges ?? c.whatsappCharges) || 0)
      : 0;
    const cbAmount = c.chatbotEnabled
      ? Math.max(0, Number(monthRec.chatbotCharges ?? c.chatbotCharges) || 0)
      : 0;
    const rawPartnerSw =
      monthRec?.partnerSoftwareCharges ?? c.partnerSoftwareCharges;
    const rawPartnerWaMsg = monthRec?.partnerWhatsappPerMessageCharges;
    const rawPartnerWaMonth =
      monthRec?.partnerWhatsappPerMonthCharges ??
      c.partnerWhatsappPerMonthCharges;
    const rawPartnerCb =
      monthRec?.partnerChatbotCharges ?? c.partnerChatbotCharges;

    setPartnerSoftwareCharges(
      !c.softwareEnabled || swAmount <= 0
        ? '0'
        : rawPartnerSw !== undefined
        ? String(Math.min(swAmount, Math.max(0, Number(rawPartnerSw) || 0)))
        : ''
    );
    setPartnerWhatsappPerMessageCharges(
      !c.whatsappEnabled || billingType !== 'per_message' || waAmount <= 0
        ? '0'
        : rawPartnerWaMsg !== undefined
        ? String(Math.min(waAmount, Math.max(0, Number(rawPartnerWaMsg) || 0)))
        : '0'
    );
    setPartnerWhatsappPerMonthCharges(
      !c.whatsappEnabled || billingType !== 'per_month' || waAmount <= 0
        ? '0'
        : rawPartnerWaMonth !== undefined
        ? String(Math.min(waAmount, Math.max(0, Number(rawPartnerWaMonth) || 0)))
        : ''
    );
    setPartnerChatbotCharges(
      !c.chatbotEnabled || cbAmount <= 0
        ? '0'
        : rawPartnerCb !== undefined
        ? String(Math.min(cbAmount, Math.max(0, Number(rawPartnerCb) || 0)))
        : ''
    );
    setPartnerNote(monthRec?.partnerNote ?? c.partnerNote ?? '');
    setPartnerCutCapWarning(null);
    setActiveTab('add-client');
  };

  const resetClientForm = () => {
    setEditingClientId(null);
    setClientName('');
    setClientAddress('');
    setClientPhone('');
    setClientOwnerName('');
    setSoftwareEnabled(true);
    setSoftwareCharges('');
    setWhatsappEnabled(true);
    setWhatsappBillingType('per_message');
    setWhatsappRate('');
    setWhatsappMessages('');
    setWhatsappMonthlyCharges('');
    setChatbotEnabled(true);
    setChatbotCharges('');
    setPartnerPaymentEnabled(false);
    setPartnerId('');
    setPartnerSoftwareCharges('');
    setPartnerWhatsappPerMessageCharges('0');
    setPartnerWhatsappPerMonthCharges('');
    setPartnerChatbotCharges('');
    setPartnerNote('');
    setPartnerCutCapWarning(null);
  };

  const openPaymentModalForClient = (client: ClientEntity) => {
    const rec = getOrComputeMonthlyRecord(client, selectedMonth);
    const billingType =
      rec.whatsappBillingType ||
      client.whatsappBillingType ||
      'per_message';
    setPaymentModalClient(client);
    // Pre-fill with the amounts, rate per message, and number of messages already entered when adding the school
    setModalSoftwareCharges(rec.softwareCharges);
    setModalWhatsappBillingType(billingType);
    if (billingType === 'per_month') {
      const monthlyAmount =
        rec.whatsappCharges !== undefined && rec.whatsappCharges > 0
          ? rec.whatsappCharges
          : client.whatsappCharges !== undefined && client.whatsappCharges > 0
          ? client.whatsappCharges
          : 0;
      setModalWhatsappMonthlyCharges(monthlyAmount);
      setModalWhatsappRate(monthlyAmount);
      setModalWhatsappMessages(1);
    } else {
      setModalWhatsappMonthlyCharges(rec.whatsappCharges || 0);
      setModalWhatsappRate(rec.whatsappRate);
      setModalWhatsappMessages(rec.whatsappMessages);
    }
    setModalChatbotCharges(rec.chatbotCharges);
    const currentMonthOnlyDues = Math.max(
      0,
      rec.currentMonthTotal - rec.amountPaid
    );
    setPaymentInputAmount(
      String(
        currentMonthOnlyDues > 0 ? currentMonthOnlyDues : rec.remainingDues || 0
      )
    );

    // Initialize prior month payments input for any previous months that have remaining dues
    const initialPriorPayments: Record<string, string> = {};
    const currIdx = AVAILABLE_MONTHS.indexOf(selectedMonth);
    const priorMonths =
      currIdx > 0 ? AVAILABLE_MONTHS.slice(0, currIdx) : [];
    priorMonths.forEach((pm) => {
      const pmRec = getOrComputeMonthlyRecord(client, pm);
      if (pmRec.remainingDues > 0) {
        initialPriorPayments[pm] = String(pmRec.remainingDues);
      }
    });
    setPriorMonthPaymentsInput(initialPriorPayments);
    const defaultBank =
      activeAccounts[0]?.accountName ||
      company.qrCodes?.[0]?.bankName ||
      company.qrCodes?.[0]?.label ||
      'Cash Account';
    setSelectedBank(defaultBank);
    setPaymentMethod(
      defaultBank.toLowerCase().includes('cash') ? 'Cash' : 'Bank Transfer'
    );
    setPaymentNote('');
  };

  const numSoftware = softwareEnabled ? Number(softwareCharges) || 0 : 0;
  const numRate = whatsappEnabled ? Number(whatsappRate) || 0 : 0;
  const numMessages = whatsappEnabled ? Number(whatsappMessages) || 0 : 0;
  const numMonthlyWhatsapp = whatsappEnabled
    ? Number(whatsappMonthlyCharges) || 0
    : 0;
  const calculatedWhatsappTotal = whatsappEnabled
    ? whatsappBillingType === 'per_month'
      ? numMonthlyWhatsapp
      : Math.round(numRate * numMessages)
    : 0;
  const numChatbot = chatbotEnabled ? Number(chatbotCharges) || 0 : 0;
  const calculatedClientTotal =
    numSoftware + calculatedWhatsappTotal + numChatbot;

  const softwareProvided = softwareEnabled;
  const softwareCap = softwareProvided ? Math.max(0, numSoftware) : 0;
  const whatsappPerMsgProvided =
    whatsappEnabled && whatsappBillingType === 'per_message';
  const perMessageWhatsappTotal = whatsappPerMsgProvided
    ? Math.max(0, calculatedWhatsappTotal)
    : 0;
  const whatsappPerMonthProvided =
    whatsappEnabled && whatsappBillingType === 'per_month';
  const perMonthWhatsappTotal = whatsappPerMonthProvided
    ? Math.max(0, calculatedWhatsappTotal)
    : 0;
  const chatbotProvided = chatbotEnabled;
  const chatbotCap = chatbotProvided ? Math.max(0, numChatbot) : 0;

  useEffect(() => {
    if (!softwareProvided || softwareCap <= 0) {
      if (partnerSoftwareCharges !== '' && partnerSoftwareCharges !== '0') {
        setPartnerSoftwareCharges('0');
      }
    } else {
      const curr = Number(partnerSoftwareCharges);
      if (!Number.isNaN(curr) && curr > softwareCap) {
        setPartnerSoftwareCharges(String(softwareCap));
      }
    }
  }, [softwareProvided, softwareCap, partnerSoftwareCharges]);

  useEffect(() => {
    if (!whatsappPerMsgProvided || perMessageWhatsappTotal <= 0) {
      if (partnerWhatsappPerMessageCharges !== '0') {
        setPartnerWhatsappPerMessageCharges('0');
      }
    } else {
      const curr = Number(partnerWhatsappPerMessageCharges);
      if (!Number.isNaN(curr) && curr > perMessageWhatsappTotal) {
        setPartnerWhatsappPerMessageCharges(String(perMessageWhatsappTotal));
      }
    }
  }, [
    whatsappPerMsgProvided,
    perMessageWhatsappTotal,
    partnerWhatsappPerMessageCharges,
  ]);

  useEffect(() => {
    if (!whatsappPerMonthProvided || perMonthWhatsappTotal <= 0) {
      if (
        partnerWhatsappPerMonthCharges !== '' &&
        partnerWhatsappPerMonthCharges !== '0'
      ) {
        setPartnerWhatsappPerMonthCharges('0');
      }
    } else {
      const curr = Number(partnerWhatsappPerMonthCharges);
      if (!Number.isNaN(curr) && curr > perMonthWhatsappTotal) {
        setPartnerWhatsappPerMonthCharges(String(perMonthWhatsappTotal));
      }
    }
  }, [
    whatsappPerMonthProvided,
    perMonthWhatsappTotal,
    partnerWhatsappPerMonthCharges,
  ]);

  useEffect(() => {
    if (!chatbotProvided || chatbotCap <= 0) {
      if (partnerChatbotCharges !== '' && partnerChatbotCharges !== '0') {
        setPartnerChatbotCharges('0');
      }
    } else {
      const curr = Number(partnerChatbotCharges);
      if (!Number.isNaN(curr) && curr > chatbotCap) {
        setPartnerChatbotCharges(String(chatbotCap));
      }
    }
  }, [chatbotProvided, chatbotCap, partnerChatbotCharges]);

  const handleCappedPartnerCutChange = (
    rawVal: string,
    cap: number,
    serviceLabel: string,
    setter: (val: string) => void
  ) => {
    if (rawVal === '') {
      setter('');
      setPartnerCutCapWarning(null);
      return;
    }
    const parsed = Number(rawVal);
    if (Number.isNaN(parsed) || parsed < 0) {
      setter('0');
      setPartnerCutCapWarning(null);
      return;
    }
    if (parsed > cap) {
      setter(String(cap));
      setPartnerCutCapWarning(
        `${serviceLabel} partner cut cannot exceed ${formatCurrency(
          cap,
          currency
        )}. Capped at ${formatCurrency(cap, currency)}.`
      );
      return;
    }
    setter(rawVal);
    setPartnerCutCapWarning(null);
  };

  const numPartnerSoftware =
    partnerPaymentEnabled && softwareProvided && softwareCap > 0
      ? Math.min(softwareCap, Math.max(0, Number(partnerSoftwareCharges) || 0))
      : 0;
  const numPartnerWhatsappPerMessage =
    partnerPaymentEnabled &&
    whatsappPerMsgProvided &&
    perMessageWhatsappTotal > 0
      ? Math.min(
          perMessageWhatsappTotal,
          Math.max(0, Number(partnerWhatsappPerMessageCharges) || 0)
        )
      : 0;
  const numPartnerWhatsappPerMonth =
    partnerPaymentEnabled &&
    whatsappPerMonthProvided &&
    perMonthWhatsappTotal > 0
      ? Math.min(
          perMonthWhatsappTotal,
          Math.max(0, Number(partnerWhatsappPerMonthCharges) || 0)
        )
      : 0;
  const numPartnerWhatsapp =
    numPartnerWhatsappPerMessage + numPartnerWhatsappPerMonth;
  const numPartnerChatbot =
    partnerPaymentEnabled && chatbotProvided && chatbotCap > 0
      ? Math.min(chatbotCap, Math.max(0, Number(partnerChatbotCharges) || 0))
      : 0;
  const calculatedPartnerTotal =
    numPartnerSoftware + numPartnerWhatsapp + numPartnerChatbot;
  const recurringBaselinePartnerTotal =
    numPartnerSoftware + numPartnerWhatsappPerMonth + numPartnerChatbot;
  const selectedPartnerObj = partners.find((p) => p.id === partnerId);

  const handleClientFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const isNew = !editingClientId;
    const id = editingClientId || `sch-${Date.now()}`;
    const existingClient = clients.find((c) => c.id === editingClientId);

    const existingMonthRec = existingClient?.monthlyRecords[selectedMonth];
    const prevDues = existingMonthRec?.previousDues || 0;
    const paidAlready = existingMonthRec?.amountPaid || 0;
    const totalWithPrev = calculatedClientTotal + prevDues;
    const remDues = Math.max(0, totalWithPrev - paidAlready);

    const updatedRecord: MonthlyLedgerRecord = {
      month: selectedMonth,
      softwareCharges: numSoftware,
      whatsappBillingType,
      whatsappRate: whatsappBillingType === 'per_month' ? 0 : numRate,
      whatsappMessages: whatsappBillingType === 'per_month' ? 0 : numMessages,
      whatsappCharges: calculatedWhatsappTotal,
      chatbotCharges: numChatbot,
      previousDues: prevDues,
      previousDuesLabel:
        existingMonthRec?.previousDuesLabel || 'Previous Dues',
      currentMonthTotal: calculatedClientTotal,
      totalAmount: totalWithPrev,
      amountPaid: paidAlready,
      remainingDues: remDues,
      status:
        remDues === 0
          ? ('Paid' as const)
          : paidAlready > 0
          ? ('Partially Paid' as const)
          : ('Unpaid' as const),
      invoiceNumber:
        existingMonthRec?.invoiceNumber ||
        `INV-${String(clients.length + 1).padStart(3, '0')}`,
      invoiceDate: getIssueDateForMonth(
        selectedMonth,
        existingMonthRec?.invoiceDate
      ),
      dueDate: getDueDateForMonth(selectedMonth, existingMonthRec?.dueDate),
      payments: existingMonthRec?.payments || [],
      partnerId: partnerPaymentEnabled && partnerId ? partnerId : undefined,
      partnerName:
        partnerPaymentEnabled && selectedPartnerObj
          ? selectedPartnerObj.name
          : undefined,
      partnerPaymentEnabled: partnerPaymentEnabled && Boolean(partnerId),
      partnerSoftwareCharges: numPartnerSoftware,
      partnerWhatsappPerMessageCharges: numPartnerWhatsappPerMessage,
      partnerWhatsappPerMonthCharges: numPartnerWhatsappPerMonth,
      partnerWhatsappCharges: numPartnerWhatsapp,
      partnerChatbotCharges: numPartnerChatbot,
      partnerTotalPayment: calculatedPartnerTotal,
      partnerNote: partnerNote.trim() || undefined,
    };

      // Propagate recurring charges (software, chatbot, per-month WhatsApp, and recurring partner cuts) to other unpaid/ungenerated months,
      // while NEVER overwriting per-message WhatsApp message counts or forcing per-message partner cut on other months (start-of-month stays 0).
      const updatedMonthlyRecords: Record<string, MonthlyLedgerRecord> = {
        ...(existingClient?.monthlyRecords || {}),
      };
      Object.keys(updatedMonthlyRecords).forEach((m) => {
        if (m === selectedMonth) return;
        const rec = updatedMonthlyRecords[m];
        if (rec && rec.amountPaid === 0 && !rec.invoiceGenerated) {
          const isWaActive = whatsappEnabled;
          const isPerMonthMode =
            isWaActive && whatsappBillingType === 'per_month';
          const monthWaMsgs =
            !isWaActive || isPerMonthMode
              ? 0
              : Number(rec.whatsappMessages) || 0;
          const monthWaRate = !isWaActive || isPerMonthMode ? 0 : numRate;
          const monthWaCharges = !isWaActive
            ? 0
            : isPerMonthMode
            ? calculatedWhatsappTotal
            : Math.round(monthWaRate * monthWaMsgs);
          const monthPartnerSw =
            partnerPaymentEnabled && softwareEnabled && numSoftware > 0
              ? Math.min(numSoftware, numPartnerSoftware)
              : 0;
          const monthPartnerWaMsg =
            partnerPaymentEnabled &&
            isWaActive &&
            !isPerMonthMode &&
            monthWaCharges > 0
              ? Math.min(
                  monthWaCharges,
                  Math.max(0, Number(rec.partnerWhatsappPerMessageCharges) || 0)
                )
              : 0;
          const monthPartnerWaMonth =
            partnerPaymentEnabled && isPerMonthMode && monthWaCharges > 0
              ? Math.min(monthWaCharges, numPartnerWhatsappPerMonth)
              : 0;
          const monthPartnerWaTotal =
            monthPartnerWaMsg + monthPartnerWaMonth;
          const monthPartnerCb =
            partnerPaymentEnabled && chatbotEnabled && numChatbot > 0
              ? Math.min(numChatbot, numPartnerChatbot)
              : 0;
          const monthPartnerTotal =
            monthPartnerSw + monthPartnerWaTotal + monthPartnerCb;

          const curTotal = numSoftware + monthWaCharges + numChatbot;
          const tot = curTotal + rec.previousDues;
          updatedMonthlyRecords[m] = {
            ...rec,
            softwareCharges: numSoftware,
            whatsappBillingType,
            whatsappRate: monthWaRate,
            whatsappMessages: monthWaMsgs,
            whatsappCharges: monthWaCharges,
            chatbotCharges: numChatbot,
            currentMonthTotal: curTotal,
            totalAmount: tot,
            remainingDues: Math.max(0, tot - rec.amountPaid),
            status: tot === 0 ? 'Paid' : 'Unpaid',
            partnerId: partnerPaymentEnabled && partnerId ? partnerId : undefined,
            partnerName:
              partnerPaymentEnabled && selectedPartnerObj
                ? selectedPartnerObj.name
                : undefined,
            partnerPaymentEnabled: partnerPaymentEnabled && Boolean(partnerId),
            partnerSoftwareCharges: monthPartnerSw,
            partnerWhatsappPerMessageCharges: monthPartnerWaMsg,
            partnerWhatsappPerMonthCharges: monthPartnerWaMonth,
            partnerWhatsappCharges: monthPartnerWaTotal,
            partnerChatbotCharges: monthPartnerCb,
            partnerTotalPayment: monthPartnerTotal,
            partnerNote: partnerNote.trim() || undefined,
          };
        }
      });
      updatedMonthlyRecords[selectedMonth] = updatedRecord;

      const isPerMonthBaseline = whatsappBillingType === 'per_month';
      const newClient: ClientEntity = {
        id,
        name: clientName.trim(),
        address: clientAddress.trim(),
        phone: clientPhone.trim(),
        ownerName: clientOwnerName.trim() || undefined,
        enabled: existingClient ? existingClient.enabled : true,
        createdAt:
          existingClient?.createdAt || new Date().toISOString().split('T')[0],
        startMonth:
          existingClient?.startMonth ||
          selectedMonth ||
          getCurrentMonthLabel(),
        softwareEnabled,
        softwareCharges: numSoftware,
        whatsappEnabled,
        whatsappBillingType,
        whatsappRate: isPerMonthBaseline ? 0 : numRate,
        // Per-message message count and charges reset to 0 at every start of month
        whatsappMessages: 0,
        whatsappCharges: isPerMonthBaseline ? calculatedWhatsappTotal : 0,
        chatbotEnabled,
        chatbotCharges: numChatbot,
        partnerId: partnerPaymentEnabled && partnerId ? partnerId : undefined,
        partnerName:
          partnerPaymentEnabled && selectedPartnerObj
            ? selectedPartnerObj.name
            : undefined,
        partnerPaymentEnabled: partnerPaymentEnabled && Boolean(partnerId),
        partnerSoftwareCharges: numPartnerSoftware,
        partnerWhatsappPerMessageCharges: 0,
        partnerWhatsappPerMonthCharges: numPartnerWhatsappPerMonth,
        partnerWhatsappCharges: numPartnerWhatsappPerMonth,
        partnerChatbotCharges: numPartnerChatbot,
        partnerTotalPayment: recurringBaselinePartnerTotal,
        partnerNote: partnerNote.trim() || undefined,
        monthlyRecords: updatedMonthlyRecords,
      };

    onSaveClient(newClient, isNew);
    setClientSavedBanner(
      `${newClient.name} (${formatCurrency(
        calculatedClientTotal,
        currency
      )}/month) saved.`
    );
    if (isNew) {
      resetClientForm();
    }
    setTimeout(() => setClientSavedBanner(null), 4000);
  };

  // Ledger summary for active clients in selectedMonth
  const ledgerRows = activeClients.map((client) => ({
    client,
    record: getOrComputeMonthlyRecord(client, selectedMonth),
  }));

  const paidCount = ledgerRows.filter((r) => r.record.status === 'Paid').length;
  const unpaidCount = ledgerRows.filter(
    (r) => r.record.status === 'Unpaid'
  ).length;
  const partialCount = ledgerRows.filter(
    (r) => r.record.status === 'Partially Paid'
  ).length;
  const withDuesCount = unpaidCount + partialCount;

  const totalCollected = ledgerRows.reduce(
    (acc, r) => acc + r.record.amountPaid,
    0
  );
  const totalDues = ledgerRows.reduce(
    (acc, r) => acc + r.record.remainingDues,
    0
  );
  const totalAmountToBeCollected = ledgerRows.reduce(
    (acc, r) => acc + r.record.totalAmount,
    0
  );

  const totalPartnerPaymentCut =
    partners.length > 0
      ? partners.reduce((sum, p) => {
          const isAbdulSattar =
            p.id === 'part-abdul-sattar' ||
            p.name.trim().toUpperCase().includes('ABDUL SATTAR') ||
            partners.length === 1;
          const schoolsCut = ledgerRows
            .map(({ client: c, record: r }) => {
              const explicitPartnerId = r.partnerId || c.partnerId;
              const isExplicitlyThis =
                explicitPartnerId === p.id ||
                (r.partnerName || c.partnerName || '').trim().toUpperCase() ===
                  p.name.trim().toUpperCase();
              const isExplicitlyOther =
                Boolean(explicitPartnerId && explicitPartnerId !== p.id) &&
                partners.some((other) => other.id === explicitPartnerId);
              if (!isExplicitlyThis && !(isAbdulSattar && !isExplicitlyOther)) {
                return 0;
              }
              const sw = Number(
                r.partnerSoftwareCharges ?? c.partnerSoftwareCharges ?? 0
              );
              const wa = Number(
                r.partnerWhatsappCharges ?? c.partnerWhatsappCharges ?? 0
              );
              const cb = Number(
                r.partnerChatbotCharges ?? c.partnerChatbotCharges ?? 0
              );
              const tot = Number(
                r.partnerTotalPayment ?? c.partnerTotalPayment ?? 0
              );
              return tot > 0 ? tot : sw + wa + cb;
            })
            .reduce((s, val) => s + val, 0);
          return sum + (schoolsCut > 0 ? schoolsCut : p.monthlyPayment || 0);
        }, 0)
      : ledgerRows.reduce((sum, { client: c, record: r }) => {
          const sw = Number(
            r.partnerSoftwareCharges ?? c.partnerSoftwareCharges ?? 0
          );
          const wa = Number(
            r.partnerWhatsappCharges ?? c.partnerWhatsappCharges ?? 0
          );
          const cb = Number(
            r.partnerChatbotCharges ?? c.partnerChatbotCharges ?? 0
          );
          const tot = Number(
            r.partnerTotalPayment ?? c.partnerTotalPayment ?? 0
          );
          return sum + (tot > 0 ? tot : sw + wa + cb);
        }, 0);

  const periodMultiplier = cbPeriodFilter === 'Yearly' ? 12 : 1;

  const filteredLedgerRows = ledgerRows.filter(({ client, record }) => {
    const matchesSearch =
      client.name.toLowerCase().includes(cbSearch.toLowerCase()) ||
      client.phone.toLowerCase().includes(cbSearch.toLowerCase()) ||
      record.invoiceNumber.toLowerCase().includes(cbSearch.toLowerCase());
    const matchesStatus =
      cbStatusFilter === 'All' ||
      record.status === cbStatusFilter ||
      (cbStatusFilter === 'With Dues' && (record.status === 'Unpaid' || record.status === 'Partially Paid' || record.remainingDues > 0));
    return matchesSearch && matchesStatus;
  });

  // Dedicated calculations for direct operating expenses, partner expenses, and total combined expenses
  const monthDirectExpensesList = expenses.filter(
    (e) =>
      e.month === selectedMonth &&
      e.category !== 'Partner Payout' &&
      !e.partnerId
  );
  const totalDirectExpenses = monthDirectExpensesList.reduce(
    (sum, e) => sum + (Number(e.amount) || 0),
    0
  );
  const directExpensesPaid = monthDirectExpensesList.reduce((sum, e) => {
    const amt = Number(e.amount) || 0;
    const paid =
      e.amountPaid !== undefined
        ? Number(e.amountPaid)
        : e.status === 'Paid' || e.isPaid !== false
        ? amt
        : 0;
    return sum + paid;
  }, 0);
  const directExpensesDues = Math.max(0, totalDirectExpenses - directExpensesPaid);

  const totalPartnerExpenses = totalPartnerPaymentCut;
  const partnerExpensesPaid = partnerPayoutsTotal;
  const partnerExpensesDues = Math.max(
    0,
    totalPartnerExpenses - partnerExpensesPaid
  );

  const totalCombinedExpenses = totalDirectExpenses + totalPartnerExpenses;
  const totalCombinedPaid = directExpensesPaid + partnerExpensesPaid;
  const totalCombinedDues = directExpensesDues + partnerExpensesDues;

  // 4. MAIN DASHBOARD VIEW
  if (activeTab === 'dashboard') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">Dashboard</h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Overview of {term.plural.toLowerCase()}, revenue, expenses, and dues for{' '}
              <strong>{selectedMonth}</strong>
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            {selectedMonth === liveCurrentMonth && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 text-[11px] font-semibold text-emerald-700">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                Live Month
              </span>
            )}
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {dynamicMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                resetClientForm();
                setActiveTab('add-client');
              }}
              className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add {term.singular}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('expenses')}
              className="px-3.5 py-2 text-xs font-semibold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Expense</span>
            </button>
          </div>
        </div>

        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Total {term.plural}
              </div>
              <div className="text-2xl font-bold text-blue-600 font-mono tabular-nums mt-1.5">
                {activeClients.length}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center">
              <Building2 className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/20 p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-600">
                Financial Summary
              </div>
              <div className="mt-2 space-y-1">
                <div className="flex justify-between gap-4">
                  <span className="text-[11px] text-slate-500">Net Expected Collection:</span>
                  <span className="text-sm font-bold text-slate-900 font-mono">
                    {formatCurrency(totalAmountToBeCollected - totalPartnerPaymentCut, currency)}
                  </span>
                </div>

                <div className="flex justify-between gap-4">
                  <span className="text-[11px] text-slate-500">To be Collected:</span>
                  <span className="text-sm font-bold text-emerald-600 font-mono">
                    {formatCurrency(totalAmountToBeCollected, currency)}
                  </span>
                </div>
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">
                Monthly Revenue
              </div>
              <div className="text-xl sm:text-2xl font-bold text-emerald-600 font-mono tabular-nums mt-1.5">
                {formatCurrency(monthlyRevenue, currency)}{' '}
                <span className="text-sm font-semibold text-slate-400">
                  / {formatCurrency(totalAmountToBeCollected, currency)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Out of {formatCurrency(totalAmountToBeCollected, currency)} total to be collected
              </div>
              <div className="text-[11px] font-semibold text-amber-600 mt-1">
                Total Dues: {formatCurrency(totalDues, currency)}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>

          {/* Total Expenses Card */}
          <div className="bg-white rounded-xl border border-rose-200 bg-rose-50/20 p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
                <span>Total Expenses</span>
                <span className="text-[10px] bg-rose-100 text-rose-700 px-1.5 py-0.5 rounded font-semibold border border-rose-200">
                  Combined
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-bold text-rose-600 font-mono tabular-nums mt-1.5">
                {formatCurrency(totalCombinedPaid, currency)}{' '}
                <span className="text-sm font-semibold text-slate-400">
                  / {formatCurrency(totalCombinedExpenses, currency)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Out of {formatCurrency(totalCombinedExpenses, currency)} total combined expenses
              </div>
              <div className="text-[11px] font-semibold text-rose-700 mt-1">
                Total Expenses Dues: {formatCurrency(totalCombinedDues, currency)}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
              <TrendingDown className="w-5 h-5" />
            </div>
          </div>

          {/* Monthly Expenses Card (Direct Operating Expenses) */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => setActiveTab('expenses')}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setActiveTab('expenses')}
            className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between cursor-pointer hover:border-amber-400 hover:shadow-sm transition-all group"
          >
            <div>
              <div className="text-xs font-medium text-slate-500 group-hover:text-amber-700 transition-colors flex items-center gap-1.5">
                <span>Monthly Expenses</span>
                <span className="text-[10px] bg-amber-50 text-amber-700 px-1.5 py-0.5 rounded font-semibold border border-amber-200">
                  Manage &amp; Add →
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-bold text-amber-600 font-mono tabular-nums mt-1.5">
                {formatCurrency(directExpensesPaid, currency)}{' '}
                <span className="text-sm font-semibold text-slate-400">
                  / {formatCurrency(totalDirectExpenses, currency)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Out of {formatCurrency(totalDirectExpenses, currency)} total monthly expenses
              </div>
              <div className="text-[11px] font-semibold text-amber-700 mt-1">
                Operating Dues: {formatCurrency(directExpensesDues, currency)}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0 group-hover:bg-amber-100 transition-colors">
              <Receipt className="w-5 h-5" />
            </div>
          </div>

          {/* Partner Expenses Card */}
          <div
            role="button"
            tabIndex={0}
            onClick={() => setActiveTab('partners')}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && setActiveTab('partners')}
            className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between cursor-pointer hover:border-indigo-400 hover:shadow-sm transition-all group"
          >
            <div>
              <div className="text-xs font-medium text-slate-500 group-hover:text-indigo-700 transition-colors flex items-center gap-1.5">
                <span>Partner Expenses</span>
                <span className="text-[10px] bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded font-semibold border border-indigo-200">
                  View Partners →
                </span>
              </div>
              <div className="text-xl sm:text-2xl font-bold text-indigo-600 font-mono tabular-nums mt-1.5">
                {formatCurrency(partnerExpensesPaid, currency)}{' '}
                <span className="text-sm font-semibold text-slate-400">
                  / {formatCurrency(totalPartnerExpenses, currency)}
                </span>
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Out of {formatCurrency(totalPartnerExpenses, currency)} total partner cut
              </div>
              <div className="text-[11px] font-semibold text-indigo-700 mt-1">
                Partner Dues: {formatCurrency(partnerExpensesDues, currency)}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0 group-hover:bg-indigo-100 transition-colors">
              <Users className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-slate-500">
                {term.plural} Paid
              </div>
              <div className="text-2xl font-bold text-emerald-600 font-mono tabular-nums mt-1.5">
                {paidCount} / {activeClients.length}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <CheckCircle2 className="w-5 h-5" />
            </div>
          </div>

          <div
            role="button"
            tabIndex={0}
            onClick={() => {
              setCbStatusFilter('With Dues');
              setActiveTab('check-balance');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                setCbStatusFilter('With Dues');
                setActiveTab('check-balance');
              }
            }}
            className="bg-white rounded-xl border border-slate-200 p-5 flex items-center justify-between cursor-pointer hover:border-amber-400 hover:shadow-sm transition-all group"
          >
            <div>
              <div className="text-xs font-medium text-slate-500 group-hover:text-amber-700 transition-colors">
                {term.plural} With Dues
              </div>
              <div className="text-2xl font-bold text-amber-600 font-mono tabular-nums mt-1.5">
                {withDuesCount} / {activeClients.length}
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center group-hover:bg-amber-100 transition-colors">
              <AlertCircle className="w-5 h-5" />
            </div>
          </div>

          <div className="bg-white rounded-xl border border-violet-200 bg-violet-50/20 p-5 flex items-center justify-between">
            <div>
              <div className="text-xs font-bold text-violet-800">
                Amount After All Expenses
              </div>
              <div className="text-2xl font-bold text-violet-700 font-mono tabular-nums mt-1.5">
                {formatCurrency(monthlyRevenue - totalCombinedPaid, currency)}
              </div>
              <div className="text-[11px] text-slate-500 mt-1">
                Net cash balance after deducting all paid expenses
              </div>
            </div>
            <div className="w-11 h-11 rounded-xl bg-violet-100 text-violet-700 flex items-center justify-center font-bold text-sm">
              Net
            </div>
          </div>

        </div>

        {/* Monthly Revenue vs Expenses Chart */}
        <RevenueExpenseChart
          title="Revenue vs Expenses & Profit"
          activeMonth={selectedMonth}
          activeMonthRevenue={monthlyRevenue}
          activeMonthExpenses={monthlyExpenses}
          activeMonthToBeCollected={totalAmountToBeCollected}
          monthlyBreakdown={monthlyBreakdown}
          currency={currency}
        />
      </div>
    );
  }

  // 5. ADD / EDIT CLIENT VIEW
  if (activeTab === 'add-client') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4 mb-5">
            <div>
              <h1 className="text-lg font-bold text-slate-900">
                {editingClientId
                  ? `Edit ${term.singular}`
                  : `Add ${term.singular}`}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5">
                Enter basic details, software charges, WhatsApp rate &amp; message count, and chatbot charges
              </p>
            </div>
            {editingClientId && (
              <button
                type="button"
                onClick={resetClientForm}
                className="px-3 py-1.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg"
              >
                + New {term.singular}
              </button>
            )}
          </div>

          {clientSavedBanner && (
            <div className="mb-5 p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-800 flex items-center justify-between">
              <span>{clientSavedBanner}</span>
              <button
                type="button"
                onClick={() => setActiveTab('check-balance')}
                className="text-emerald-700 font-semibold underline ml-3"
              >
                View in Check &amp; Balance
              </button>
            </div>
          )}

          <form onSubmit={handleClientFormSubmit} className="space-y-5">
            {/* Basic Details */}
            <div className="space-y-3.5">
              <h2 className="text-xs font-bold text-slate-800">
                Basic Details
              </h2>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  {term.singular} Name
                </label>
                <input
                  type="text"
                  required
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  placeholder={term.sampleName}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  required
                  value={clientAddress}
                  onChange={(e) => setClientAddress(e.target.value)}
                  placeholder={term.addressPlaceholder}
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Contact Number
                </label>
                <input
                  type="text"
                  required
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="+92 300 1234567"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 font-mono focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  School Owner Name
                </label>
                <input
                  type="text"
                  value={clientOwnerName}
                  onChange={(e) => setClientOwnerName(e.target.value)}
                  placeholder="Enter school owner name"
                  className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-200 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Payment Description */}
            <div className="space-y-3 pt-2 border-t border-slate-100">
              <h2 className="text-xs font-bold text-slate-800">
                Payment Description
              </h2>

              {/* 1. Software Charges */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-4">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={softwareEnabled}
                    onChange={(e) => setSoftwareEnabled(e.target.checked)}
                    className="rounded-full text-blue-600 focus:ring-blue-500"
                  />
                  <span>Software Charges</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 font-mono">
                    {currency}
                  </span>
                  <input
                    type="number"
                    min={0}
                    required={softwareEnabled}
                    disabled={!softwareEnabled}
                    value={softwareCharges}
                    onChange={(e) => setSoftwareCharges(e.target.value)}
                    placeholder="15000"
                    className="w-28 px-3 py-1.5 text-xs font-mono font-semibold text-right rounded-lg border border-slate-200 bg-white focus:border-blue-600 focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* 2. WhatsApp Charges (Selection: Per Messages vs Charges Per Month) */}
              <div className="p-4 rounded-xl border border-blue-200 bg-blue-50/30 space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-900 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={whatsappEnabled}
                      onChange={(e) => setWhatsappEnabled(e.target.checked)}
                      className="rounded-full text-blue-600 focus:ring-blue-500"
                    />
                    <span>WhatsApp Charges</span>
                  </label>

                  {whatsappEnabled && (
                    <div className="inline-flex rounded-lg bg-white border border-blue-200 p-0.5 shadow-2xs">
                      <button
                        type="button"
                        onClick={() => setWhatsappBillingType('per_message')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                          whatsappBillingType === 'per_message'
                            ? 'bg-blue-600 text-white font-semibold shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Per Messages
                      </button>
                      <button
                        type="button"
                        onClick={() => setWhatsappBillingType('per_month')}
                        className={`px-3 py-1 text-xs font-medium rounded-md transition-all ${
                          whatsappBillingType === 'per_month'
                            ? 'bg-blue-600 text-white font-semibold shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Charges Per Month
                      </button>
                    </div>
                  )}

                  <div className="text-right ml-auto">
                    <div className="text-sm font-bold text-slate-900 font-mono tabular-nums">
                      {formatCurrency(calculatedWhatsappTotal, currency)}
                    </div>
                    <div className="text-[11px] font-mono text-slate-500">
                      {whatsappBillingType === 'per_month'
                        ? 'Flat Monthly Charge'
                        : `${numRate} × ${numMessages.toLocaleString()} = ${calculatedWhatsappTotal.toLocaleString()}`}
                    </div>
                  </div>
                </div>

                {whatsappEnabled && (
                  <>
                    {whatsappBillingType === 'per_month' ? (
                      <div className="p-3.5 bg-white/90 rounded-lg border border-blue-200/80 space-y-1.5">
                        <div className="flex items-center justify-between gap-4 flex-wrap">
                          <div>
                            <label className="block text-xs font-semibold text-slate-800">
                              Monthly WhatsApp Charges ({currency})
                            </label>
                            <span className="text-[11px] text-blue-700 font-medium">
                              Note: Rate × message calculation will NOT appear on the invoice.
                            </span>
                          </div>
                          <div className="flex items-center gap-2">
                            <span className="text-xs text-slate-400 font-mono">
                              {currency}
                            </span>
                            <input
                              type="number"
                              min={0}
                              required={whatsappEnabled && whatsappBillingType === 'per_month'}
                              value={whatsappMonthlyCharges}
                              onChange={(e) =>
                                setWhatsappMonthlyCharges(e.target.value)
                              }
                              placeholder="2500"
                              className="w-32 px-3 py-1.5 text-xs font-mono font-semibold text-right rounded-lg border border-slate-200 bg-white focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Rate per message ({currency})
                          </label>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            required={whatsappEnabled && whatsappBillingType === 'per_message'}
                            value={whatsappRate}
                            onChange={(e) => setWhatsappRate(e.target.value)}
                            placeholder="0.50"
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 bg-white focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-500 mb-1">
                            Number of messages
                          </label>
                          <input
                            type="number"
                            step="1"
                            min={0}
                            required={whatsappEnabled && whatsappBillingType === 'per_message'}
                            value={whatsappMessages}
                            onChange={(e) => setWhatsappMessages(e.target.value)}
                            placeholder="20000"
                            className="w-full px-3 py-1.5 text-xs font-mono rounded-lg border border-slate-200 bg-white focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>

              {/* 3. Chatbot Charges */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/50 flex items-center justify-between gap-4">
                <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={chatbotEnabled}
                    onChange={(e) => setChatbotEnabled(e.target.checked)}
                    className="rounded-full text-blue-600 focus:ring-blue-500"
                  />
                  <span>Chatbot Charges</span>
                </label>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-400 font-mono">
                    {currency}
                  </span>
                  <input
                    type="number"
                    min={0}
                    required={chatbotEnabled}
                    disabled={!chatbotEnabled}
                    value={chatbotCharges}
                    onChange={(e) => setChatbotCharges(e.target.value)}
                    placeholder="5000"
                    className="w-28 px-3 py-1.5 text-xs font-mono font-semibold text-right rounded-lg border border-slate-200 bg-white focus:border-blue-600 focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              {/* 4. Partner Payment & Service Commission Breakdown */}
              <div className="p-4 rounded-xl border border-indigo-200 bg-indigo-50/30 space-y-3.5">
                <div className="flex items-center justify-between">
                  <label className="flex items-center gap-2.5 text-xs font-semibold text-indigo-950 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={partnerPaymentEnabled}
                      onChange={(e) => {
                        const next = e.target.checked;
                        setPartnerPaymentEnabled(next);
                        if (next && !partnerId && partners.length > 0) {
                          setPartnerId(partners[0].id);
                        }
                      }}
                      className="rounded-full text-indigo-600 focus:ring-indigo-500"
                    />
                    <div className="flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-indigo-600" />
                      <span>Partner Payment from this {term.singular}</span>
                    </div>
                  </label>
                  {partnerPaymentEnabled && (
                    <div className="text-right">
                      <div className="text-sm font-bold text-indigo-700 font-mono tabular-nums">
                        {formatCurrency(calculatedPartnerTotal, currency)}
                      </div>
                      <div className="text-[11px] text-indigo-500">
                        Total Partner Share
                      </div>
                    </div>
                  )}
                </div>

                {partnerPaymentEnabled && (
                  <div className="space-y-3 pt-1 border-t border-indigo-100">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Select Partner
                      </label>
                      <select
                        value={partnerId}
                        onChange={(e) => setPartnerId(e.target.value)}
                        required={partnerPaymentEnabled}
                        className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white focus:border-indigo-600 focus:outline-none font-medium"
                      >
                        <option value="">-- Choose Partner --</option>
                        {sortedPartners.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name} ({p.phone})
                          </option>
                        ))}
                      </select>
                      {partners.length === 0 && (
                        <p className="text-[11px] text-amber-600 mt-1">
                          No partners created yet. You can add partners in the Partners tab anytime.
                        </p>
                      )}
                    </div>

                    {!softwareProvided && !whatsappEnabled && !chatbotProvided && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800">
                        No services are currently provided to this {term.singular.toLowerCase()}. Enable at least one service above (Software, WhatsApp, or Chatbot) to assign a partner cut.
                      </div>
                    )}

                    {partnerCutCapWarning && (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-200 text-[11px] font-medium text-amber-800">
                        {partnerCutCapWarning}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
                      {/* Partner Software Charges */}
                      <div
                        className={`p-2.5 rounded-lg border ${
                          !softwareProvided || softwareCap <= 0
                            ? 'bg-slate-50/80 border-slate-200 opacity-75'
                            : 'bg-white/80 border-indigo-100'
                        }`}
                      >
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Software Cut ({currency})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={softwareCap}
                          disabled={!softwareProvided || softwareCap <= 0}
                          value={
                            !softwareProvided || softwareCap <= 0
                              ? '0'
                              : partnerSoftwareCharges
                          }
                          onChange={(e) =>
                            handleCappedPartnerCutChange(
                              e.target.value,
                              softwareCap,
                              'Software',
                              setPartnerSoftwareCharges
                            )
                          }
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-200 focus:border-indigo-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                        />
                        <div className="text-[10px] text-slate-500 mt-1 leading-tight">
                          {!softwareProvided ? (
                            <span className="text-slate-400 font-medium">
                              Not available (Software not provided)
                            </span>
                          ) : softwareCap <= 0 ? (
                            <span className="text-amber-700 font-medium">
                              Enter software charges above first
                            </span>
                          ) : (
                            <span>
                              Max allowed: {formatCurrency(softwareCap, currency)}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Partner WhatsApp Per-Message Charges */}
                      <div
                        className={`p-2.5 rounded-lg border ${
                          !whatsappPerMsgProvided || perMessageWhatsappTotal <= 0
                            ? 'bg-slate-50/80 border-slate-200 opacity-75'
                            : 'bg-white/80 border-indigo-100'
                        }`}
                      >
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          WhatsApp Cut (Per Messages) ({currency})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={perMessageWhatsappTotal}
                          disabled={
                            !whatsappPerMsgProvided || perMessageWhatsappTotal <= 0
                          }
                          value={
                            !whatsappPerMsgProvided || perMessageWhatsappTotal <= 0
                              ? '0'
                              : partnerWhatsappPerMessageCharges
                          }
                          onChange={(e) =>
                            handleCappedPartnerCutChange(
                              e.target.value,
                              perMessageWhatsappTotal,
                              'WhatsApp (Per Messages)',
                              setPartnerWhatsappPerMessageCharges
                            )
                          }
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-200 focus:border-indigo-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                        />
                        <div className="text-[10px] text-slate-500 mt-1 leading-tight">
                          {!whatsappEnabled ? (
                            <span className="text-slate-400 font-medium">
                              Not available (WhatsApp not provided)
                            </span>
                          ) : whatsappBillingType !== 'per_message' ? (
                            <span className="text-slate-400 font-medium">
                              Not available (Per-Month mode active)
                            </span>
                          ) : perMessageWhatsappTotal <= 0 ? (
                            <span className="text-amber-700 font-medium">
                              Auto = 0 (Per-message charges = 0)
                            </span>
                          ) : (
                            <span>
                              Max: {formatCurrency(perMessageWhatsappTotal, currency)} · Resets to 0 monthly
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Partner WhatsApp Per-Month Charges */}
                      <div
                        className={`p-2.5 rounded-lg border ${
                          !whatsappPerMonthProvided || perMonthWhatsappTotal <= 0
                            ? 'bg-slate-50/80 border-slate-200 opacity-75'
                            : 'bg-white/80 border-indigo-100'
                        }`}
                      >
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          WhatsApp Cut (Per Month) ({currency})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={perMonthWhatsappTotal}
                          disabled={
                            !whatsappPerMonthProvided || perMonthWhatsappTotal <= 0
                          }
                          value={
                            !whatsappPerMonthProvided || perMonthWhatsappTotal <= 0
                              ? '0'
                              : partnerWhatsappPerMonthCharges
                          }
                          onChange={(e) =>
                            handleCappedPartnerCutChange(
                              e.target.value,
                              perMonthWhatsappTotal,
                              'WhatsApp (Per Month)',
                              setPartnerWhatsappPerMonthCharges
                            )
                          }
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-200 focus:border-indigo-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                        />
                        <div className="text-[10px] text-slate-500 mt-1 leading-tight">
                          {!whatsappEnabled ? (
                            <span className="text-slate-400 font-medium">
                              Not available (WhatsApp not provided)
                            </span>
                          ) : whatsappBillingType !== 'per_month' ? (
                            <span className="text-slate-400 font-medium">
                              Not available (Per-Messages mode active)
                            </span>
                          ) : perMonthWhatsappTotal <= 0 ? (
                            <span className="text-amber-700 font-medium">
                              Enter monthly WhatsApp charges above first
                            </span>
                          ) : (
                            <span>
                              Max: {formatCurrency(perMonthWhatsappTotal, currency)} · Recurring
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Partner Chatbot Charges */}
                      <div
                        className={`p-2.5 rounded-lg border ${
                          !chatbotProvided || chatbotCap <= 0
                            ? 'bg-slate-50/80 border-slate-200 opacity-75'
                            : 'bg-white/80 border-indigo-100'
                        }`}
                      >
                        <label className="block text-[11px] font-medium text-slate-700 mb-1">
                          Chatbot Cut ({currency})
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={chatbotCap}
                          disabled={!chatbotProvided || chatbotCap <= 0}
                          value={
                            !chatbotProvided || chatbotCap <= 0
                              ? '0'
                              : partnerChatbotCharges
                          }
                          onChange={(e) =>
                            handleCappedPartnerCutChange(
                              e.target.value,
                              chatbotCap,
                              'Chatbot',
                              setPartnerChatbotCharges
                            )
                          }
                          placeholder="0"
                          className="w-full px-2.5 py-1.5 text-xs font-mono font-semibold rounded-lg border border-slate-200 focus:border-indigo-600 focus:outline-none disabled:bg-slate-100 disabled:text-slate-400 disabled:cursor-not-allowed"
                        />
                        <div className="text-[10px] text-slate-500 mt-1 leading-tight">
                          {!chatbotProvided ? (
                            <span className="text-slate-400 font-medium">
                              Not available (Chatbot not provided)
                            </span>
                          ) : chatbotCap <= 0 ? (
                            <span className="text-amber-700 font-medium">
                              Enter chatbot charges above first
                            </span>
                          ) : (
                            <span>
                              Max allowed: {formatCurrency(chatbotCap, currency)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-lg bg-indigo-100/60 text-xs">
                      <span className="text-slate-600">
                        Net Revenue Retained (After Partner):
                      </span>
                      <span className="font-mono font-bold text-indigo-900">
                        {formatCurrency(
                          Math.max(
                            0,
                            calculatedClientTotal - calculatedPartnerTotal
                          ),
                          currency
                        )}
                      </span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-500 mb-1">
                        Partner Payout Note / Detail (Optional)
                      </label>
                      <input
                        type="text"
                        value={partnerNote}
                        onChange={(e) => setPartnerNote(e.target.value)}
                        placeholder="e.g., 20% commission on software & monthly WhatsApp usage"
                        className="w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 bg-white focus:border-indigo-600 focus:outline-none"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Total Amount Bar */}
            <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200 flex items-center justify-between">
              <div>
                <div className="text-sm font-bold text-slate-900">
                  Total Amount
                </div>
                <div className="text-[11px] text-slate-500">
                  Software + WhatsApp + Chatbot Charges
                </div>
              </div>
              <div className="text-xl font-bold text-slate-900 font-mono tabular-nums">
                {formatCurrency(calculatedClientTotal, currency)}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5">
              {editingClientId && (
                <button
                  type="button"
                  onClick={() => {
                    const target = clients.find(
                      (c) => c.id === editingClientId
                    );
                    if (target) setDeleteModalClient(target);
                  }}
                  className="px-4 py-2.5 bg-rose-50 hover:bg-rose-100 text-rose-600 font-semibold text-sm rounded-lg transition-colors flex items-center gap-1.5"
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete {term.singular}</span>
                </button>
              )}
              <button
                type="submit"
                className="px-6 py-2.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm rounded-lg transition-colors"
              >
                Save {term.singular}
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Existing Clients Quick Edit List */}
        <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6">
          <h2 className="text-sm font-bold text-slate-900 mb-1">
            Saved {term.plural} ({clients.length})
          </h2>
          <p className="text-xs text-slate-500 mb-4">
            Click any {term.singular.toLowerCase()} below to edit their saved charges, WhatsApp rate, or message count.
          </p>

          {clients.length === 0 ? (
            <div className="py-10 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-xl">
              No {term.plural.toLowerCase()} added yet. Fill out the form on the left to add your first {term.singular.toLowerCase()}.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 max-h-[500px] overflow-y-auto">
              {[...clients]
                .sort((a, b) => a.name.localeCompare(b.name))
                .map((c) => {
                const monthRec = getOrComputeMonthlyRecord(c, selectedMonth);
                const monthlyTotal = monthRec.currentMonthTotal;
                const partnerAssigned =
                  (monthRec.partnerPaymentEnabled ?? c.partnerPaymentEnabled) &&
                  (monthRec.partnerName || c.partnerName || monthRec.partnerId || c.partnerId);
                const partnerCutDisplay =
                  monthRec.partnerTotalPayment ?? c.partnerTotalPayment ?? 0;
                return (
                  <div
                    key={c.id}
                    className="py-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="text-xs font-semibold text-slate-900 flex items-center gap-1.5 flex-wrap">
                        <span>{c.name}</span>
                        {partnerAssigned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                            <Users className="w-2.5 h-2.5" />
                            <span>
                              {monthRec.partnerName || c.partnerName || 'Partner'}:{' '}
                              {formatCurrency(partnerCutDisplay, currency)}
                            </span>
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {monthRec.whatsappBillingType === 'per_month'
                          ? `WhatsApp: ${formatCurrency(monthRec.whatsappCharges, currency)}/mo`
                          : `WhatsApp: ${monthRec.whatsappRate} × ${monthRec.whatsappMessages.toLocaleString()}`}{' '}
                        ·{' '}
                        <span className="font-mono font-semibold text-slate-700">
                          {formatCurrency(monthlyTotal, currency)}/mo
                        </span>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => loadClientIntoForm(c)}
                        className="px-2.5 py-1.5 text-xs font-medium text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center gap-1"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Edit</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteModalClient(c)}
                        title={`Delete ${term.singular}`}
                        className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {deleteModalClient && (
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
                    Are you sure you want to delete{' '}
                    <strong>{deleteModalClient.name}</strong>?
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteModalClient(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (editingClientId === deleteModalClient.id) {
                      resetClientForm();
                    }
                    onDeleteClient(deleteModalClient.id);
                    setDeleteModalClient(null);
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

  // 6 & 7. CHECK & BALANCE + MAKE PAYMENT MODAL
  if (activeTab === 'check-balance') {
    const activeModalRecord = paymentModalClient
      ? getOrComputeMonthlyRecord(paymentModalClient, selectedMonth)
      : null;

    const isModalPerMonth = modalWhatsappBillingType === 'per_month';

    const modalWhatsappTotal = isModalPerMonth
      ? Number(modalWhatsappMonthlyCharges) || 0
      : Math.round(
          (Number(modalWhatsappRate) || 0) * (Number(modalWhatsappMessages) || 0)
        );
    const modalCurrentMonthTotal =
      (Number(modalSoftwareCharges) || 0) +
      modalWhatsappTotal +
      (Number(modalChatbotCharges) || 0);
    const modalGrandTotal =
      modalCurrentMonthTotal + (activeModalRecord?.previousDues || 0);
    const enteredPayNum = Number(paymentInputAmount) || 0;
    const previewNewTotalPaid = activeModalRecord
      ? activeModalRecord.amountPaid + enteredPayNum
      : 0;
    const previewRemainingAfterPay = activeModalRecord
      ? modalGrandTotal < 0
        ? modalGrandTotal - previewNewTotalPaid
        : Math.max(0, modalGrandTotal - previewNewTotalPaid)
      : 0;

    const unpaidInstitutesList = ledgerRows.filter(
      ({ record }) => record.status === 'Unpaid' || record.remainingDues > 0
    );

    const handleBatchDownloadUnpaidPdfs = async (
      list: Array<{ client: ClientEntity; record: MonthlyLedgerRecord }>
    ) => {
      setIsBatchDownloadingUnpaid(true);
      for (let i = 0; i < list.length; i++) {
        const item = list[i];
        onQuickDownloadInvoice(item.client.id, selectedMonth);
        await new Promise((r) => setTimeout(r, 600));
      }
      setIsBatchDownloadingUnpaid(false);
    };

    const handleCopyOverdueSummary = (
      list: Array<{ client: ClientEntity; record: MonthlyLedgerRecord }>
    ) => {
      const summary = [
        `*${company.name || 'InvoicePro'} — Overdue Invoices Summary (${selectedMonth})*`,
        `Total Unpaid ${term.plural}: ${list.length}`,
        `Total Pending Dues: ${formatCurrency(
          list.reduce((s, u) => s + u.record.remainingDues, 0),
          currency
        )}`,
        `--------------------------------`,
        ...list.map(
          (u, i) =>
            `${i + 1}. *${u.client.name}* (${u.client.phone || 'No Phone'})\n   Bill: ${formatCurrency(
              u.record.totalAmount,
              currency
            )} | Due: *${formatCurrency(
              u.record.remainingDues,
              currency
            )}* | Status: ${u.record.status}`
        ),
      ].join('\n\n');
      navigator.clipboard.writeText(summary);
      setUnpaidBatchCopied(true);
      setTimeout(() => setUnpaidBatchCopied(false), 2500);
    };

    const getOverdueReminderText = (
      client: ClientEntity,
      record: MonthlyLedgerRecord
    ) => {
      const primaryQr = company.qrCodes?.[0];
      const bankDetails = [
        primaryQr?.bankName ? `Bank: ${primaryQr.bankName}` : '',
        primaryQr?.accountTitle ? `Account Title: ${primaryQr.accountTitle}` : '',
        primaryQr?.accountNumber ? `A/C Number: ${primaryQr.accountNumber}` : '',
        company.phone ? `Helpline: ${company.phone}` : '',
      ]
        .filter(Boolean)
        .join('\n');

      return (
        `*Dear ${client.name},*\n\n` +
        `This is a gentle invoice reminder for *${selectedMonth}* from *${company.name || 'InvoicePro'}*.\n\n` +
        `• Invoice No: #${record.invoiceNumber.replace(/^#/, '')}\n` +
        `• Software Charges: ${formatCurrency(record.softwareCharges, currency)}\n` +
        (record.whatsappCharges > 0
          ? `• WhatsApp Charges: ${formatCurrency(record.whatsappCharges, currency)}\n`
          : '') +
        (record.chatbotCharges > 0
          ? `• Chatbot Charges: ${formatCurrency(record.chatbotCharges, currency)}\n`
          : '') +
        (record.previousDues > 0
          ? `• Previous Dues: ${formatCurrency(record.previousDues, currency)}\n`
          : '') +
        `• Total Amount: ${formatCurrency(record.totalAmount, currency)}\n` +
        `• Amount Paid: ${formatCurrency(record.amountPaid, currency)}\n` +
        `*• Remaining Balance Due: ${formatCurrency(record.remainingDues, currency)}*\n` +
        (record.dueDate ? `• Due Date: ${record.dueDate}\n` : '') +
        (bankDetails ? `\n*Payment Details:*\n${bankDetails}\n` : '') +
        `\nKindly clear the remaining balance at your earliest convenience. Thank you!`
      );
    };

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-slate-900">
              Check &amp; Balance
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Financial tracking, payment statuses, and remaining dues for active{' '}
              {term.plural.toLowerCase()}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              value={cbPeriodFilter}
              onChange={(e) => {
                const val = e.target.value as typeof cbPeriodFilter;
                setCbPeriodFilter(val);
                const currentMonth = getCurrentMonthLabel();
                if (val === 'This Month') {
                  setSelectedMonth(currentMonth);
                } else if (val === 'Previous Month') {
                  setSelectedMonth(getPreviousMonthName(currentMonth));
                }
              }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              <option value="This Month">This Month</option>
              <option value="Previous Month">Previous Month</option>
              <option value="Custom Month">Custom Month</option>
              <option value="Yearly">Yearly</option>
            </select>

            <select
              value={selectedMonth}
              onChange={(e) => {
                setCbPeriodFilter('Custom Month');
                setSelectedMonth(e.target.value);
              }}
              className="px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 bg-white text-slate-800 focus:border-blue-600 focus:outline-none"
            >
              {dynamicMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* 5 Summary Cards */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">
              Paid {term.plural}
            </div>
            <div className="text-2xl font-bold text-emerald-600 font-mono tabular-nums mt-1">
              {paidCount}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-rose-200 bg-rose-50/20 p-4">
            <div className="text-xs font-medium text-slate-600">
              Unpaid {term.plural}
            </div>
            <div className="text-2xl font-bold text-rose-600 font-mono tabular-nums mt-1">
              {unpaidCount}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-amber-200 bg-amber-50/20 p-4">
            <div className="text-xs font-medium text-slate-600">
              Partially Paid
            </div>
            <div className="text-2xl font-bold text-amber-600 font-mono tabular-nums mt-1">
              {partialCount}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 p-4">
            <div className="text-xs font-medium text-slate-500">
              Monthly Revenue (Collected)
            </div>
            <div className="text-lg sm:text-xl font-bold text-emerald-600 font-mono tabular-nums mt-1">
              {formatCurrency(totalCollected * periodMultiplier, currency)}{' '}
              <span className="text-xs font-semibold text-slate-400">
                / {formatCurrency(totalAmountToBeCollected * periodMultiplier, currency)}
              </span>
            </div>
            <div className="text-[10px] text-slate-500 mt-0.5">
              Out of {formatCurrency(totalAmountToBeCollected * periodMultiplier, currency)} to be collected
            </div>
          </div>

          <div className="bg-white rounded-xl border border-rose-200 bg-rose-50/20 p-4 col-span-2 sm:col-span-1">
            <div className="text-xs font-medium text-slate-600">Total Dues</div>
            <div className="text-xl font-bold text-rose-600 font-mono tabular-nums mt-1">
              {formatCurrency(totalDues * periodMultiplier, currency)}
            </div>
          </div>
        </div>

        {/* Search & Status Filter Bar */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="relative flex-1 min-w-[220px] max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={cbSearch}
                onChange={(e) => setCbSearch(e.target.value)}
                placeholder={`Search ${term.singular.toLowerCase()}...`}
                className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
                {(['All', 'Paid', 'Partially Paid', 'Unpaid', 'With Dues'] as const).map(
                  (st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCbStatusFilter(st)}
                      className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        cbStatusFilter === st
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {st}
                    </button>
                  )
                )}
              </div>

              {/* Option to Send Invoices to Unpaid Institutes */}
              <button
                type="button"
                onClick={() => {
                  setCbStatusFilter('Unpaid');
                  setShowSendUnpaidModal(true);
                }}
                className={`px-3.5 py-1.5 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 shadow-xs transition-all whitespace-nowrap ${
                  cbStatusFilter === 'Unpaid' || cbStatusFilter === 'With Dues'
                    ? 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white ring-2 ring-emerald-500/30'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                }`}
                title={`Send invoices to unpaid ${term.plural.toLowerCase()}`}
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send Invoices to Unpaid ({unpaidCount})</span>
              </button>
            </div>
          </div>

          {/* Active Banner for Unpaid / With Dues filter */}
          {(cbStatusFilter === 'Unpaid' || cbStatusFilter === 'With Dues') && (
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-3.5 bg-gradient-to-r from-rose-50/90 via-amber-50/60 to-emerald-50/60 rounded-xl border border-rose-200 shadow-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-lg bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
                  <AlertCircle className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-bold text-slate-900">
                    {filteredLedgerRows.length} {cbStatusFilter === 'Unpaid' ? 'Unpaid' : 'Pending Due'} {term.plural} for {selectedMonth}
                  </div>
                  <div className="text-[11px] text-slate-600">
                    Total pending dues:{' '}
                    <span className="font-mono font-bold text-rose-600">
                      {formatCurrency(
                        filteredLedgerRows.reduce(
                          (sum, r) => sum + r.record.remainingDues * periodMultiplier,
                          0
                        ),
                        currency
                      )}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-2 w-full sm:w-auto">
                <button
                  type="button"
                  onClick={() => setShowSendUnpaidModal(true)}
                  className="flex-1 sm:flex-none px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-lg shadow-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Send Invoices ({filteredLedgerRows.length})</span>
                </button>
              </div>
            </div>
          )}

          {/* Check & Balance Table */}
          {filteredLedgerRows.length === 0 ? (
            <div className="py-12 text-center space-y-3">
              <p className="text-xs text-slate-500">
                No active {term.plural.toLowerCase()} found. Add a{' '}
                {term.singular.toLowerCase()} to start tracking monthly payments and dues.
              </p>
              <button
                type="button"
                onClick={() => {
                  resetClientForm();
                  setActiveTab('add-client');
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg inline-flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add {term.singular}</span>
              </button>
            </div>
          ) : (
            <>
              {/* Mobile Card View (Easy on Phones & All Touch Devices) */}
              <div className="block md:hidden space-y-3.5">
                {filteredLedgerRows.map(({ client, record }) => {
                  const hasDues = record.remainingDues > 0;
                  return (
                    <div
                      key={client.id}
                      className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs space-y-3"
                    >
                      {/* Header: School Name, Phone & Status Badge */}
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-bold text-sm text-slate-900 truncate">
                              {client.name}
                            </span>
                            {(record.partnerPaymentEnabled || client.partnerPaymentEnabled) && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200">
                                <Users className="w-2.5 h-2.5" />
                                <span>{record.partnerName || client.partnerName || 'Partner'}</span>
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-0.5">{client.phone}</div>
                        </div>

                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                            record.status === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : record.status === 'Partially Paid'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              record.status === 'Paid'
                                ? 'bg-emerald-600'
                                : record.status === 'Partially Paid'
                                ? 'bg-amber-500'
                                : 'bg-rose-600'
                            }`}
                          />
                          <span>{record.status}</span>
                        </span>
                      </div>

                      {/* Fee Structure Breakdown: Software, WhatsApp, Chatbot */}
                      <div className="grid grid-cols-3 gap-2 bg-slate-50/80 p-2.5 rounded-lg text-xs border border-slate-100">
                        <div>
                          <div className="text-[10px] font-medium text-blue-900">Software</div>
                          <div className="font-mono font-bold text-slate-900 mt-0.5">
                            {formatCurrency(record.softwareCharges * periodMultiplier, currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-medium text-emerald-900">WhatsApp</div>
                          <div className="font-mono font-bold text-slate-900 mt-0.5 truncate" title={String(record.whatsappCharges)}>
                            {formatCurrency(record.whatsappCharges * periodMultiplier, currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] font-medium text-purple-900">Chatbot</div>
                          <div className="font-mono font-bold text-slate-900 mt-0.5">
                            {formatCurrency(record.chatbotCharges * periodMultiplier, currency)}
                          </div>
                        </div>
                      </div>

                      {/* Financial Totals: Total, Paid, Dues */}
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                        <div>
                          <div className="text-[10px] text-slate-400">Total Bill</div>
                          <div className="font-mono font-bold text-slate-900 text-sm">
                            {formatCurrency(record.totalAmount * periodMultiplier, currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">Paid</div>
                          <div className="font-mono font-bold text-emerald-700 text-sm">
                            {formatCurrency(record.amountPaid * periodMultiplier, currency)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[10px] text-slate-400">Dues</div>
                          <div className={`font-mono font-bold text-sm ${hasDues ? 'text-rose-600' : 'text-emerald-600'}`}>
                            {formatCurrency(record.remainingDues * periodMultiplier, currency)}
                          </div>
                        </div>
                      </div>

                      {/* Mobile Touch Action Row */}
                      <div className="flex items-center gap-2 pt-1 flex-wrap sm:flex-nowrap">
                        <button
                          type="button"
                          onClick={() => {
                            onQuickWhatsAppInvoice(client.id, selectedMonth);
                            setUnpaidSentMap((prev) => ({ ...prev, [client.id]: true }));
                          }}
                          title={`Send Invoice to ${client.name} via WhatsApp`}
                          className={`py-2 px-3 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-xs border ${
                            unpaidSentMap[client.id]
                              ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                              : hasDues || record.status === 'Unpaid'
                              ? 'bg-emerald-600 text-white hover:bg-emerald-700 active:bg-emerald-800 border-emerald-600'
                              : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200'
                          }`}
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>{unpaidSentMap[client.id] ? 'Sent ✓' : 'Send Invoice'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => openPaymentModalForClient(client)}
                          className={`flex-1 py-2 px-3 text-xs font-bold rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-xs whitespace-nowrap ${
                            !hasDues
                              ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                              : 'bg-blue-600 text-white hover:bg-blue-700 active:bg-blue-800'
                          }`}
                        >
                          <CreditCard className="w-3.5 h-3.5" />
                          <span>{hasDues ? 'Make Payment' : 'Adjust / Pay'}</span>
                        </button>
                        {onUndoLastClientPayment &&
                          ((record.payments && record.payments.length > 0) ||
                            record.amountPaid !== 0) && (
                            <button
                              type="button"
                              onClick={() =>
                                setUndoPaymentConfirmTarget({
                                  client,
                                  month: selectedMonth,
                                  record,
                                  lastTx: record.payments?.[0],
                                })
                              }
                              title={`Undo Last Payment for ${client.name}`}
                              className="py-2 px-2.5 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 active:bg-amber-200 border border-amber-200 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>Undo</span>
                            </button>
                          )}
                        <button
                          type="button"
                          onClick={() =>
                            onGenerateInvoiceWithCharges(
                              client.id,
                              selectedMonth,
                              record.softwareCharges,
                              record.whatsappRate,
                              record.whatsappMessages,
                              record.chatbotCharges
                            )
                          }
                          title="Invoice Editor"
                          className="p-2.5 text-slate-600 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 rounded-lg transition-colors"
                        >
                          <FileText className="w-4 h-4 text-blue-600" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            downloadSchoolReportPdf({
                              client,
                              record,
                              company,
                              selectedMonth,
                              currency,
                            })
                          }
                          title={`Download ${term.singular} Report PDF`}
                          className="p-2.5 text-slate-600 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 rounded-lg transition-colors"
                        >
                          <Download className="w-4 h-4 text-indigo-600" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setHistoryModalClient(client)}
                          title="Payment History"
                          className="p-2.5 text-slate-600 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 rounded-lg transition-colors"
                        >
                          <History className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteModalClient(client)}
                          title={`Delete ${term.singular}`}
                          className="p-2.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 active:bg-rose-100 rounded-lg transition-colors"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop Table View */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse border border-slate-200 rounded-lg overflow-hidden">
                  <thead>
                    <tr className="bg-slate-50/90 text-[11px] font-semibold text-slate-600">
                      <th className="py-3 px-3.5 border border-slate-200">{term.singular} Name</th>
                      <th className="py-3 px-3 text-right border border-slate-200 bg-blue-50/30 text-blue-900">Software Charges</th>
                      <th className="py-3 px-3 border border-slate-200 bg-emerald-50/30 text-emerald-900">WhatsApp Charges</th>
                      <th className="py-3 px-3 text-right border border-slate-200 bg-purple-50/30 text-purple-900">Chatbot Charges</th>
                      <th className="py-3 px-3 text-right border border-slate-200">Prev. Dues</th>
                      <th className="py-3 px-3 text-right border border-slate-200">Total Amount</th>
                      <th className="py-3 px-3 text-right border border-slate-200">Paid</th>
                      <th className="py-3 px-3 text-right border border-slate-200">Dues</th>
                      <th className="py-3 px-3.5 border border-slate-200">Status</th>
                      <th className="py-3 px-3 text-right border border-slate-200">Action</th>
                    </tr>
                  </thead>
                  <tbody className="text-xs">
                    {filteredLedgerRows.map(({ client, record }) => (
                      <tr
                        key={client.id}
                        className="hover:bg-slate-50/80 transition-colors"
                      >
                        <td className="py-3.5 px-3.5 font-semibold text-slate-900 border border-slate-200">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span>{client.name}</span>
                            {(record.partnerPaymentEnabled || client.partnerPaymentEnabled) && (
                              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-indigo-50 text-indigo-700 border border-indigo-200" title={`Partner: ${record.partnerName || client.partnerName || 'Partner'}`}>
                                <Users className="w-2.5 h-2.5" />
                                <span>{record.partnerName || client.partnerName || 'Partner'}: {formatCurrency(record.partnerTotalPayment ?? client.partnerTotalPayment ?? 0, currency)}</span>
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-normal text-slate-400">
                            {client.phone}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-medium text-slate-800 border border-slate-200 tabular-nums">
                          {formatCurrency(
                            record.softwareCharges * periodMultiplier,
                            currency
                          )}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-slate-600 border border-slate-200 whitespace-nowrap">
                          {record.whatsappBillingType === 'per_month' ||
                          (record.whatsappCharges > 0 &&
                            record.whatsappRate === 0 &&
                            record.whatsappMessages === 0) ? (
                            <span className="font-semibold text-slate-800">
                              {formatCurrency(record.whatsappCharges * periodMultiplier, currency)}
                            </span>
                          ) : (
                            <>
                              {record.whatsappRate} ×{' '}
                              {(record.whatsappMessages * periodMultiplier).toLocaleString()} ={' '}
                              <span className="font-semibold text-slate-800">
                                {formatCurrency(record.whatsappCharges * periodMultiplier, currency)}
                              </span>
                            </>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-medium text-slate-800 border border-slate-200 tabular-nums">
                          {formatCurrency(
                            record.chatbotCharges * periodMultiplier,
                            currency
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-500 border border-slate-200">
                          {record.previousDues > 0 ? (
                            <span className="text-rose-600 font-semibold">
                              {formatCurrency(record.previousDues, currency)}
                            </span>
                          ) : (
                            `${currency} 0`
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-semibold text-slate-900 tabular-nums border border-slate-200">
                          {formatCurrency(
                            record.totalAmount * periodMultiplier,
                            currency
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono text-emerald-700 tabular-nums border border-slate-200">
                          <div>
                            {formatCurrency(
                              record.amountPaid * periodMultiplier,
                              currency
                            )}
                          </div>
                          {record.payments && record.payments.length > 0 && (
                            <div className="text-[10px] font-sans text-slate-500 mt-0.5 leading-tight">
                              {record.payments[0].day
                                ? `${record.payments[0].day}, `
                                : ''}
                              {record.payments[0].date}
                              {record.payments[0].time
                                ? ` · ${record.payments[0].time}`
                                : ''}
                            </div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-right font-mono font-semibold text-rose-600 tabular-nums border border-slate-200">
                          {formatCurrency(
                            record.remainingDues * periodMultiplier,
                            currency
                          )}
                        </td>
                        <td className="py-3.5 px-3.5 border border-slate-200">
                          <span
                            className={`inline-flex items-center gap-1.5 font-semibold text-xs ${
                              record.status === 'Paid'
                                ? 'text-emerald-700'
                                : record.status === 'Partially Paid'
                                ? 'text-amber-700'
                                : 'text-rose-600'
                            }`}
                          >
                            <span
                              className={`w-1.5 h-1.5 rounded-full ${
                                record.status === 'Paid'
                                  ? 'bg-emerald-600'
                                  : record.status === 'Partially Paid'
                                  ? 'bg-amber-500'
                                  : 'bg-rose-600'
                              }`}
                            />
                            <span>{record.status}</span>
                          </span>
                        </td>
                        <td className="py-3.5 px-3 text-right border border-slate-200">
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                onQuickWhatsAppInvoice(client.id, selectedMonth);
                                setUnpaidSentMap((prev) => ({ ...prev, [client.id]: true }));
                              }}
                              title={`Send Invoice to ${client.name} via WhatsApp`}
                              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shadow-xs border ${
                                unpaidSentMap[client.id]
                                  ? 'bg-emerald-100 text-emerald-800 border-emerald-300'
                                  : record.remainingDues > 0 || cbStatusFilter === 'Unpaid' || cbStatusFilter === 'With Dues'
                                  ? 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white border-emerald-600'
                                  : 'bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border-emerald-200'
                              }`}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>{unpaidSentMap[client.id] ? 'Sent ✓' : 'Send Invoice'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openPaymentModalForClient(client)}
                              className={`px-2.5 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
                                record.remainingDues <= 0
                                  ? 'bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200'
                                  : 'text-blue-600 bg-blue-50 hover:bg-blue-100'
                              }`}
                              title="Record payment or enter negative value to adjust dues"
                            >
                              {record.remainingDues <= 0 ? 'Adjust / Pay' : 'Make Payment'}
                            </button>
                            {onUndoLastClientPayment &&
                              ((record.payments && record.payments.length > 0) ||
                                record.amountPaid !== 0) && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setUndoPaymentConfirmTarget({
                                      client,
                                      month: selectedMonth,
                                      record,
                                      lastTx: record.payments?.[0],
                                    })
                                  }
                                  title={`Undo Last Payment for ${client.name}`}
                                  className="px-2 py-1.5 text-xs font-semibold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg transition-colors inline-flex items-center gap-1 whitespace-nowrap"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Undo Pay</span>
                                </button>
                              )}
                            <button
                              type="button"
                              onClick={() =>
                                onGenerateInvoiceWithCharges(
                                  client.id,
                                  selectedMonth,
                                  record.softwareCharges,
                                  record.whatsappRate,
                                  record.whatsappMessages,
                                  record.chatbotCharges
                                )
                              }
                              title="Open in Invoice Editor"
                              className="p-1.5 text-slate-500 hover:text-blue-600 hover:bg-slate-100 rounded-lg transition-colors"
                            >
                              <FileText className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setReportModalClient(client)}
                              title={`View ${term.singular} Report & Ledger`}
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors"
                            >
                              <Eye className="w-4 h-4 text-indigo-600" />
                            </button>
                            <button
                              type="button"
                              onClick={() => downloadSchoolReportPdf({
                                  client,
                                  record,
                                  company,
                                  selectedMonth,
                                  currency
                              })}
                              title={`Download ${term.singular} Report PDF`}
                              className="p-1.5 text-slate-500 hover:text-indigo-600 hover:bg-slate-100 rounded-lg transition-colors"
                            >
                              <Download className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setHistoryModalClient(client)}
                              title="Payment History"
                              className="p-1.5 text-slate-500 hover:text-slate-900 hover:bg-slate-100 rounded-lg transition-colors"
                            >
                              <History className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteModalClient(client)}
                              title={`Delete ${term.singular}`}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </div>

        {/* 7. MAKE PAYMENT MODAL — Pre-filled with saved WhatsApp Rate, Messages, and Charges */}
        {paymentModalClient && activeModalRecord && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-xl space-y-4 max-h-[92vh] overflow-y-auto scrollbar-thin scrollbar-thumb-slate-300 scrollbar-track-transparent">
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Make Payment — {selectedMonth}
                  </h3>
                  <p className="text-sm font-semibold text-blue-600 mt-0.5">
                    {paymentModalClient.name}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setPaymentModalClient(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Pre-filled Monthly Charges & WhatsApp Rate/Messages Verification */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-1 border-b border-slate-200/80">
                  <div className="font-semibold text-slate-800">
                    Monthly Charges &amp; WhatsApp ({term.singular})
                  </div>
                  <div className="inline-flex rounded-lg p-0.5 bg-slate-200/80 text-[11px] font-medium">
                    <button
                      type="button"
                      onClick={() => {
                        setModalWhatsappBillingType('per_month');
                        if (!modalWhatsappMonthlyCharges && modalWhatsappTotal > 0) {
                          setModalWhatsappMonthlyCharges(modalWhatsappTotal);
                          setModalWhatsappRate(modalWhatsappTotal);
                          setModalWhatsappMessages(1);
                        }
                      }}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        isModalPerMonth
                          ? 'bg-white text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Monthly WhatsApp Charges
                    </button>
                    <button
                      type="button"
                      onClick={() => setModalWhatsappBillingType('per_message')}
                      className={`px-2.5 py-1 rounded-md transition-colors ${
                        !isModalPerMonth
                          ? 'bg-white text-slate-900 shadow-xs font-semibold'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Per Message
                    </button>
                  </div>
                </div>

                {isModalPerMonth ? (
                  <div className="p-3 rounded-lg bg-emerald-50/70 border border-emerald-200 space-y-2">
                    <div className="flex items-center justify-between">
                      <label className="block text-[11px] font-bold text-emerald-900">
                        Monthly WhatsApp Charges ({currency})
                      </label>
                      <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded">
                        Fixed Monthly Fee
                      </span>
                    </div>
                    <input
                      type="number"
                      value={modalWhatsappMonthlyCharges || ''}
                      placeholder="Enter WhatsApp billing monthly charges (e.g. 5000)"
                      onChange={(e) => {
                        const val = Number(e.target.value) || 0;
                        setModalWhatsappMonthlyCharges(val);
                        setModalWhatsappRate(val);
                        setModalWhatsappMessages(1);
                      }}
                      className="w-full px-3 py-2 rounded-lg border border-emerald-300 bg-white font-mono text-sm font-bold text-slate-900 focus:border-emerald-600 focus:outline-none"
                    />
                    <div className="flex items-center justify-between text-[11px] text-emerald-700 font-medium pt-0.5">
                      <span>Added to {selectedMonth} payment &amp; balance</span>
                      <span className="font-bold font-mono">
                        + {formatCurrency(modalWhatsappTotal, currency)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">
                          WhatsApp Rate per Message
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={modalWhatsappRate}
                          onChange={(e) =>
                            setModalWhatsappRate(Number(e.target.value) || 0)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-slate-500 mb-1">
                          Number of WhatsApp Messages
                        </label>
                        <input
                          type="number"
                          step="1"
                          min={0}
                          value={modalWhatsappMessages}
                          onChange={(e) =>
                            setModalWhatsappMessages(Number(e.target.value) || 0)
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between text-[11px] text-blue-700 bg-blue-50 px-3 py-1.5 rounded-lg font-mono">
                      <span>
                        WhatsApp ({modalWhatsappRate} ×{' '}
                        {modalWhatsappMessages.toLocaleString()}) · {selectedMonth} only
                      </span>
                      <span className="font-bold">
                        {formatCurrency(modalWhatsappTotal, currency)}
                      </span>
                    </div>
                  </>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Software Charges ({currency})
                    </label>
                    <input
                      type="number"
                      value={modalSoftwareCharges}
                      onChange={(e) =>
                        setModalSoftwareCharges(Number(e.target.value) || 0)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Chatbot Charges ({currency})
                    </label>
                    <input
                      type="number"
                      value={modalChatbotCharges}
                      onChange={(e) =>
                        setModalChatbotCharges(Number(e.target.value) || 0)
                      }
                      className="w-full px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white font-mono text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Partner Payout Info if enabled */}
              {(activeModalRecord.partnerPaymentEnabled ||
                paymentModalClient.partnerPaymentEnabled) && (() => {
                const liveSplit = syncPartnerWhatsappSplitForMonth(
                  activeModalRecord,
                  paymentModalClient,
                  isModalPerMonth ? 'per_month' : 'per_message',
                  modalWhatsappTotal,
                  modalSoftwareCharges,
                  modalChatbotCharges
                );
                return (
                  <div className="p-3 rounded-xl bg-indigo-50/80 border border-indigo-200 text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold text-indigo-950">
                      <span className="flex items-center gap-1.5">
                        <Users className="w-3.5 h-3.5 text-indigo-600" />
                        <span>Partner: {activeModalRecord.partnerName || paymentModalClient.partnerName || 'Assigned Partner'}</span>
                      </span>
                      <span className="font-mono text-indigo-700">
                        Payout: {liveSplit.partnerTotalPayment === 0 ? `${currency} 0` : formatCurrency(liveSplit.partnerTotalPayment, currency)}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 flex items-center justify-between">
                      <span>
                        Breakdown: Software ({formatCurrency(liveSplit.partnerSoftwareCharges, currency)}) · WA Per-Msg ({formatCurrency(liveSplit.partnerWhatsappPerMessageCharges, currency)}) · WA Per-Mo ({formatCurrency(liveSplit.partnerWhatsappPerMonthCharges, currency)}) · Chatbot ({formatCurrency(liveSplit.partnerChatbotCharges, currency)})
                      </span>
                    </div>
                  </div>
                );
              })()}

              <div className="space-y-2 text-xs border-t border-b border-slate-100 py-3">
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Total Amount</span>
                  <span className="font-mono font-bold text-slate-900 text-sm">
                    {formatCurrency(modalGrandTotal, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Already Paid</span>
                  <span className="font-mono font-semibold text-slate-700">
                    {formatCurrency(activeModalRecord.amountPaid, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-emerald-700 font-semibold">
                    New Total Paid (Already + Now)
                  </span>
                  <span className="font-mono font-bold text-emerald-700 text-sm">
                    {formatCurrency(previewNewTotalPaid, currency)}
                  </span>
                </div>
                <div className="p-3 rounded-xl bg-rose-50 flex items-center justify-between">
                  <span className="font-bold text-rose-600">
                    Remaining Dues
                  </span>
                  <span className="font-mono font-bold text-rose-600 text-sm">
                    {formatCurrency(previewRemainingAfterPay, currency)}
                  </span>
                </div>

                {activeModalRecord.payments &&
                  activeModalRecord.payments.length > 0 && (
                    <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1.5 mt-2">
                      <div className="flex items-center justify-between gap-2">
                        <div className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                          Previous Payments in {selectedMonth} (
                          {activeModalRecord.payments.length})
                        </div>
                        {onUndoLastClientPayment && (
                          <button
                            type="button"
                            onClick={() =>
                              setUndoPaymentConfirmTarget({
                                client: paymentModalClient,
                                month: selectedMonth,
                                record: activeModalRecord,
                                lastTx: activeModalRecord.payments[0],
                              })
                            }
                            className="px-2 py-0.5 text-[10px] font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded inline-flex items-center gap-1"
                          >
                            <RotateCcw className="w-2.5 h-2.5" />
                            <span>Undo Last Payment</span>
                          </button>
                        )}
                      </div>
                      <div className="max-h-24 overflow-y-auto divide-y divide-slate-200/60">
                        {activeModalRecord.payments.map((tx, idx) => (
                          <div
                            key={tx.id || idx}
                            className="py-1 flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="text-slate-600 font-mono">
                              {tx.day ? `${tx.day}, ` : ''}
                              {tx.date} · {tx.billingMonth || selectedMonth}
                              {tx.time ? ` · ${tx.time}` : ''} (
                              {tx.paymentFromAccountName || tx.bankName
                                ? `${tx.paymentFromAccountName || tx.bankName} · `
                                : ''}
                              {tx.method})
                            </span>
                            <span
                              className={`font-mono font-bold ${
                                tx.amount < 0 ? 'text-rose-600' : 'text-emerald-700'
                              }`}
                            >
                              {tx.amount < 0
                                ? `-${formatCurrency(Math.abs(tx.amount), currency)}`
                                : `+${formatCurrency(tx.amount, currency)}`}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
              </div>

              {(() => {
                const currMonthIdx = AVAILABLE_MONTHS.indexOf(selectedMonth);
                const overduePriorMonths = (
                  currMonthIdx > 0 ? AVAILABLE_MONTHS.slice(0, currMonthIdx) : []
                )
                  .map((pm) => ({
                    month: pm,
                    rec: getOrComputeMonthlyRecord(paymentModalClient, pm),
                  }))
                  .filter((item) => item.rec.remainingDues > 0);

                const priorTotalPayNum = Object.entries(priorMonthPaymentsInput).reduce(
                  (sum, [pMonth, pAmtStr]) => {
                    if (overduePriorMonths.some((o) => o.month === pMonth)) {
                      return sum + (Number(pAmtStr) || 0);
                    }
                    return sum;
                  },
                  0
                );
                const totalCombinedPayment = enteredPayNum + priorTotalPayNum;

                return (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const matchedAcc = activeAccounts.find(
                        (a) => a.accountName === selectedBank || a.id === selectedBank
                      );
                      const resolvedAccountName =
                        matchedAcc?.accountName || selectedBank || 'Cash Account';
                      const resolvedAccountId = matchedAcc?.id;
                      const finalWhatsappCharges = isModalPerMonth
                        ? Number(modalWhatsappMonthlyCharges) || 0
                        : modalWhatsappTotal;
                      const finalWhatsappRate = isModalPerMonth
                        ? Number(modalWhatsappMonthlyCharges) || 0
                        : modalWhatsappRate;
                      const finalWhatsappMessages = isModalPerMonth
                        ? 1
                        : modalWhatsappMessages;
                      const finalBillingType = isModalPerMonth
                        ? 'per_month'
                        : 'per_message';

                      const priorPaymentsPayload = Object.entries(priorMonthPaymentsInput)
                        .map(([pMonth, pAmtStr]) => ({
                          month: pMonth,
                          amount: Number(pAmtStr) || 0,
                        }))
                        .filter((p) => p.amount !== 0);

                      onRecordPaymentWithCharges(
                        paymentModalClient.id,
                        selectedMonth,
                        modalSoftwareCharges,
                        finalWhatsappRate,
                        finalWhatsappMessages,
                        modalChatbotCharges,
                        enteredPayNum,
                        paymentMethod,
                        paymentNote.trim(),
                        finalBillingType,
                        finalWhatsappCharges,
                        resolvedAccountId,
                        resolvedAccountName,
                        selectedBank,
                        priorPaymentsPayload
                      );
                      setPaymentModalClient(null);
                    }}
                    className="space-y-4"
                  >
                    {/* 1. Current Month Payment Input */}
                    <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <label className="block text-xs font-bold text-slate-800">
                            Current Month Payment / Adjustment ({selectedMonth})
                          </label>
                          <p className="text-[11px] text-slate-500">
                            Current Charges: {formatCurrency(modalCurrentMonthTotal, currency)} · Paid: {formatCurrency(activeModalRecord.amountPaid, currency)} · You can enter negative values (e.g. -5000) to make dues equal total amount
                          </p>
                        </div>
                        <div className="flex items-center gap-2.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              setPaymentInputAmount(
                                String(
                                  Math.max(
                                    0,
                                    modalCurrentMonthTotal - activeModalRecord.amountPaid
                                  )
                                )
                              )
                            }
                            className="text-[11px] text-blue-600 font-semibold hover:underline"
                          >
                            Pay Full Current Month
                          </button>
                          {activeModalRecord.amountPaid !== 0 && (
                            <button
                              type="button"
                              onClick={() =>
                                setPaymentInputAmount(
                                  String(-activeModalRecord.amountPaid)
                                )
                              }
                              className="text-[11px] text-rose-600 font-semibold hover:underline"
                              title="Enter negative value to set Paid to 0 so Remaining Dues equals Total Amount"
                            >
                              Make Dues = Total ({activeModalRecord.amountPaid > 0 ? '-' : '+'}{formatCurrency(Math.abs(activeModalRecord.amountPaid), currency)})
                            </button>
                          )}
                        </div>
                      </div>
                      <input
                        type="number"
                        step="any"
                        value={paymentInputAmount}
                        onChange={(e) => setPaymentInputAmount(e.target.value)}
                        placeholder={`Enter payment or negative value (e.g. -5000) for ${selectedMonth}`}
                        className="w-full px-3.5 py-2 text-sm font-mono font-bold rounded-xl border border-slate-200 bg-white focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    {/* 2. Overdue Months Payment Inputs (Only shown when dues are remaining) */}
                    {overduePriorMonths.length > 0 && (
                      <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-3">
                        <div className="flex items-center justify-between border-b border-rose-200/80 pb-2">
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                              <span className="text-xs font-bold text-rose-900">
                                Payment for Overdue Months ({overduePriorMonths.length} {overduePriorMonths.length === 1 ? 'Month' : 'Months'} Due)
                              </span>
                            </div>
                            <p className="text-[11px] text-rose-700 mt-0.5">
                              When you make payment of that month dues, the due will also remove from that month.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const fullPrior: Record<string, string> = {};
                              overduePriorMonths.forEach((m) => {
                                fullPrior[m.month] = String(m.rec.remainingDues);
                              });
                              setPriorMonthPaymentsInput(fullPrior);
                            }}
                            className="text-[11px] text-rose-700 font-bold hover:underline shrink-0"
                          >
                            Clear All Prior Dues
                          </button>
                        </div>

                        <div className="space-y-2.5">
                          {overduePriorMonths.map((m) => {
                            const enteredVal = priorMonthPaymentsInput[m.month] ?? '';
                            return (
                              <div
                                key={m.month}
                                className="bg-white p-3 rounded-lg border border-rose-200/80 space-y-1.5"
                              >
                                <div className="flex items-center justify-between text-xs">
                                  <span className="font-bold text-slate-800">
                                    {m.month} Dues
                                  </span>
                                  <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs font-bold text-rose-600">
                                      Remaining: {formatCurrency(m.rec.remainingDues, currency)}
                                    </span>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setPriorMonthPaymentsInput((prev) => ({
                                          ...prev,
                                          [m.month]: String(m.rec.remainingDues),
                                        }))
                                      }
                                      className="text-[10px] text-blue-600 font-semibold hover:underline"
                                    >
                                      Pay Full
                                    </button>
                                  </div>
                                </div>
                                <input
                                  type="number"
                                  step="any"
                                  value={enteredVal}
                                  onChange={(e) => {
                                    const val = e.target.value;
                                    setPriorMonthPaymentsInput((prev) => ({
                                      ...prev,
                                      [m.month]: val,
                                    }));
                                  }}
                                  placeholder={`Enter amount to pay or adjust towards ${m.month} dues`}
                                  className="w-full px-3 py-1.5 text-xs font-mono font-bold rounded-lg border border-slate-200 focus:border-rose-500 focus:outline-none"
                                />
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* 3. Combined Total Summary */}
                    <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between">
                      <div>
                        <div className="text-[11px] font-semibold text-emerald-800">
                          Total Payment Now (Current Month + Prior Dues)
                        </div>
                        <div className="text-[10px] text-emerald-600">
                          {formatCurrency(enteredPayNum, currency)} ({selectedMonth}) + {formatCurrency(priorTotalPayNum, currency)} (Prior Dues)
                        </div>
                      </div>
                      <div className="text-base font-bold font-mono text-emerald-700">
                        {formatCurrency(totalCombinedPayment, currency)}
                      </div>
                    </div>

                {/* Payment From Account Selection */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      Payment Method
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => {
                        const m = e.target.value as PaymentTransaction['method'];
                        setPaymentMethod(m);
                        if (m === 'Cash') {
                          setSelectedBank('');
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
                        Payment From Account {paymentMethod !== 'Cash' && <span className="text-rose-500">*</span>}
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          setPaymentModalClient(null);
                          setActiveTab('accounts');
                        }}
                        className="text-[10px] text-blue-600 hover:underline font-semibold"
                      >
                        + Manage Accounts
                      </button>
                    </div>
                    <select
                      required={paymentMethod !== 'Cash'}
                      value={selectedBank}
                      onChange={(e) => {
                        const b = e.target.value;
                        setSelectedBank(b);
                      }}
                      className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 bg-white font-medium"
                    >
                      <option value="">
                        {paymentMethod === 'Cash' ? 'None (Cash Payment)' : 'Select Account'}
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
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    Reference / Transaction Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={paymentNote}
                    onChange={(e) => setPaymentNote(e.target.value)}
                    placeholder="e.g. Monthly school payment, Trx ID #98234"
                    className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setPaymentModalClient(null)}
                    className="py-2.5 px-4 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="py-2.5 px-4 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors"
                  >
                    Confirm Payment
                  </button>
                </div>
              </form>
            );
          })()}
            </div>
          </div>
        )}

        {/* Payment History Modal */}
        {historyModalClient && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-6 shadow-xl space-y-4">
              <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Payment History — {historyModalClient.name}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Complete chronological payment ledger with Day, Date, Month &amp; Time
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryModalClient(null)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="max-h-80 overflow-y-auto text-xs">
                {Object.values(historyModalClient.monthlyRecords).flatMap(
                  (rec) => rec.payments
                ).length === 0 ? (
                  <div className="py-8 text-center text-slate-400">
                    No payments recorded yet for {historyModalClient.name}.
                  </div>
                ) : (
                  <div className="overflow-x-auto border border-slate-200 rounded-xl">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                          <th className="py-2.5 px-3">#</th>
                          <th className="py-2.5 px-3">Day</th>
                          <th className="py-2.5 px-3">Date</th>
                          <th className="py-2.5 px-3">Month</th>
                          <th className="py-2.5 px-3">Time</th>
                          <th className="py-2.5 px-3">Paid From Account</th>
                          <th className="py-2.5 px-3">Method / Note</th>
                          <th className="py-2.5 px-3 text-right">Amount Paid</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {Object.values(historyModalClient.monthlyRecords)
                          .flatMap((rec) => rec.payments)
                          .map((p, idx, arr) => (
                            <tr key={p.id || idx} className="hover:bg-slate-50/70">
                              <td className="py-2.5 px-3 font-mono text-slate-400">
                                #{arr.length - idx}
                              </td>
                              <td className="py-2.5 px-3 font-medium text-slate-800">
                                {p.day || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-slate-800">
                                {p.date}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-700">
                                {p.billingMonth}
                              </td>
                              <td className="py-2.5 px-3 font-mono text-blue-700 font-medium">
                                {p.time || '—'}
                              </td>
                              <td className="py-2.5 px-3 font-semibold text-slate-800">
                                {p.paymentFromAccountName || p.bankName || '—'}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {p.method}
                                {p.note ? ` · ${p.note}` : ''}
                              </td>
                              <td
                                className={`py-2.5 px-3 text-right font-mono font-bold ${
                                  p.amount < 0 ? 'text-rose-600' : 'text-emerald-600'
                                }`}
                              >
                                {p.amount < 0
                                  ? `-${formatCurrency(Math.abs(p.amount), currency)}`
                                  : `+${formatCurrency(p.amount, currency)}`}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-between pt-2">
                <div>
                  {onUndoLastClientPayment && (() => {
                    const currentMonthRec = getOrComputeMonthlyRecord(
                      historyModalClient,
                      selectedMonth
                    );
                    if (
                      (currentMonthRec.payments && currentMonthRec.payments.length > 0) ||
                      currentMonthRec.amountPaid !== 0
                    ) {
                      return (
                        <button
                          type="button"
                          onClick={() =>
                            setUndoPaymentConfirmTarget({
                              client: historyModalClient,
                              month: selectedMonth,
                              record: currentMonthRec,
                              lastTx: currentMonthRec.payments?.[0],
                            })
                          }
                          className="px-3.5 py-2 text-xs font-bold text-amber-700 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-lg inline-flex items-center gap-1.5"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Undo Last Payment ({selectedMonth})</span>
                        </button>
                      );
                    }
                    return null;
                  })()}
                </div>
                <button
                  type="button"
                  onClick={() => setHistoryModalClient(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}

        {/* School Report & Ledger Modal */}
        {reportModalClient && (() => {
          const clientRecords = AVAILABLE_MONTHS.map((m) => ({
            month: m,
            rec: getOrComputeMonthlyRecord(reportModalClient, m),
          })).filter(
            ({ month, rec }) =>
              rec.currentMonthTotal > 0 ||
              rec.amountPaid > 0 ||
              rec.remainingDues > 0 ||
              month === selectedMonth
          );

          let totalBilled = 0;
          let totalPaid = 0;
          let totalLateCount = 0;
          clientRecords.forEach(({ rec }) => {
            totalBilled += rec.currentMonthTotal;
            totalPaid += rec.amountPaid;
            (rec.payments || []).forEach((p) => {
              if (isPaymentAfterDueDate(p.date, rec.dueDate)) {
                totalLateCount++;
              }
            });
          });
          const latestDues = clientRecords.length > 0
            ? clientRecords[clientRecords.length - 1].rec.remainingDues
            : 0;

          return (
            <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
              <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
                <div className="flex items-start justify-between border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-indigo-50 text-indigo-700 border border-indigo-200">
                        {term.singular} Statement of Account
                      </span>
                    </div>
                    <h3 className="text-lg font-bold text-slate-900 mt-1">
                      {reportModalClient.name}
                    </h3>
                    <p className="text-xs text-slate-500">
                      {[reportModalClient.phone, reportModalClient.address, reportModalClient.ownerName ? `Owner: ${reportModalClient.ownerName}` : '']
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        downloadSchoolReportPdf({
                          client: reportModalClient,
                          company,
                          selectedMonth,
                          currency,
                        })
                      }
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg flex items-center gap-1.5 transition-colors shadow-xs"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Download PDF Report
                    </button>
                    <button
                      type="button"
                      onClick={() => setReportModalClient(null)}
                      className="p-1 text-slate-400 hover:text-slate-600"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>
                </div>

                {/* 4 Summary Cards */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                    <div className="text-[11px] font-medium text-slate-500">Total Billed</div>
                    <div className="text-sm font-bold font-mono text-slate-900 mt-0.5">
                      {formatCurrency(totalBilled, currency)}
                    </div>
                  </div>
                  <div className="p-3 bg-emerald-50/60 rounded-xl border border-emerald-200">
                    <div className="text-[11px] font-medium text-emerald-800">Total Paid</div>
                    <div className="text-sm font-bold font-mono text-emerald-700 mt-0.5">
                      {formatCurrency(totalPaid, currency)}
                    </div>
                  </div>
                  <div className="p-3 bg-rose-50/60 rounded-xl border border-rose-200">
                    <div className="text-[11px] font-medium text-rose-800">Outstanding Dues</div>
                    <div className="text-sm font-bold font-mono text-rose-700 mt-0.5">
                      {formatCurrency(latestDues, currency)}
                    </div>
                  </div>
                  <div className={`p-3 rounded-xl border ${totalLateCount > 0 ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-emerald-50 border-emerald-200 text-emerald-800'}`}>
                    <div className="text-[11px] font-medium">Punctuality</div>
                    <div className="text-xs font-bold mt-0.5">
                      {totalLateCount > 0 ? `${totalLateCount} Late Payment${totalLateCount === 1 ? '' : 's'}` : '100% On-Time'}
                    </div>
                  </div>
                </div>

                {/* Chronological Table */}
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white font-semibold text-[11px]">
                        <th className="py-2.5 px-3">Billing Month</th>
                        <th className="py-2.5 px-3">Due Date</th>
                        <th className="py-2.5 px-3 text-right">Billed</th>
                        <th className="py-2.5 px-3 text-right">Prev Dues</th>
                        <th className="py-2.5 px-3 text-right">Total Due</th>
                        <th className="py-2.5 px-3 text-right">Paid</th>
                        <th className="py-2.5 px-3 text-right">Remaining Dues</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {clientRecords.map(({ month, rec }) => (
                        <React.Fragment key={month}>
                          <tr className="bg-white hover:bg-slate-50/80 font-medium">
                            <td className="py-2 px-3 font-bold text-slate-900">{month}</td>
                            <td className="py-2 px-3 text-slate-500 font-mono text-[11px]">{rec.dueDate || '—'}</td>
                            <td className="py-2 px-3 text-right font-mono">{formatCurrency(rec.currentMonthTotal, currency)}</td>
                            <td className="py-2 px-3 text-right font-mono text-slate-500">{formatCurrency(rec.previousDues, currency)}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-slate-900">{formatCurrency(rec.totalAmount, currency)}</td>
                            <td className="py-2 px-3 text-right font-mono font-bold text-emerald-600">{formatCurrency(rec.amountPaid, currency)}</td>
                            <td className={`py-2 px-3 text-right font-mono font-bold ${rec.remainingDues > 0 ? 'text-rose-600' : 'text-emerald-700'}`}>
                              {formatCurrency(rec.remainingDues, currency)}
                            </td>
                          </tr>
                          {rec.payments && rec.payments.length > 0 && (
                            <tr>
                              <td colSpan={7} className="px-3 py-1.5 bg-slate-50/70">
                                <div className="space-y-1 pl-4 border-l-2 border-indigo-300">
                                  {rec.payments.map((tx, pIdx) => {
                                    const isLate = isPaymentAfterDueDate(tx.date, rec.dueDate);
                                    return (
                                      <div key={tx.id || pIdx} className={`p-1.5 rounded-lg flex items-center justify-between text-[11px] ${isLate ? 'bg-rose-50 text-rose-800 border border-rose-200' : 'bg-white text-slate-700 border border-slate-200/60'}`}>
                                        <div className="flex items-center gap-2">
                                          {isLate ? (
                                            <span className="px-1.5 py-0.5 rounded font-bold bg-rose-600 text-white text-[10px] uppercase tracking-wider flex items-center gap-1">
                                              <AlertTriangle className="w-3 h-3" /> Late Payment
                                            </span>
                                          ) : (
                                            <span className="px-1.5 py-0.5 rounded font-semibold bg-emerald-100 text-emerald-800 text-[10px]">
                                              On-Time
                                            </span>
                                          )}
                                          <span className="font-mono">
                                            Paid on: <strong className={isLate ? 'text-rose-700' : 'text-slate-900'}>{tx.date}</strong> {tx.time ? `· ${tx.time}` : ''}
                                            {isLate && <span className="ml-1 text-rose-600 font-semibold">(Due date was: {rec.dueDate})</span>}
                                          </span>
                                          <span className="text-slate-400">·</span>
                                          <span className="text-slate-600">{tx.paymentFromAccountName || tx.bankName || tx.method}</span>
                                          {tx.note && <span className="text-slate-500 italic">({tx.note})</span>}
                                        </div>
                                        <div className={`font-mono font-bold ${isLate || tx.amount < 0 ? 'text-rose-700' : 'text-emerald-700'}`}>
                                          {tx.amount < 0
                                            ? `-${formatCurrency(Math.abs(tx.amount), currency)}`
                                            : `+${formatCurrency(tx.amount, currency)}`}
                                        </div>
                                      </div>
                                    );
                                  })}
                                </div>
                              </td>
                            </tr>
                          )}
                        </React.Fragment>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="flex justify-end pt-2">
                  <button
                    type="button"
                    onClick={() => setReportModalClient(null)}
                    className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()}

        {deleteModalClient && (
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
                    Are you sure you want to delete{' '}
                    <strong>{deleteModalClient.name}</strong>?
                  </p>
                </div>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteModalClient(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteClient(deleteModalClient.id);
                    setDeleteModalClient(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg"
                >
                  Delete {term.singular}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Undo Last Payment Confirmation Modal */}
        {undoPaymentConfirmTarget && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
              <div className="flex items-start gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-700 flex items-center justify-center shrink-0">
                  <RotateCcw className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Undo Last Payment for {undoPaymentConfirmTarget.client.name}?
                  </h3>
                  <p className="text-xs text-slate-500 mt-1">
                    Billing Month: <strong>{undoPaymentConfirmTarget.month}</strong>
                  </p>
                </div>
              </div>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1.5">
                {undoPaymentConfirmTarget.lastTx ? (
                  <>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Last Payment Amount:</span>
                      <span className="font-mono font-bold text-slate-900">
                        {undoPaymentConfirmTarget.lastTx.amount < 0
                          ? `-${formatCurrency(Math.abs(undoPaymentConfirmTarget.lastTx.amount), currency)}`
                          : formatCurrency(undoPaymentConfirmTarget.lastTx.amount, currency)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Date &amp; Time:</span>
                      <span className="font-mono text-slate-700">
                        {undoPaymentConfirmTarget.lastTx.date}
                        {undoPaymentConfirmTarget.lastTx.time
                          ? ` · ${undoPaymentConfirmTarget.lastTx.time}`
                          : ''}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-slate-500">Method / Account:</span>
                      <span className="text-slate-700 font-medium">
                        {undoPaymentConfirmTarget.lastTx.paymentFromAccountName ||
                          undoPaymentConfirmTarget.lastTx.bankName ||
                          undoPaymentConfirmTarget.lastTx.method}
                      </span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between">
                    <span className="text-slate-500">Paid Amount to Revert:</span>
                    <span className="font-mono font-bold text-slate-900">
                      {formatCurrency(undoPaymentConfirmTarget.record.amountPaid, currency)}
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setUndoPaymentConfirmTarget(null)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onUndoLastClientPayment && undoPaymentConfirmTarget) {
                      onUndoLastClientPayment(
                        undoPaymentConfirmTarget.client.id,
                        undoPaymentConfirmTarget.month
                      );
                    }
                    setUndoPaymentConfirmTarget(null);
                    setPaymentModalClient(null);
                    setHistoryModalClient(null);
                  }}
                  className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg inline-flex items-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Yes, Undo Last Payment</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 8. SEND INVOICES TO UNPAID INSTITUTES MODAL */}
        {showSendUnpaidModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-3xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] flex flex-col">
              {/* Header */}
              <div className="flex items-start justify-between pb-3 border-b border-slate-200/80 shrink-0">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                      <AlertCircle className="w-3 h-3" />
                      Unpaid Invoices Filter
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      {selectedMonth}
                    </span>
                  </div>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 mt-1">
                    Send Invoices to Unpaid {term.plural}
                  </h3>
                  <p className="text-xs text-slate-500">
                    Dispatch official PDF invoices and payment reminders to all institutes with pending dues.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSendUnpaidModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* Summary Stats & Batch Actions */}
              <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-3 shrink-0">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center text-xs">
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                    <div className="text-[10px] text-slate-500 font-medium">Unpaid {term.plural}</div>
                    <div className="font-bold text-base text-rose-600 font-mono mt-0.5">
                      {unpaidInstitutesList.length}
                    </div>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                    <div className="text-[10px] text-slate-500 font-medium">Total Pending Dues</div>
                    <div className="font-bold text-base text-rose-600 font-mono mt-0.5">
                      {formatCurrency(
                        unpaidInstitutesList.reduce((sum, r) => sum + r.record.remainingDues, 0),
                        currency
                      )}
                    </div>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                    <div className="text-[10px] text-slate-500 font-medium">Invoices Sent</div>
                    <div className="font-bold text-base text-emerald-600 font-mono mt-0.5">
                      {unpaidInstitutesList.filter((u) => unpaidSentMap[u.client.id]).length} / {unpaidInstitutesList.length}
                    </div>
                  </div>
                  <div className="bg-white p-2.5 rounded-lg border border-slate-200/80">
                    <div className="text-[10px] text-slate-500 font-medium">Due Date</div>
                    <div className="font-bold text-xs text-slate-800 mt-1 truncate">
                      {getDueDateForMonth(selectedMonth)}
                    </div>
                  </div>
                </div>

                {/* Quick batch toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-200/80">
                  <div className="text-[11px] text-slate-600">
                    Click <strong className="text-emerald-700">Send via WhatsApp</strong> to send official PDF invoice directly to the school.
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleCopyOverdueSummary(unpaidInstitutesList)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-white hover:bg-slate-100 border border-slate-200 rounded-lg inline-flex items-center gap-1.5 transition-colors"
                    >
                      {unpaidBatchCopied ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                          <span className="text-emerald-600 font-bold">List Copied!</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-500" />
                          <span>Copy Overdue List</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={isBatchDownloadingUnpaid || unpaidInstitutesList.length === 0}
                      onClick={() => handleBatchDownloadUnpaidPdfs(unpaidInstitutesList)}
                      className="px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg inline-flex items-center gap-1.5 transition-colors disabled:opacity-50"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>{isBatchDownloadingUnpaid ? 'Downloading PDFs...' : 'Download All PDFs'}</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* List of Unpaid Institutes */}
              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[220px]">
                {unpaidInstitutesList.length === 0 ? (
                  <div className="py-12 text-center space-y-2">
                    <CheckCircle2 className="w-10 h-10 text-emerald-500 mx-auto" />
                    <p className="text-sm font-bold text-slate-800">
                      No Unpaid {term.plural} for {selectedMonth}!
                    </p>
                    <p className="text-xs text-slate-500">
                      All active {term.plural.toLowerCase()} have cleared their dues for this billing month.
                    </p>
                  </div>
                ) : (
                  unpaidInstitutesList.map(({ client, record }) => {
                    const isSent = Boolean(unpaidSentMap[client.id]);
                    const isCopied = unpaidCopiedClientId === client.id;
                    return (
                      <div
                        key={client.id}
                        className={`p-3.5 rounded-xl border transition-all ${
                          isSent
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-white border-slate-200 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-bold text-sm text-slate-900 truncate">
                                {client.name}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                  record.status === 'Partially Paid'
                                    ? 'bg-amber-50 text-amber-700 border border-amber-200'
                                    : 'bg-rose-50 text-rose-700 border border-rose-200'
                                }`}
                              >
                                {record.status}
                              </span>
                              {isSent && (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                  <Check className="w-2.5 h-2.5" />
                                  Sent
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap">
                              <span>📞 {client.phone || 'No Phone'}</span>
                              {client.ownerName && <span>Owner: {client.ownerName}</span>}
                              <span>Invoice: #{record.invoiceNumber.replace(/^#/, '')}</span>
                            </div>

                            {/* Breakdown */}
                            <div className="flex items-center gap-3 text-[11px] text-slate-600 mt-2 flex-wrap font-mono">
                              <span>Total: <strong className="text-slate-900">{formatCurrency(record.totalAmount, currency)}</strong></span>
                              <span>Paid: <strong className="text-emerald-700">{formatCurrency(record.amountPaid, currency)}</strong></span>
                              <span>Due: <strong className="text-rose-600 font-bold">{formatCurrency(record.remainingDues, currency)}</strong></span>
                              {record.previousDues > 0 && (
                                <span className="text-slate-500 font-sans">(includes {formatCurrency(record.previousDues, currency)} prior dues)</span>
                              )}
                            </div>
                          </div>

                          {/* Actions */}
                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap sm:flex-nowrap">
                            <button
                              type="button"
                              onClick={() => {
                                onQuickWhatsAppInvoice(client.id, selectedMonth);
                                setUnpaidSentMap((prev) => ({ ...prev, [client.id]: true }));
                              }}
                              className={`px-3 py-2 text-xs font-bold rounded-lg shadow-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
                                isSent
                                  ? 'bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border border-emerald-300'
                                  : 'bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white'
                              }`}
                              title={`Send invoice via WhatsApp to ${client.phone}`}
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>{isSent ? 'Resend' : 'Send via WhatsApp'}</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => onQuickDownloadInvoice(client.id, selectedMonth)}
                              className="p-2 text-slate-600 hover:text-indigo-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
                              title="Download PDF Invoice"
                            >
                              <Download className="w-3.5 h-3.5" />
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                const text = getOverdueReminderText(client, record);
                                navigator.clipboard.writeText(text);
                                setUnpaidCopiedClientId(client.id);
                                setTimeout(() => setUnpaidCopiedClientId(null), 2000);
                              }}
                              className="p-2 text-slate-600 hover:text-blue-600 hover:bg-slate-100 rounded-lg border border-slate-200 transition-colors"
                              title="Copy Reminder Text"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                setShowSendUnpaidModal(false);
                                openPaymentModalForClient(client);
                              }}
                              className="px-2.5 py-2 text-xs font-semibold text-blue-600 hover:bg-blue-50 rounded-lg border border-blue-200 transition-colors whitespace-nowrap"
                            >
                              Pay
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              {/* Modal Footer */}
              <div className="pt-3 border-t border-slate-200/80 flex items-center justify-between shrink-0">
                <div className="text-[11px] text-slate-400">
                  Showing unpaid institutes for <strong className="text-slate-600">{selectedMonth}</strong>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSendUnpaidModal(false)}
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

  // 8. INVOICES GENERATOR LIST VIEW (Asks for WhatsApp Rate & Messages every time, pre-filled from when school was added)
  const genWhatsappTotal = Math.round(
    (Number(genWhatsappRate) || 0) * (Number(genWhatsappMessages) || 0)
  );
  const genTotal =
    (Number(genSoftwareCharges) || 0) +
    genWhatsappTotal +
    (Number(genChatbotCharges) || 0);

  const batchActiveClients = clients.filter((c) => c.enabled);
  const generatedClients = clients.filter((c) =>
    isClientInvoiceGenerated(c, selectedMonth, company.receiptLog)
  );
  const pendingClients = clients.filter(
    (c) =>
      !isClientInvoiceGenerated(c, selectedMonth, company.receiptLog) &&
      c.enabled
  );
  const displayedClients =
    invListFilter === 'generated'
      ? generatedClients
      : invListFilter === 'pending'
      ? pendingClients
      : clients;
  const batchTotalAmount = batchActiveClients.reduce((sum, c) => {
    const rec = getOrComputeMonthlyRecord(c, selectedMonth);
    const sw = Number(rec.softwareCharges) || 0;
    const wc = Number(rec.whatsappCharges) || 0;
    const cb = Number(rec.chatbotCharges) || 0;
    return sum + sw + wc + cb + rec.previousDues;
  }, 0);
  const batchTotalSoftware = batchActiveClients.reduce((sum, c) => {
    const rec = getOrComputeMonthlyRecord(c, selectedMonth);
    return sum + (Number(rec.softwareCharges) || 0);
  }, 0);
  const batchTotalChatbot = batchActiveClients.reduce((sum, c) => {
    const rec = getOrComputeMonthlyRecord(c, selectedMonth);
    return sum + (Number(rec.chatbotCharges) || 0);
  }, 0);
  const batchTotalWhatsapp = batchActiveClients.reduce((sum, c) => {
    const rec = getOrComputeMonthlyRecord(c, selectedMonth);
    return sum + (Number(rec.whatsappCharges) || 0);
  }, 0);

  const handleExecuteBatchGeneration = async () => {
    if (!onGenerateAllMonthlyInvoices) return;
    setBatchGenerating(true);
    try {
      const res = await onGenerateAllMonthlyInvoices(selectedMonth);
      setShowBatchModal(false);
      const count = res?.count ?? batchActiveClients.length;
      const total = res?.totalAmount ?? batchTotalAmount;
      setBatchSuccessBanner(
        `Successfully generated all ${count} monthly invoices for ${selectedMonth} totaling ${formatCurrency(
          total,
          currency
        )}!`
      );
      setActiveTab('invoice-log');
    } catch (err) {
      console.error(err);
    } finally {
      setBatchGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Invoices</h1>
          <p className="text-xs text-slate-500 mt-0.5">
            Verify WhatsApp rate &amp; message count, generate individual or batch invoices for all{' '}
            {term.plural.toLowerCase()}, download PDF with {term.singular.toLowerCase()} name, or share via WhatsApp
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {onGenerateAllMonthlyInvoices && pendingClients.length > 0 && (
            <button
              type="button"
              onClick={() => setShowBatchModal(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
              title={`Generate invoices for ${pendingClients.length} pending ${term.plural.toLowerCase()} for ${selectedMonth}`}
            >
              <Sparkles className="w-4 h-4 text-white" />
              <span>
                Generate Pending Invoices ({pendingClients.length})
              </span>
            </button>
          )}

          {onGenerateAllMonthlyInvoices && batchActiveClients.length > 0 && (
            <button
              type="button"
              onClick={() => setShowBatchModal(true)}
              className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
              title={`Generate monthly invoices for all ${batchActiveClients.length} active ${term.plural.toLowerCase()} for ${selectedMonth}`}
            >
              <Sparkles className="w-4 h-4 text-amber-300" />
              <span>
                Generate All Monthly Invoices ({batchActiveClients.length})
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('invoice-log')}
            className="px-4 py-2 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
          >
            <FileText className="w-4 h-4" />
            <span>View Invoice Log ({company.receiptLog?.length || 0})</span>
          </button>
        </div>
      </div>

      {batchSuccessBanner && (
        <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-medium text-emerald-900 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{batchSuccessBanner}</span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab('invoice-log')}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold rounded-lg text-xs"
            >
              View Invoices in Log
            </button>
            <button
              type="button"
              onClick={() => setBatchSuccessBanner(null)}
              className="text-emerald-700 hover:underline px-1.5 py-1 text-xs"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Top Generator Card — Asks for WhatsApp Rate & Number of Messages every time, pre-filled from School setup */}
      <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Select {term.singular}
            </label>
            <select
              value={invGeneratorClientId}
              onChange={(e) => setInvGeneratorClientId(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-none"
            >
              {clients.length === 0 ? (
                <option value="">No {term.plural} Added Yet</option>
              ) : (
                [...clients]
                  .sort((a, b) => a.name.localeCompare(b.name))
                  .map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} {!c.enabled ? '(Disabled)' : ''}
                    </option>
                  ))
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Select Month
            </label>
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="w-full px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-none"
            >
              {dynamicMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!invGeneratorClientId}
              onClick={() =>
                onGenerateInvoiceWithCharges(
                  invGeneratorClientId,
                  selectedMonth,
                  genSoftwareCharges,
                  genWhatsappRate,
                  genWhatsappMessages,
                  genChatbotCharges
                )
              }
              className="flex-1 py-2.5 px-4 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shadow-xs"
            >
              Generate Invoice
            </button>

            {onGenerateAllMonthlyInvoices && batchActiveClients.length > 0 && (
              <button
                type="button"
                onClick={() => setShowBatchModal(true)}
                className="py-2.5 px-3 text-xs font-semibold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 rounded-lg transition-colors whitespace-nowrap flex items-center gap-1.5"
                title={`Generate invoices for all ${batchActiveClients.length} active ${term.plural.toLowerCase()}`}
              >
                <Sparkles className="w-3.5 h-3.5 text-indigo-600" />
                <span>All ({batchActiveClients.length})</span>
              </button>
            )}
          </div>
        </div>

        {/* Pre-filled Rate per message, Number of messages, and Charges bar */}
        {invGeneratorClientId && (() => {
          const selectedGenClient = clients.find(
            (c) => c.id === invGeneratorClientId
          );
          const isPerMonth =
            selectedGenClient?.whatsappBillingType === 'per_month';

          return (
            <div className="pt-3 border-t border-slate-100 grid grid-cols-2 sm:grid-cols-5 gap-3 items-end text-xs">
              {isPerMonth ? (
                <div className="col-span-2">
                  <label className="block text-[11px] font-medium text-slate-500 mb-1">
                    WhatsApp Monthly Charges ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={genWhatsappTotal}
                    onChange={(e) => {
                      const val = Number(e.target.value) || 0;
                      setGenWhatsappRate(val);
                      setGenWhatsappMessages(1);
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-blue-50/30 font-mono text-xs font-semibold"
                  />
                  <span className="text-[10px] text-blue-600 block mt-0.5">
                    Fixed per month (calculation will not show on invoice)
                  </span>
                </div>
              ) : (
                <>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      WhatsApp Rate / Msg
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min={0}
                      value={genWhatsappRate}
                      onChange={(e) =>
                        setGenWhatsappRate(Number(e.target.value) || 0)
                      }
                      className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-blue-50/30 font-mono text-xs"
                    />
                  </div>

                  <div>
                    <label className="block text-[11px] font-medium text-slate-500 mb-1">
                      No. of Messages
                    </label>
                    <input
                      type="number"
                      step="1"
                      min={0}
                      value={genWhatsappMessages}
                      onChange={(e) =>
                        setGenWhatsappMessages(Number(e.target.value) || 0)
                      }
                      className="w-full px-3 py-2 rounded-lg border border-blue-200 bg-blue-50/30 font-mono text-xs"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Software Charges
                </label>
                <input
                  type="number"
                  min={0}
                  value={genSoftwareCharges}
                  onChange={(e) =>
                    setGenSoftwareCharges(Number(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-slate-500 mb-1">
                  Chatbot Charges
                </label>
                <input
                  type="number"
                  min={0}
                  value={genChatbotCharges}
                  onChange={(e) =>
                    setGenChatbotCharges(Number(e.target.value) || 0)
                  }
                  className="w-full px-3 py-2 rounded-lg border border-slate-200 font-mono text-xs"
                />
              </div>

              <div className="p-2 rounded-lg bg-slate-50 border border-slate-200 text-right">
                <div className="text-[10px] text-slate-500">
                  WhatsApp: {formatCurrency(genWhatsappTotal, currency)}
                </div>
                <div className="font-mono font-bold text-slate-900 text-xs">
                  Total: {formatCurrency(genTotal, currency)}
                </div>
              </div>
            </div>
          );
        })()}
      </div>

      {/* Invoices List Table Header & Filters */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3 p-4 border-b border-slate-200 bg-slate-50/60">
          <div className="flex items-center gap-1.5 p-1 bg-slate-200/80 rounded-lg text-xs font-medium">
            <button
              type="button"
              onClick={() => setInvListFilter('generated')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                invListFilter === 'generated'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Generated Invoices ({generatedClients.length})
            </button>
            <button
              type="button"
              onClick={() => setInvListFilter('pending')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                invListFilter === 'pending'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Pending Generation ({pendingClients.length})
            </button>
            <button
              type="button"
              onClick={() => setInvListFilter('all')}
              className={`px-3 py-1.5 rounded-md transition-colors ${
                invListFilter === 'all'
                  ? 'bg-white text-slate-900 shadow-xs font-bold'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All {term.plural} ({clients.length})
            </button>
          </div>

          <div className="text-xs text-slate-500 font-medium">
            Active Billing Month:{' '}
            <strong className="text-slate-800">{selectedMonth}</strong>
          </div>
        </div>

        {/* Selected Invoices Bulk WhatsApp Toolbar */}
        {(() => {
          const validSelectedClients = displayedClients.filter((c) =>
            selectedInvoiceClientIds.includes(c.id)
          );
          if (validSelectedClients.length === 0) return null;
          return (
            <div className="p-3.5 bg-emerald-50 border-b border-emerald-200 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 text-xs">
                <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white font-bold">
                  {validSelectedClients.length}
                </span>
                <span className="font-bold text-emerald-950">
                  {validSelectedClients.length} invoice{validSelectedClients.length === 1 ? '' : 's'} selected for {selectedMonth}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedInvoiceClientIds([])}
                  className="text-emerald-700 hover:underline font-medium ml-1"
                >
                  Clear selection
                </button>
              </div>
              <button
                type="button"
                onClick={() => setShowBulkWhatsAppModal(true)}
                className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-lg shadow-xs inline-flex items-center gap-1.5 transition-colors"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Send Selected via WhatsApp ({validSelectedClients.length})</span>
              </button>
            </div>
          );
        })()}

        {invListFilter === 'pending' && pendingClients.length > 0 && (
          <div className="p-3.5 bg-amber-50 border-b border-amber-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="font-medium text-amber-900">
              You have {pendingClients.length} pending {term.plural.toLowerCase()} without an invoice for {selectedMonth}.
            </span>
            <button
              type="button"
              onClick={() => setShowBatchModal(true)}
              className="px-3.5 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-semibold rounded-lg shadow-xs flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Generate All {pendingClients.length} Pending Invoices</span>
            </button>
          </div>
        )}

        {displayedClients.length === 0 ? (
          <div className="py-12 px-4 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-blue-50 text-blue-600 flex items-center justify-center mx-auto">
              <FileText className="w-6 h-6" />
            </div>
            {invListFilter === 'generated' ? (
              <>
                <h3 className="text-sm font-bold text-slate-800">
                  No Invoices Generated for {selectedMonth} Yet
                </h3>
                <p className="text-xs text-slate-500 max-w-md mx-auto">
                  Invoices of previous months will not show on {selectedMonth}{' '}
                  until you generate them. You can generate all{' '}
                  {batchActiveClients.length} monthly invoices with one click or
                  generate individual invoices below.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
                  {onGenerateAllMonthlyInvoices &&
                    batchActiveClients.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setShowBatchModal(true)}
                        className="px-4 py-2 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5 shadow-xs"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                        <span>
                          Generate All Invoices for {selectedMonth} (
                          {batchActiveClients.length})
                        </span>
                      </button>
                    )}
                  <button
                    type="button"
                    onClick={() => setInvListFilter('pending')}
                    className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200"
                  >
                    View Pending {term.plural} ({pendingClients.length})
                  </button>
                </div>
              </>
            ) : invListFilter === 'pending' ? (
              <>
                <h3 className="text-sm font-bold text-emerald-700">
                  All Invoices for {selectedMonth} Have Been Generated!
                </h3>
                <p className="text-xs text-slate-500">
                  Every active {term.singular.toLowerCase()} has an invoice
                  generated for this month.
                </p>
                <button
                  type="button"
                  onClick={() => setInvListFilter('generated')}
                  className="px-4 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200"
                >
                  View Generated Invoices ({generatedClients.length})
                </button>
              </>
            ) : (
              <p className="text-xs text-slate-400">
                No {term.plural.toLowerCase()} added yet. Add a{' '}
                {term.singular.toLowerCase()} first to generate invoices.
              </p>
            )}
          </div>
        ) : (
          <>
            {/* Mobile Card View (Easy on Phones & All Touch Devices) */}
            <div className="block md:hidden space-y-3.5 p-3">
              {displayedClients.length > 0 && (
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 bg-slate-50 p-2.5 rounded-lg border border-slate-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={
                      displayedClients.length > 0 &&
                      displayedClients.every((c) =>
                        selectedInvoiceClientIds.includes(c.id)
                      )
                    }
                    onChange={() => {
                      const allChecked = displayedClients.every((c) =>
                        selectedInvoiceClientIds.includes(c.id)
                      );
                      if (allChecked) {
                        const visibleSet = new Set(displayedClients.map((c) => c.id));
                        setSelectedInvoiceClientIds((prev) =>
                          prev.filter((id) => !visibleSet.has(id))
                        );
                      } else {
                        setSelectedInvoiceClientIds(
                          Array.from(
                            new Set([
                              ...selectedInvoiceClientIds,
                              ...displayedClients.map((c) => c.id),
                            ])
                          )
                        );
                      }
                    }}
                    className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4"
                  />
                  <span>Select All ({displayedClients.length})</span>
                </label>
              )}
              {displayedClients.map((client, idx) => {
                const isGen = isClientInvoiceGenerated(
                  client,
                  selectedMonth,
                  company.receiptLog
                );
                const rec = getOrComputeMonthlyRecord(client, selectedMonth);
                const savedLog = (company.receiptLog || []).find(
                  (r) => r.clientId === client.id && r.month === selectedMonth
                );
                const invNo = isGen
                  ? savedLog?.invoiceNumber ||
                    rec.invoiceNumber ||
                    `INV-${String(idx + 1).padStart(3, '0')}`
                  : null;
                const isChecked = selectedInvoiceClientIds.includes(client.id);

                return (
                  <div
                    key={client.id}
                    className={`rounded-xl border p-4 shadow-xs space-y-3 transition-colors ${
                      isChecked
                        ? 'bg-emerald-50/50 border-emerald-300'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    {/* Header: Left Checkbox, School Name, Invoice No & Status */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0 flex-1">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() =>
                            setSelectedInvoiceClientIds((prev) =>
                              prev.includes(client.id)
                                ? prev.filter((id) => id !== client.id)
                                : [...prev, client.id]
                            )
                          }
                          aria-label={`Select invoice for ${client.name}`}
                          className="mt-1 rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 shrink-0 cursor-pointer"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-sm text-slate-900 truncate">
                            {client.name}
                          </div>
                          <div className="flex items-center gap-2 mt-0.5">
                            {isGen ? (
                              <span className="font-mono text-xs font-bold text-blue-700">
                                {invNo}
                              </span>
                            ) : (
                              <span className="text-[10.5px] font-semibold text-slate-400 bg-slate-100 px-2 py-0.5 rounded">
                                Not Generated
                              </span>
                            )}
                            <span className="text-xs text-slate-400">· {selectedMonth}</span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold shrink-0 ${
                          isGen
                            ? rec.status === 'Paid'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : rec.status === 'Partially Paid'
                              ? 'bg-amber-50 text-amber-700 border border-amber-200'
                              : 'bg-rose-50 text-rose-700 border border-rose-200'
                            : 'bg-amber-50 text-amber-700 border border-amber-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            isGen
                              ? rec.status === 'Paid'
                                ? 'bg-emerald-600'
                                : rec.status === 'Partially Paid'
                                ? 'bg-amber-500'
                                : 'bg-rose-600'
                              : 'bg-amber-500'
                          }`}
                        />
                        <span>{isGen ? rec.status : 'Pending'}</span>
                      </span>
                    </div>

                    {/* Fee Structure Breakdown: Software, WhatsApp, Chatbot */}
                    <div className="grid grid-cols-3 gap-2 bg-slate-50/80 p-2.5 rounded-lg text-xs border border-slate-100">
                      <div>
                        <div className="text-[10px] font-medium text-blue-900">Software</div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          {formatCurrency(rec.softwareCharges, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-medium text-emerald-900">WhatsApp</div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5 truncate" title={String(rec.whatsappCharges)}>
                          {formatCurrency(rec.whatsappCharges, currency)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[10px] font-medium text-purple-900">Chatbot</div>
                        <div className="font-mono font-bold text-slate-900 mt-0.5">
                          {formatCurrency(rec.chatbotCharges, currency)}
                        </div>
                      </div>
                    </div>

                    {/* Total Bar */}
                    <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100">
                      <span className="text-slate-500">Invoice Total:</span>
                      <span className="font-mono font-bold text-base text-slate-900">
                        {formatCurrency(rec.totalAmount, currency)}
                      </span>
                    </div>

                    {/* Action Buttons: Big Touch Friendly */}
                    <div className="pt-1">
                      {isGen ? (
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <button
                            type="button"
                            onClick={() =>
                              onGenerateInvoiceWithCharges(
                                client.id,
                                selectedMonth,
                                rec.softwareCharges,
                                rec.whatsappRate,
                                rec.whatsappMessages,
                                rec.chatbotCharges
                              )
                            }
                            className="flex-1 py-2 px-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 active:bg-slate-300 rounded-lg transition-colors flex items-center justify-center gap-1 whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onQuickDownloadInvoice(client.id, selectedMonth)
                            }
                            className="py-2 px-3 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 active:bg-blue-200 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onQuickWhatsAppInvoice(client.id, selectedMonth)
                            }
                            title="Share via WhatsApp"
                            className="p-2 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 active:bg-emerald-200 rounded-lg transition-colors"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onQuickPrintInvoice(client.id, selectedMonth)
                            }
                            title="Print Invoice"
                            className="p-2 text-slate-600 bg-white border border-slate-200 hover:bg-slate-50 active:bg-slate-100 rounded-lg transition-colors"
                          >
                            <Printer className="w-4 h-4 text-blue-600" />
                          </button>
                          {onDeleteInvoice && (
                            <button
                              type="button"
                              onClick={() =>
                                setDeleteInvoiceTarget({
                                  clientId: client.id,
                                  clientName: client.name,
                                  month: selectedMonth,
                                  invoiceNumber: invNo || 'INV',
                                })
                              }
                              title="Delete this Invoice"
                              className="p-2 text-rose-600 bg-rose-50 hover:bg-rose-100 active:bg-rose-200 rounded-lg transition-colors"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onGenerateInvoiceWithCharges(
                              client.id,
                              selectedMonth,
                              rec.softwareCharges,
                              rec.whatsappRate,
                              rec.whatsappMessages,
                              rec.chatbotCharges
                            )
                          }
                          className="w-full py-2.5 px-3 text-xs font-bold text-white bg-blue-600 hover:bg-blue-700 active:bg-blue-800 rounded-lg transition-colors flex items-center justify-center gap-1.5 shadow-xs"
                        >
                          <FileText className="w-4 h-4" />
                          <span>Generate Invoice</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop Table View */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-left border-collapse border border-slate-200">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/70 text-[11px] font-semibold text-slate-600">
                    <th className="py-3.5 px-3 border border-slate-200 w-10 text-center">
                      <input
                        type="checkbox"
                        checked={
                          displayedClients.length > 0 &&
                          displayedClients.every((c) =>
                            selectedInvoiceClientIds.includes(c.id)
                          )
                        }
                        onChange={() => {
                          const allChecked = displayedClients.every((c) =>
                            selectedInvoiceClientIds.includes(c.id)
                          );
                          if (allChecked) {
                            const visibleSet = new Set(displayedClients.map((c) => c.id));
                            setSelectedInvoiceClientIds((prev) =>
                              prev.filter((id) => !visibleSet.has(id))
                            );
                          } else {
                            setSelectedInvoiceClientIds(
                              Array.from(
                                new Set([
                                  ...selectedInvoiceClientIds,
                                  ...displayedClients.map((c) => c.id),
                                ])
                              )
                            );
                          }
                        }}
                        aria-label="Select all invoices"
                        className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer w-4 h-4"
                      />
                    </th>
                    <th className="py-3.5 px-4 border border-slate-200">
                      Invoice No.
                    </th>
                    <th className="py-3.5 px-4 border border-slate-200">
                      {term.singular}
                    </th>
                    <th className="py-3.5 px-4 border border-slate-200">Month</th>
                    <th className="py-3.5 px-4 text-right border border-slate-200 bg-blue-50/30 text-blue-900">
                      Software Charges
                    </th>
                    <th className="py-3.5 px-4 border border-slate-200">
                      WhatsApp Charges
                    </th>
                    <th className="py-3.5 px-4 text-right border border-slate-200 bg-purple-50/30 text-purple-900">
                      Chatbot Charges
                    </th>
                    <th className="py-3.5 px-4 text-right border border-slate-200 font-bold">
                      Total Amount
                    </th>
                    <th className="py-3.5 px-4 border border-slate-200">Status</th>
                    <th className="py-3.5 px-4 text-right border border-slate-200">
                      Action &amp; Delete
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-xs">
                  {displayedClients.map((client, idx) => {
                    const isGen = isClientInvoiceGenerated(
                      client,
                      selectedMonth,
                      company.receiptLog
                    );
                    const rec = getOrComputeMonthlyRecord(client, selectedMonth);
                    const savedLog = (company.receiptLog || []).find(
                      (r) => r.clientId === client.id && r.month === selectedMonth
                    );
                    const invNo = isGen
                      ? savedLog?.invoiceNumber ||
                        rec.invoiceNumber ||
                        `INV-${String(idx + 1).padStart(3, '0')}`
                      : null;
                    const isChecked = selectedInvoiceClientIds.includes(client.id);
                    return (
                      <tr
                        key={client.id}
                        className={`transition-colors ${
                          isChecked
                            ? 'bg-emerald-50/60 hover:bg-emerald-50'
                            : 'hover:bg-slate-50/80'
                        }`}
                      >
                        <td className="py-3.5 px-3 border border-slate-200 text-center">
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() =>
                              setSelectedInvoiceClientIds((prev) =>
                                prev.includes(client.id)
                                  ? prev.filter((id) => id !== client.id)
                                  : [...prev, client.id]
                              )
                            }
                            aria-label={`Select invoice for ${client.name}`}
                            className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer w-4 h-4"
                          />
                        </td>
                        <td className="py-3.5 px-4 font-mono font-semibold text-slate-700 border border-slate-200">
                          {isGen ? (
                            <span className="text-blue-700 font-bold">
                              {invNo}
                            </span>
                          ) : (
                            <span className="inline-flex items-center px-2 py-0.5 rounded text-[10.5px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                              Not Generated
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 font-semibold text-slate-900 border border-slate-200">
                          {client.name}
                          {!client.enabled && (
                            <span className="ml-2 text-[11px] font-normal text-slate-400">
                              (Disabled)
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-slate-600 border border-slate-200 whitespace-nowrap">
                          {selectedMonth}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-blue-700 tabular-nums border border-slate-200 bg-blue-50/10">
                          {formatCurrency(rec.softwareCharges, currency)}
                        </td>
                        <td className="py-3.5 px-4 font-mono text-slate-600 border border-slate-200 whitespace-nowrap">
                          {rec.whatsappBillingType === 'per_month' ||
                          (rec.whatsappCharges > 0 &&
                            rec.whatsappRate === 0 &&
                            rec.whatsappMessages === 0) ? (
                            <span className="font-semibold text-slate-800">
                              {formatCurrency(rec.whatsappCharges, currency)}
                            </span>
                          ) : (
                            <>
                              {rec.whatsappRate} ×{' '}
                              {rec.whatsappMessages.toLocaleString()} ={' '}
                              <span className="font-semibold text-slate-800">
                                {formatCurrency(rec.whatsappCharges, currency)}
                              </span>
                            </>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-purple-700 tabular-nums border border-slate-200 bg-purple-50/10">
                          {formatCurrency(rec.chatbotCharges, currency)}
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-bold text-slate-900 tabular-nums border border-slate-200">
                          {formatCurrency(rec.totalAmount, currency)}
                        </td>
                        <td className="py-3.5 px-4 border border-slate-200">
                          {isGen ? (
                            <span
                              className={`inline-flex items-center gap-1.5 font-semibold text-xs ${
                                rec.status === 'Paid'
                                  ? 'text-emerald-700'
                                  : rec.status === 'Partially Paid'
                                  ? 'text-amber-700'
                                  : 'text-rose-600'
                              }`}
                            >
                              <span
                                className={`w-1.5 h-1.5 rounded-full ${
                                  rec.status === 'Paid'
                                    ? 'bg-emerald-600'
                                    : rec.status === 'Partially Paid'
                                    ? 'bg-amber-500'
                                    : 'bg-rose-600'
                                }`}
                              />
                              <span>{rec.status}</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10.5px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                              <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />
                              <span>Pending</span>
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 text-right border border-slate-200">
                          <div className="flex items-center justify-end gap-1.5">
                            {isGen ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onGenerateInvoiceWithCharges(
                                      client.id,
                                      selectedMonth,
                                      rec.softwareCharges,
                                      rec.whatsappRate,
                                      rec.whatsappMessages,
                                      rec.chatbotCharges
                                    )
                                  }
                                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  <span>Edit / Preview</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onQuickPrintInvoice(client.id, selectedMonth)
                                  }
                                  title="Print Invoice with Company Logo"
                                  className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Printer className="w-3.5 h-3.5 text-blue-600" />
                                  <span>Print</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onQuickDownloadInvoice(
                                      client.id,
                                      selectedMonth
                                    )
                                  }
                                  title="Download PDF with Company Logo"
                                  className="px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors flex items-center gap-1 whitespace-nowrap"
                                >
                                  <Download className="w-3.5 h-3.5" />
                                  <span>Download</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() =>
                                    onQuickWhatsAppInvoice(
                                      client.id,
                                      selectedMonth
                                    )
                                  }
                                  title="Share via WhatsApp with Company Logo PDF"
                                  className="p-1.5 text-emerald-600 bg-emerald-50 hover:bg-emerald-100 rounded-lg transition-colors"
                                >
                                  <MessageCircle className="w-4 h-4" />
                                </button>
                                {onDeleteInvoice && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteInvoiceTarget({
                                        clientId: client.id,
                                        clientName: client.name,
                                        month: selectedMonth,
                                        invoiceNumber: invNo || 'INV',
                                      })
                                    }
                                    title="Delete this Invoice"
                                    className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                )}
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onGenerateInvoiceWithCharges(
                                    client.id,
                                    selectedMonth,
                                    rec.softwareCharges,
                                    rec.whatsappRate,
                                    rec.whatsappMessages,
                                    rec.chatbotCharges
                                  )
                                }
                                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors flex items-center gap-1.5 whitespace-nowrap shadow-xs"
                              >
                                <FileText className="w-3.5 h-3.5" />
                                <span>Generate Invoice</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>

      {/* Batch Generate All Invoices Confirmation Modal */}
      {showBatchModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-6 shadow-xl space-y-5">
            <div className="flex items-start justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center shrink-0">
                  <Sparkles className="w-5 h-5 text-indigo-600" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Generate All Monthly Invoices
                  </h3>
                  <p className="text-xs text-slate-500">
                    Batch generate invoices for all {batchActiveClients.length}{' '}
                    active {term.plural.toLowerCase()} for{' '}
                    <strong>{selectedMonth}</strong>
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowBatchModal(false)}
                className="text-slate-400 hover:text-slate-600"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary Breakdown Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-200">
                <div className="text-[11px] text-slate-500">{term.plural}</div>
                <div className="text-base font-bold text-slate-900 font-mono mt-0.5">
                  {batchActiveClients.length}
                </div>
              </div>

              <div className="p-3 bg-blue-50/50 rounded-xl border border-blue-200">
                <div className="text-[11px] text-blue-700">Software</div>
                <div className="text-base font-bold text-blue-800 font-mono mt-0.5">
                  {formatCurrency(batchTotalSoftware, currency)}
                </div>
              </div>

              <div className="p-3 bg-emerald-50/50 rounded-xl border border-emerald-200">
                <div className="text-[11px] text-emerald-700">WhatsApp</div>
                <div className="text-base font-bold text-emerald-800 font-mono mt-0.5">
                  {formatCurrency(batchTotalWhatsapp, currency)}
                </div>
              </div>

              <div className="p-3 bg-purple-50/50 rounded-xl border border-purple-200">
                <div className="text-[11px] text-purple-700">Chatbot</div>
                <div className="text-base font-bold text-purple-800 font-mono mt-0.5">
                  {formatCurrency(batchTotalChatbot, currency)}
                </div>
              </div>
            </div>

            {/* Total Invoiced Bar */}
            <div className="p-4 rounded-xl bg-indigo-50/80 border border-indigo-200 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-indigo-950">
                  Total Monthly Invoiced
                </div>
                <div className="text-[11px] text-indigo-700 mt-0.5">
                  Includes pre-saved recurring charges and previous dues
                </div>
              </div>
              <div className="text-xl font-bold text-indigo-900 font-mono tabular-nums">
                {formatCurrency(batchTotalAmount, currency)}
              </div>
            </div>

            <p className="text-xs text-slate-500 leading-relaxed">
              Every generated invoice will automatically be saved into the{' '}
              <strong>Invoice Log</strong>, where you can download PDFs with the {term.singular.toLowerCase()}&apos;s name, print them, share via WhatsApp, or delete them individually.
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                disabled={batchGenerating}
                onClick={() => setShowBatchModal(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={batchGenerating || batchActiveClients.length === 0}
                onClick={handleExecuteBatchGeneration}
                className="px-5 py-2.5 text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 rounded-lg transition-colors flex items-center gap-2 shadow-xs"
              >
                {batchGenerating ? (
                  <>
                    <div className="w-3.5 h-3.5 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Generating Invoices...</span>
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4 text-amber-300" />
                    <span>
                      Confirm &amp; Generate All ({batchActiveClients.length})
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Invoice Confirmation Modal */}
      {deleteInvoiceTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-sm w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Delete Invoice #{deleteInvoiceTarget.invoiceNumber}?
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Are you sure you want to delete this invoice for{' '}
                  <strong className="text-slate-800">
                    {deleteInvoiceTarget.clientName}
                  </strong>{' '}
                  for <strong>{deleteInvoiceTarget.month}</strong>? This will reset all current month charges and remove it from the Invoice Log.
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteInvoiceTarget(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (onDeleteInvoice && deleteInvoiceTarget) {
                    onDeleteInvoice(
                      deleteInvoiceTarget.clientId,
                      deleteInvoiceTarget.month
                    );
                    setDeleteInvoiceTarget(null);
                  }
                }}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk WhatsApp Send Selected Invoices Modal */}
      {showBulkWhatsAppModal && (() => {
        const selectedClientsList = displayedClients.filter((c) =>
          selectedInvoiceClientIds.includes(c.id)
        );
        const handleSendAllCheckedAtOnce = () => {
          const nextSent: Record<string, boolean> = { ...bulkWhatsAppSentMap };
          selectedClientsList.forEach((client) => {
            const docData = buildEditableInvoiceFromClient(
              company,
              client,
              selectedMonth
            );
            triggerDesktopPdfAndWhatsAppSync(docData, currency);
            nextSent[client.id] = true;
          });
          setBulkWhatsAppSentMap(nextSent);
        };

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
              <div className="flex items-start justify-between pb-3 border-b border-slate-200 shrink-0">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Send Selected Invoices via WhatsApp ({selectedClientsList.length})
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Billing Month: <strong>{selectedMonth}</strong> · Send all selected {term.plural.toLowerCase()} at once or individually.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowBulkWhatsAppModal(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3 flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="text-xs text-emerald-900">
                  Sent: <strong>{selectedClientsList.filter((c) => bulkWhatsAppSentMap[c.id]).length}</strong> / {selectedClientsList.length}
                </div>
                <button
                  type="button"
                  disabled={selectedClientsList.length === 0}
                  onClick={handleSendAllCheckedAtOnce}
                  className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg shadow-xs inline-flex items-center gap-1.5"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Send All ({selectedClientsList.length}) via WhatsApp</span>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[180px]">
                {selectedClientsList.length === 0 ? (
                  <div className="py-10 text-center text-xs text-slate-400">
                    No invoices selected.
                  </div>
                ) : (
                  selectedClientsList.map((client) => {
                    const rec = getOrComputeMonthlyRecord(client, selectedMonth);
                    const docData = buildEditableInvoiceFromClient(
                      company,
                      client,
                      selectedMonth
                    );
                    const { messageText } = buildWhatsAppInvoiceShareData(
                      docData,
                      currency
                    );
                    const isSent = Boolean(bulkWhatsAppSentMap[client.id]);
                    return (
                      <div
                        key={client.id}
                        className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                          isSent
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-white border-slate-200'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm text-slate-900 truncate">
                              {client.name}
                            </span>
                            <span className="font-mono text-xs text-blue-700 font-semibold">
                              #{rec.invoiceNumber}
                            </span>
                            {isSent && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                                <Check className="w-2.5 h-2.5" />
                                Sent
                              </span>
                            )}
                          </div>
                          <div className="text-xs text-slate-500 mt-1 flex items-center gap-3 flex-wrap">
                            <span>{client.phone || 'No Phone'}</span>
                            <span>
                              Total:{' '}
                              <strong className="text-slate-900 font-mono">
                                {formatCurrency(rec.totalAmount, currency)}
                              </strong>
                            </span>
                            <span>
                              Due:{' '}
                              <strong className="text-rose-600 font-mono">
                                {formatCurrency(rec.remainingDues, currency)}
                              </strong>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => {
                              onQuickWhatsAppInvoice(client.id, selectedMonth);
                              setBulkWhatsAppSentMap((prev) => ({
                                ...prev,
                                [client.id]: true,
                              }));
                            }}
                            className={`px-3 py-2 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 ${
                              isSent
                                ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                                : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                            }`}
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>{isSent ? 'Resend' : 'Send WhatsApp'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onQuickDownloadInvoice(client.id, selectedMonth)
                            }
                            title="Download PDF"
                            className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              navigator.clipboard.writeText(messageText);
                              setBulkWhatsAppCopiedId(client.id);
                              setTimeout(() => setBulkWhatsAppCopiedId(null), 2000);
                            }}
                            title="Copy WhatsApp message"
                            className="p-2 text-slate-600 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200"
                          >
                            {bulkWhatsAppCopiedId === client.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-600" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="pt-3 border-t border-slate-200 flex items-center justify-end shrink-0">
                <button
                  type="button"
                  onClick={() => setShowBulkWhatsAppModal(false)}
                  className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
};
