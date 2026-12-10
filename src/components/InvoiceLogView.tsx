import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bot,
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Laptop,
  Mail,
  MessageCircle,
  Printer,
  Search,
  Send,
  Share2,
  Smartphone,
  Trash2,
  X,
} from 'lucide-react';
import {
  AVAILABLE_MONTHS,
  CategoryTerminology,
  formatCurrency,
  getCurrentMonthLabel,
} from '../data/initialData';
import {
  ClientEntity,
  CompanyProfile,
  GeneratedReceiptItem,
  InvoiceEditableDocument,
} from '../types';
import {
  buildWhatsAppInvoiceShareData,
  buildWhatsAppPdfFile,
  canSharePdfFilesNatively,
  downloadInvoicePdfWithClientName,
  normalizePhoneForWhatsApp,
  openWhatsAppUrlDirect,
  printInvoiceDocument,
  sendInvoicePdfAndTextViaWhatsApp,
  triggerDesktopPdfAndWhatsAppSync,
} from '../utils/invoicePdf';
import { resolveActiveLogoUrl } from '../utils/usePWAInstall';

interface InvoiceLogViewProps {
  company: CompanyProfile;
  term: CategoryTerminology;
  clients: ClientEntity[];
  selectedMonth: string;
  setSelectedMonth: (month: string) => void;
  onDeleteInvoiceFromLog: (
    logId: string,
    resetClientMonthLedger?: boolean,
    clientId?: string,
    month?: string
  ) => void;
  onClearInvoiceLog: (month?: string) => void;
  onOpenInEditor: (
    clientId: string,
    month: string,
    doc?: InvoiceEditableDocument
  ) => void;
  onQuickDownloadInvoice: (clientId: string, month: string) => void;
  onQuickPrintInvoice: (clientId: string, month: string) => void;
  onQuickWhatsAppInvoice: (clientId: string, month: string) => void;
}

export const InvoiceLogView: React.FC<InvoiceLogViewProps> = ({
  company,
  term,
  clients,
  selectedMonth,
  setSelectedMonth,
  onDeleteInvoiceFromLog,
  onClearInvoiceLog,
  onOpenInEditor,
  onQuickDownloadInvoice,
  onQuickPrintInvoice,
  onQuickWhatsAppInvoice,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [monthFilter, setMonthFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'Paid' | 'Partially Paid' | 'Unpaid'
  >('all');
  const [deleteModalItem, setDeleteModalItem] =
    useState<GeneratedReceiptItem | null>(null);
  const [resetLedgerOnDelete, setResetLedgerOnDelete] = useState(true);
  const [showClearModal, setShowClearModal] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [selectedLogIds, setSelectedLogIds] = useState<string[]>([]);
  const [showBulkWhatsAppModal, setShowBulkWhatsAppModal] = useState(false);
  const [bulkSentMap, setBulkSentMap] = useState<Record<string, boolean>>({});
  const [bulkCopiedId, setBulkCopiedId] = useState<string | null>(null);
  const [bulkQueueIndex, setBulkQueueIndex] = useState<number | null>(null);
  const [bulkSendingAll, setBulkSendingAll] = useState(false);
  const [lastShareAction, setLastShareAction] = useState<{
    item: GeneratedReceiptItem;
    doc: InvoiceEditableDocument;
    filename: string;
    whatsappUrl: string;
    messageText: string;
    normalizedPhone: string;
    status: string;
  } | null>(null);
  const [sharePlatformModal, setSharePlatformModal] = useState<{
    item: GeneratedReceiptItem;
    enrichedDoc: InvoiceEditableDocument;
    filename: string;
    phone: string;
    messageText: string;
    nativeShareNotice?: string | null;
  } | null>(null);
  const [pdfTextCopied, setPdfTextCopied] = useState(false);

  const rawLogs: GeneratedReceiptItem[] = company.receiptLog || [];
  const currency = company.currency || 'Rs.';
  const currentMonth = getCurrentMonthLabel();

  // In month dropdown in receipt log: ONLY show all previous months on which we generated invoices, and the current month
  const availableLoggedMonths = useMemo(() => {
    const setOfMonths = new Set<string>();

    // Include current month
    setOfMonths.add(currentMonth);

    // Include all months from generated receipts/invoices log
    (company.receiptLog || []).forEach((item) => {
      if (item.month) setOfMonths.add(item.month);
    });

    // Sort matching AVAILABLE_MONTHS chronological sequence (most recent first)
    return Array.from(setOfMonths).sort((a, b) => {
      const idxA = AVAILABLE_MONTHS.indexOf(a);
      const idxB = AVAILABLE_MONTHS.indexOf(b);
      if (idxA !== -1 && idxB !== -1) return idxB - idxA;
      return b.localeCompare(a);
    });
  }, [company.receiptLog, currentMonth]);

  const filteredLogs = rawLogs.filter((item) => {
    if (monthFilter !== 'all' && item.month !== monthFilter) {
      return false;
    }
    if (statusFilter !== 'all' && item.status !== statusFilter) {
      return false;
    }
    if (!searchTerm.trim()) return true;
    const q = searchTerm.toLowerCase();
    return (
      (item.clientName || '').toLowerCase().includes(q) ||
      (item.invoiceNumber || '').toLowerCase().includes(q) ||
      (item.month || '').toLowerCase().includes(q) ||
      (item.clientPhone || '').toLowerCase().includes(q)
    );
  }).sort((a, b) => (a.clientName || '').localeCompare(b.clientName || ''));

  // Calculate totals for currently filtered logs
  const totalInvoices = filteredLogs.length;
  const totalSoftwareCharges = filteredLogs.reduce(
    (sum, item) => sum + (Number(item.softwareCharges) || 0),
    0
  );
  const totalChatbotCharges = filteredLogs.reduce(
    (sum, item) => sum + (Number(item.chatbotCharges) || 0),
    0
  );
  const totalWhatsappCharges = filteredLogs.reduce(
    (sum, item) => sum + (Number(item.whatsappCharges) || 0),
    0
  );
  const totalInvoicedAmount = filteredLogs.reduce(
    (sum, item) => sum + (Number(item.totalAmount) || 0),
    0
  );
  const totalPaidAmount = filteredLogs.reduce(
    (sum, item) => sum + (Number(item.amountPaid) || 0),
    0
  );

  const getEnrichedDoc = (
    item: GeneratedReceiptItem,
    overridePhone?: string
  ): InvoiceEditableDocument => {
    const matchedClient = clients.find((c) => c.id === item.clientId);
    const resolvedClientName =
      matchedClient?.name || item.doc?.clientName || item.clientName || '';
    const resolvedClientPhone =
      overridePhone !== undefined
        ? overridePhone
        : matchedClient?.phone ||
          matchedClient?.ownerPhone ||
          item.doc?.clientPhone ||
          item.clientPhone ||
          '';
    const resolvedClientAddress =
      matchedClient?.address || item.doc?.clientAddress || '';
    return {
      ...item.doc,
      clientName: resolvedClientName,
      clientPhone: resolvedClientPhone,
      clientAddress: resolvedClientAddress,
      companyName: item.doc?.companyName || company.name || 'Your Company Name',
      companyTagline: item.doc?.companyTagline || company.tagline,
      companyPhone: item.doc?.companyPhone || company.phone,
      companyEmail: item.doc?.companyEmail || company.email,
      companyWebsite: item.doc?.companyWebsite || company.website,
      logoDataUrl: resolveActiveLogoUrl(
        item.doc?.logoDataUrl || company.logoDataUrl
      ),
      qrCodes:
        item.doc?.qrCodes && item.doc.qrCodes.length > 0
          ? item.doc.qrCodes
          : company.qrCodes,
      qrCodeDataUrl: item.doc?.qrCodeDataUrl || company.qrCodeDataUrl,
      showQrCode: item.doc?.showQrCode ?? company.showQrCode !== false,
      invoiceNote:
        item.invoiceNote ??
        item.doc?.invoiceNote ??
        company.defaultInvoiceNote ??
        '',
    };
  };

  const handleDownload = (item: GeneratedReceiptItem) => {
    try {
      downloadInvoicePdfWithClientName(getEnrichedDoc(item), currency);
      setToastMessage(`Downloaded invoice for ${item.clientName}`);
      setTimeout(() => setToastMessage(null), 3500);
    } catch {
      onQuickDownloadInvoice(item.clientId, item.month);
    }
  };

  const handlePrint = (item: GeneratedReceiptItem) => {
    try {
      printInvoiceDocument(getEnrichedDoc(item), currency);
      setToastMessage(`Opening print preview for ${item.clientName}`);
      setTimeout(() => setToastMessage(null), 3500);
    } catch {
      onQuickPrintInvoice(item.clientId, item.month);
    }
  };

  const openSharePlatformModal = (item: GeneratedReceiptItem) => {
    const enrichedDoc = getEnrichedDoc(item);
    const { filename, messageText } = buildWhatsAppInvoiceShareData(
      enrichedDoc,
      currency,
      { includePdfLink: false }
    );
    setPdfTextCopied(false);
    setSharePlatformModal({
      item,
      enrichedDoc,
      filename,
      phone: enrichedDoc.clientPhone || '',
      messageText,
      nativeShareNotice: null,
    });
  };

  const handleWhatsApp = async (item: GeneratedReceiptItem) => {
    try {
      const enriched = getEnrichedDoc(item);
      const res = await sendInvoicePdfAndTextViaWhatsApp(enriched, currency, {
        allowFallbackOpenOnNotAllowed: true,
      });
      if (res.status !== 'cancelled') {
        setBulkSentMap((prev) => ({ ...prev, [item.id]: true }));
        setLastShareAction({
          item,
          doc: enriched,
          filename: res.filename,
          whatsappUrl: res.whatsappUrl,
          messageText: res.messageText,
          normalizedPhone: res.normalizedPhone,
          status: res.status,
        });
        setToastMessage(
          res.status === 'shared_natively'
            ? `Shared PDF + text for ${item.clientName}`
            : `Downloaded PDF (${res.filename}) & opened WhatsApp for ${item.clientName}`
        );
        setTimeout(() => setToastMessage(null), 4500);
      }
    } catch {
      onQuickWhatsAppInvoice(item.clientId, item.month);
    }
  };

  const handleSendViaPlatform = async (
    platform: 'native' | 'whatsapp' | 'gmail' | 'email' | 'telegram'
  ) => {
    if (!sharePlatformModal) return;
    const { item, enrichedDoc, phone, messageText, filename } =
      sharePlatformModal;
    const updatedDoc: InvoiceEditableDocument = {
      ...enrichedDoc,
      clientPhone: phone.trim(),
    };
    const subject = `Invoice #${item.invoiceNumber} - ${updatedDoc.clientName} (${item.month})`;

    if (platform === 'native') {
      if (canSharePdfFilesNatively()) {
        try {
          const pdfFile = buildWhatsAppPdfFile(updatedDoc, currency);
          await navigator.share({
            title: subject,
            text: messageText,
            files: [pdfFile],
          });
          setBulkSentMap((prev) => ({ ...prev, [item.id]: true }));
          setToastMessage(
            `Shared PDF (${filename}) + text for ${item.clientName}`
          );
          setTimeout(() => setToastMessage(null), 4500);
          setSharePlatformModal(null);
          return;
        } catch (err: unknown) {
          const errName =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: string }).name)
              : '';
          if (errName === 'AbortError') return;
          setSharePlatformModal((prev) =>
            prev
              ? {
                  ...prev,
                  nativeShareNotice:
                    'Browser or preview window blocked the system share popup. Select WhatsApp, Gmail, Email, or Telegram below to download the PDF and open that platform tab with your text.',
                }
              : null
          );
          return;
        }
      }
      setSharePlatformModal((prev) =>
        prev
          ? {
              ...prev,
              nativeShareNotice:
                'System share sheet is not available on this desktop browser. Select WhatsApp, Gmail, Email, or Telegram below to download the PDF and open that platform tab with your text.',
            }
          : null
      );
      return;
    }

    try {
      downloadInvoicePdfWithClientName(updatedDoc, currency);
    } catch {
      // Continue opening selected platform tab even if download fails
    }

    try {
      if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
        void navigator.clipboard.writeText(messageText).catch(() => {});
      }
    } catch {
      // ignore clipboard errors
    }

    const normalizedPhone = normalizePhoneForWhatsApp(
      phone.trim(),
      updatedDoc.companyPhone,
      currency
    );

    let targetUrl = '';
    let platformLabel = '';
    if (platform === 'whatsapp') {
      targetUrl = normalizedPhone
        ? `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(messageText)}`
        : `https://wa.me/?text=${encodeURIComponent(messageText)}`;
      platformLabel = normalizedPhone
        ? `WhatsApp (+${normalizedPhone})`
        : 'WhatsApp';
    } else if (platform === 'gmail') {
      targetUrl = `https://mail.google.com/mail/?view=cm&fs=1&su=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(messageText)}`;
      platformLabel = 'Gmail';
    } else if (platform === 'email') {
      targetUrl = `mailto:?subject=${encodeURIComponent(
        subject
      )}&body=${encodeURIComponent(messageText)}`;
      platformLabel = 'Email App';
    } else if (platform === 'telegram') {
      targetUrl = `https://t.me/share/url?url=&text=${encodeURIComponent(
        messageText
      )}`;
      platformLabel = 'Telegram';
    }

    if (targetUrl) {
      openWhatsAppUrlDirect(targetUrl);
    }

    setBulkSentMap((prev) => ({ ...prev, [item.id]: true }));
    if (platform === 'whatsapp') {
      setLastShareAction({
        item,
        doc: updatedDoc,
        filename,
        whatsappUrl: targetUrl,
        messageText,
        normalizedPhone,
        status: 'downloaded_and_opened',
      });
    }
    setToastMessage(
      `Downloaded PDF (${filename}) & opened ${platformLabel} tab with invoice text! Attach the downloaded PDF in ${platformLabel}.`
    );
    setTimeout(() => setToastMessage(null), 5500);
    setSharePlatformModal(null);
  };

  const selectedLogs = filteredLogs.filter((item) =>
    selectedLogIds.includes(item.id)
  );
  const allFilteredSelected =
    filteredLogs.length > 0 &&
    filteredLogs.every((item) => selectedLogIds.includes(item.id));

  const toggleSelectLog = (id: string) => {
    setSelectedLogIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAllLogs = () => {
    if (allFilteredSelected) {
      const filteredSet = new Set(filteredLogs.map((i) => i.id));
      setSelectedLogIds((prev) => prev.filter((id) => !filteredSet.has(id)));
    } else {
      setSelectedLogIds(Array.from(new Set(filteredLogs.map((i) => i.id))));
    }
  };

  const executeBulkWhatsAppSend = async (
    itemsToSend: GeneratedReceiptItem[],
    startIndex = 0,
    forceDesktopFallback = false
  ) => {
    if (itemsToSend.length === 0) return;

    const pendingSlice = itemsToSend.slice(startIndex);
    const allHavePhones = pendingSlice.every((item) => {
      const { normalizedPhone } = buildWhatsAppInvoiceShareData(
        getEnrichedDoc(item),
        currency
      );
      return Boolean(normalizedPhone);
    });

    if (forceDesktopFallback || allHavePhones || !canSharePdfFilesNatively()) {
      const nextSent: Record<string, boolean> = { ...bulkSentMap };
      pendingSlice.forEach((item) => {
        triggerDesktopPdfAndWhatsAppSync(getEnrichedDoc(item), currency);
        nextSent[item.id] = true;
      });
      setBulkSentMap(nextSent);
      setBulkQueueIndex(null);
      setToastMessage(
        `Downloaded ${pendingSlice.length} PDF(s) & opened WhatsApp directly to each school's number!`
      );
      setTimeout(() => setToastMessage(null), 4500);
      return;
    }

    setBulkSendingAll(true);
    let stoppedAtIndex: number | null = null;
    for (let idx = startIndex; idx < itemsToSend.length; idx++) {
      const item = itemsToSend[idx];
      const res = await sendInvoicePdfAndTextViaWhatsApp(
        getEnrichedDoc(item),
        currency
      );
      if (
        res.status === 'shared_natively' ||
        res.status === 'downloaded_and_opened'
      ) {
        setBulkSentMap((prev) => ({ ...prev, [item.id]: true }));
      } else {
        stoppedAtIndex = idx;
        break;
      }
    }
    setBulkQueueIndex(stoppedAtIndex);
    setBulkSendingAll(false);
    if (stoppedAtIndex === null) {
      setToastMessage(
        `Sent PDF + text via WhatsApp for all ${itemsToSend.length} invoice(s)!`
      );
      setTimeout(() => setToastMessage(null), 4500);
    }
  };

  const handleSendAllFilteredInvoicesWhatsApp = () => {
    if (filteredLogs.length === 0) return;
    setSelectedLogIds(filteredLogs.map((item) => item.id));
    setBulkQueueIndex(null);
    setShowBulkWhatsAppModal(true);
    void executeBulkWhatsAppSend(filteredLogs, 0);
  };

  const handleSendAllSelectedWhatsApp = () => {
    setBulkQueueIndex(null);
    void executeBulkWhatsAppSend(selectedLogs, 0);
  };

  const confirmDelete = () => {
    if (!deleteModalItem) return;
    onDeleteInvoiceFromLog(
      deleteModalItem.id,
      resetLedgerOnDelete,
      deleteModalItem.clientId,
      deleteModalItem.month
    );
    setToastMessage(
      `Deleted invoice #${deleteModalItem.invoiceNumber} from Invoice Log${
        resetLedgerOnDelete ? ' and reset client ledger' : ''
      }`
    );
    setDeleteModalItem(null);
    setTimeout(() => setToastMessage(null), 4000);
  };

  return (
    <div className="space-y-6">
      {/* Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center">
              <FileSpreadsheet className="w-4 h-4" />
            </div>
            <h1 className="text-xl font-bold text-slate-900">Invoice Log</h1>
          </div>
          <p className="text-xs text-slate-500 mt-1">
            All generated invoices are saved here. View Software &amp; Chatbot charges, download or print receipts, share via WhatsApp, or delete invoices.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filteredLogs.length > 0 && (
            <button
              type="button"
              onClick={handleSendAllFilteredInvoicesWhatsApp}
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-lg transition-colors flex items-center gap-1.5 shadow-xs"
              title="Automatically send PDF file + text via WhatsApp for all listed invoices"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Send All Invoices via WhatsApp ({filteredLogs.length})</span>
            </button>
          )}
          {rawLogs.length > 0 && (
            <button
              type="button"
              onClick={() => setShowClearModal(true)}
              className="px-3.5 py-2 text-xs font-semibold text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Log</span>
            </button>
          )}
        </div>
      </div>

      {toastMessage && (
        <div className="bg-emerald-50 border border-emerald-200 text-emerald-900 px-4 py-3 rounded-xl text-xs font-medium flex items-center justify-between">
          <span>{toastMessage}</span>
          <button
            type="button"
            onClick={() => setToastMessage(null)}
            className="text-emerald-700 hover:underline text-xs"
          >
            Dismiss
          </button>
        </div>
      )}

      {lastShareAction && (
        <div className="bg-white border border-emerald-300 rounded-xl p-3.5 shadow-xs flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5 text-xs">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold text-slate-900">
                WhatsApp PDF + Summary Ready for {lastShareAction.item.clientName}
                {lastShareAction.normalizedPhone
                  ? ` (+${lastShareAction.normalizedPhone})`
                  : ''}
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">
                PDF <strong className="text-slate-700">{lastShareAction.filename}</strong> downloaded &amp; invoice summary pre-filled (no link in text). Attach the PDF in the WhatsApp chat.
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={lastShareAction.whatsappUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-3 py-1.5 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Open WhatsApp</span>
            </a>

            {canSharePdfFilesNatively() && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const pdfFile = buildWhatsAppPdfFile(
                      lastShareAction.doc,
                      currency
                    );
                    await navigator.share({
                      title: `${lastShareAction.doc.clientName} - Invoice ${lastShareAction.doc.invoiceNumber}`,
                      text: lastShareAction.messageText,
                      files: [pdfFile],
                    });
                  } catch {
                    // user dismissed share sheet
                  }
                }}
                className="px-3 py-1.5 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Attach PDF File</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => handleDownload(lastShareAction.item)}
              className="px-2.5 py-1.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg inline-flex items-center gap-1"
            >
              <Download className="w-3.5 h-3.5" />
              <span>PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setLastShareAction(null)}
              className="p-1 text-slate-400 hover:text-slate-600 rounded"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* 5 Summary KPI Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
        <div className="bg-white rounded-xl border border-slate-200 p-4">
          <div className="text-xs font-medium text-slate-500">
            Total Invoices
          </div>
          <div className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {totalInvoices}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            {monthFilter === 'all' ? 'Across all months' : monthFilter}
          </div>
        </div>

        <div className="bg-white rounded-xl border border-blue-200 bg-blue-50/20 p-4">
          <div className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
            <Laptop className="w-3.5 h-3.5 text-blue-600" />
            <span>Software Charges</span>
          </div>
          <div className="text-xl font-bold text-blue-700 font-mono tabular-nums mt-1">
            {formatCurrency(totalSoftwareCharges, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Included in invoices
          </div>
        </div>

        <div className="bg-white rounded-xl border border-purple-200 bg-purple-50/20 p-4">
          <div className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
            <Bot className="w-3.5 h-3.5 text-purple-600" />
            <span>Chatbot Charges</span>
          </div>
          <div className="text-xl font-bold text-purple-700 font-mono tabular-nums mt-1">
            {formatCurrency(totalChatbotCharges, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            AI Assistant services
          </div>
        </div>

        <div className="bg-white rounded-xl border border-emerald-200 bg-emerald-50/20 p-4">
          <div className="text-xs font-medium text-slate-600 flex items-center gap-1.5">
            <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
            <span>WhatsApp Charges</span>
          </div>
          <div className="text-xl font-bold text-emerald-700 font-mono tabular-nums mt-1">
            {formatCurrency(totalWhatsappCharges, currency)}
          </div>
          <div className="text-[11px] text-slate-400 mt-0.5">
            Messaging billing
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 col-span-2 sm:col-span-1">
          <div className="text-xs font-medium text-slate-500">
            Total Invoiced
          </div>
          <div className="text-xl font-bold text-slate-900 font-mono tabular-nums mt-1">
            {formatCurrency(totalInvoicedAmount, currency)}
          </div>
          <div className="text-[11px] text-emerald-600 font-medium mt-0.5">
            Paid: {formatCurrency(totalPaidAmount, currency)}
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder={`Search by ${term.singular.toLowerCase()} name, invoice #...`}
            className="w-full pl-9 pr-3.5 py-2 text-xs rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <label className="text-xs font-medium text-slate-500">Month:</label>
            <select
              value={monthFilter}
              onChange={(e) => setMonthFilter(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-none"
            >
              <option value="all">
                All Generated Months ({rawLogs.length} invoices)
              </option>
              {availableLoggedMonths.map((m) => {
                const countForMonth = rawLogs.filter(
                  (r) => r.month === m
                ).length;
                return (
                  <option key={m} value={m}>
                    {m}
                    {m === currentMonth ? ' • Current Month' : ''} (
                    {countForMonth} invoices)
                  </option>
                );
              })}
            </select>
          </div>

          <div className="flex items-center gap-1.5">
            <label className="text-xs font-medium text-slate-500">Status:</label>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(
                  e.target.value as 'all' | 'Paid' | 'Partially Paid' | 'Unpaid'
                )
              }
              className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 focus:bg-white focus:border-blue-600 focus:outline-none"
            >
              <option value="all">All Statuses</option>
              <option value="Paid">Paid</option>
              <option value="Partially Paid">Partially Paid</option>
              <option value="Unpaid">Unpaid</option>
            </select>
          </div>
        </div>
      </div>

      {/* Bulk WhatsApp Selection Toolbar */}
      {selectedLogs.length > 0 && (
        <div className="bg-emerald-50 border border-emerald-200 rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3 shadow-xs">
          <div className="flex items-center gap-2.5 text-xs">
            <span className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-emerald-600 text-white font-bold">
              {selectedLogs.length}
            </span>
            <span className="font-bold text-emerald-950">
              {selectedLogs.length} invoice{selectedLogs.length === 1 ? '' : 's'} selected
            </span>
            <button
              type="button"
              onClick={() => setSelectedLogIds([])}
              className="text-emerald-700 hover:underline font-medium ml-1"
            >
              Clear selection
            </button>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => setShowBulkWhatsAppModal(true)}
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 rounded-lg shadow-xs inline-flex items-center gap-1.5 transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Send Selected via WhatsApp ({selectedLogs.length})</span>
            </button>
          </div>
        </div>
      )}

      {/* Invoice Log Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        {filteredLogs.length === 0 ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-800">
                No invoices found in log
              </h3>
              <p className="text-xs text-slate-400 mt-1 max-w-sm mx-auto">
                {rawLogs.length === 0
                  ? `Invoices generated in the Invoices tab or Invoice Editor will automatically be saved and tracked in this log.`
                  : `No invoices matched your current search or month filter.`}
              </p>
            </div>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse border border-slate-200">
              <thead>
                <tr className="bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-3 px-3 border border-slate-200 w-10 text-center">
                    <input
                      type="checkbox"
                      checked={allFilteredSelected}
                      onChange={toggleSelectAllLogs}
                      aria-label="Select all invoices"
                      className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer w-4 h-4"
                    />
                  </th>
                  <th className="py-3 px-3.5 border border-slate-200">
                    Invoice No. &amp; Date
                  </th>
                  <th className="py-3 px-3.5 border border-slate-200">
                    {term.singular}
                  </th>
                  <th className="py-3 px-3 border border-slate-200">Month</th>
                  <th className="py-3 px-3 text-right border border-slate-200 bg-blue-50/40 text-blue-900">
                    Software Charges
                  </th>
                  <th className="py-3 px-3 border border-slate-200">
                    WhatsApp Charges
                  </th>
                  <th className="py-3 px-3 text-right border border-slate-200 bg-purple-50/40 text-purple-900">
                    Chatbot Charges
                  </th>
                  <th className="py-3 px-3 text-right border border-slate-200">
                    Prev. Dues
                  </th>
                  <th className="py-3 px-3 text-right border border-slate-200 font-bold">
                    Total Amount
                  </th>
                  <th className="py-3 px-3 text-right border border-slate-200">
                    Paid / Due
                  </th>
                  <th className="py-3 px-3.5 border border-slate-200">Status</th>
                  <th className="py-3 px-3 text-right border border-slate-200">
                    Actions &amp; Delete
                  </th>
                </tr>
              </thead>
              <tbody className="text-xs divide-y divide-slate-100">
                {filteredLogs.map((item) => {
                  const isSelected = selectedLogIds.includes(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isSelected
                          ? 'bg-emerald-50/60 hover:bg-emerald-50'
                          : 'hover:bg-slate-50/80'
                      }`}
                    >
                      {/* Left Checkbox */}
                      <td className="py-3.5 px-3 border border-slate-200 text-center">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleSelectLog(item.id)}
                          aria-label={`Select invoice ${item.invoiceNumber} for ${item.clientName}`}
                          className="rounded text-emerald-600 focus:ring-emerald-500 cursor-pointer w-4 h-4"
                        />
                      </td>

                      {/* Invoice No. & Generated Date */}
                      <td className="py-3.5 px-3.5 border border-slate-200">
                        <div className="font-mono font-bold text-slate-900">
                          {item.invoiceNumber || 'INV-001'}
                        </div>
                        <div className="text-[10px] text-slate-400 mt-0.5">
                          {item.generatedAt || item.invoiceDate}
                        </div>
                      </td>

                      {/* Client Name */}
                      <td className="py-3.5 px-3.5 border border-slate-200 font-semibold text-slate-900">
                        <div>{item.clientName}</div>
                        {item.clientPhone && (
                          <div className="text-[11px] font-normal text-slate-400">
                            {item.clientPhone}
                          </div>
                        )}
                      </td>

                      {/* Month */}
                      <td className="py-3.5 px-3 border border-slate-200 font-medium text-slate-700 whitespace-nowrap">
                        {item.month}
                      </td>

                      {/* Software Charges */}
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-blue-700 tabular-nums border border-slate-200 bg-blue-50/20">
                        {formatCurrency(item.softwareCharges, currency)}
                      </td>

                      {/* WhatsApp Charges */}
                      <td className="py-3.5 px-3 font-mono text-slate-600 border border-slate-200 whitespace-nowrap">
                        {item.whatsappBillingType === 'per_month' ||
                        (item.whatsappCharges > 0 &&
                          item.whatsappRate === 0 &&
                          item.whatsappMessages === 0) ? (
                          <span className="font-semibold text-slate-800">
                            {formatCurrency(item.whatsappCharges, currency)}
                          </span>
                        ) : (
                          <>
                            {item.whatsappRate} ×{' '}
                            {item.whatsappMessages.toLocaleString()} ={' '}
                            <span className="font-semibold text-slate-800">
                              {formatCurrency(item.whatsappCharges, currency)}
                            </span>
                          </>
                        )}
                      </td>

                      {/* Chatbot Charges */}
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-purple-700 tabular-nums border border-slate-200 bg-purple-50/20">
                        {formatCurrency(item.chatbotCharges, currency)}
                      </td>

                      {/* Prev Dues */}
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-slate-500 border border-slate-200">
                        {item.previousDues > 0 ? (
                          <span className="text-rose-600 font-semibold">
                            {formatCurrency(item.previousDues, currency)}
                          </span>
                        ) : (
                          `${currency} 0`
                        )}
                      </td>

                      {/* Total Amount */}
                      <td className="py-3.5 px-3 text-right font-mono font-bold text-slate-900 tabular-nums border border-slate-200">
                        {formatCurrency(item.totalAmount, currency)}
                      </td>

                      {/* Paid / Due */}
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums border border-slate-200">
                        <div className="text-emerald-700 font-semibold">
                          +{formatCurrency(item.amountPaid, currency)}
                        </div>
                        {item.remainingDues > 0 && (
                          <div className="text-rose-600 text-[11px]">
                            Due: {formatCurrency(item.remainingDues, currency)}
                          </div>
                        )}
                      </td>

                      {/* Status */}
                      <td className="py-3.5 px-3.5 border border-slate-200">
                        <span
                          className={`inline-flex items-center gap-1.5 font-semibold text-xs ${
                            item.status === 'Paid'
                              ? 'text-emerald-700'
                              : item.status === 'Partially Paid'
                              ? 'text-amber-700'
                              : 'text-rose-600'
                          }`}
                        >
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              item.status === 'Paid'
                                ? 'bg-emerald-600'
                                : item.status === 'Partially Paid'
                                ? 'bg-amber-500'
                                : 'bg-rose-600'
                            }`}
                          />
                          <span>{item.status}</span>
                        </span>
                      </td>

                      {/* Actions & Delete */}
                      <td className="py-3.5 px-3 text-right border border-slate-200">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onOpenInEditor(item.clientId, item.month, item.doc)
                            }
                            title="Open in Invoice Editor"
                            className="p-1.5 text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handlePrint(item)}
                            title="Print Invoice"
                            className="p-1.5 text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-lg transition-colors"
                          >
                            <Printer className="w-3.5 h-3.5 text-blue-600" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleDownload(item)}
                            title="Download PDF"
                            className="p-1.5 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openSharePlatformModal(item)}
                            title="Choose platform to send invoice PDF and text"
                            className="px-2.5 py-1.5 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors inline-flex items-center gap-1.5 text-[11px] font-semibold whitespace-nowrap"
                          >
                            <Share2 className="w-3.5 h-3.5" />
                            <span>Share</span>
                          </button>

                          {/* Delete Invoice Button */}
                          <button
                            type="button"
                            onClick={() => setDeleteModalItem(item)}
                            title="Delete this Invoice"
                            className="p-1.5 text-rose-600 bg-rose-50 hover:bg-rose-100 rounded-lg transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Delete Invoice Confirmation Modal */}
      {deleteModalItem && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Delete Invoice #{deleteModalItem.invoiceNumber}?
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Are you sure you want to delete the invoice for{' '}
                  <strong className="text-slate-800">
                    {deleteModalItem.clientName}
                  </strong>{' '}
                  for <strong>{deleteModalItem.month}</strong>?
                </p>
              </div>
            </div>

            <div className="p-3 bg-slate-50 rounded-xl border border-slate-200 text-xs space-y-2">
              <label className="flex items-start gap-2 cursor-pointer font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={resetLedgerOnDelete}
                  onChange={(e) => setResetLedgerOnDelete(e.target.checked)}
                  className="rounded text-rose-600 focus:ring-rose-500 mt-0.5"
                />
                <span>
                  Also reset this {term.singular.toLowerCase()}&apos;s billing record for{' '}
                  <strong>{deleteModalItem.month}</strong> in Check &amp; Balance
                </span>
              </label>
            </div>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setDeleteModalItem(null)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmDelete}
                className="px-4 py-2 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg transition-colors flex items-center gap-1.5"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Invoice</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clear Log Modal */}
      {showClearModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-1">
                <h3 className="text-sm font-bold text-slate-900">
                  Clear Invoice Log?
                </h3>
                <p className="text-xs text-slate-500 leading-relaxed">
                  Choose whether you want to clear invoices for{' '}
                  <strong>{selectedMonth}</strong> only, or clear all saved generated invoices completely.
                </p>
              </div>
            </div>

            <div className="flex flex-col gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  onClearInvoiceLog(selectedMonth);
                  setShowClearModal(false);
                  setToastMessage(`Cleared invoice logs for ${selectedMonth}`);
                  setTimeout(() => setToastMessage(null), 3500);
                }}
                className="w-full py-2.5 px-4 text-xs font-semibold text-slate-800 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors text-left flex items-center justify-between"
              >
                <span>Clear {selectedMonth} Only</span>
                <Trash2 className="w-3.5 h-3.5 text-slate-500" />
              </button>

              <button
                type="button"
                onClick={() => {
                  onClearInvoiceLog();
                  setShowClearModal(false);
                  setToastMessage('Cleared all generated invoice logs');
                  setTimeout(() => setToastMessage(null), 3500);
                }}
                className="w-full py-2.5 px-4 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-xl transition-colors text-left flex items-center justify-between"
              >
                <span>Clear All Months Completely</span>
                <Trash2 className="w-3.5 h-3.5" />
              </button>

              <button
                type="button"
                onClick={() => setShowClearModal(false)}
                className="w-full py-2 text-xs font-medium text-slate-500 hover:text-slate-800 text-center mt-1"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bulk WhatsApp Send Modal for Selected Invoice Log Entries */}
      {showBulkWhatsAppModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[90vh] flex flex-col">
            <div className="flex items-start justify-between pb-3 border-b border-slate-200 shrink-0">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Send Invoices via WhatsApp — PDF + Text ({selectedLogs.length})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Automatically sends both the PDF invoice file and formatted message text for every selected invoice.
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
                Sent (PDF + Text):{' '}
                <strong>{selectedLogs.filter((i) => bulkSentMap[i.id]).length}</strong> /{' '}
                {selectedLogs.length}
                {bulkQueueIndex !== null && selectedLogs[bulkQueueIndex] && (
                  <span className="block text-[11px] text-emerald-700 mt-0.5">
                    Next ready ({bulkQueueIndex + 1}/{selectedLogs.length}):{' '}
                    <strong>{selectedLogs[bulkQueueIndex].clientName}</strong>
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {bulkQueueIndex !== null && selectedLogs[bulkQueueIndex] ? (
                  <>
                    <button
                      type="button"
                      disabled={bulkSendingAll}
                      onClick={() =>
                        void executeBulkWhatsAppSend(selectedLogs, bulkQueueIndex)
                      }
                      className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg shadow-xs inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>
                        Send Next ({bulkQueueIndex + 1}/{selectedLogs.length}) — PDF + Text
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void executeBulkWhatsAppSend(selectedLogs, bulkQueueIndex, true)
                      }
                      className="px-3 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg"
                    >
                      Download PDFs + Open Chats
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    disabled={bulkSendingAll || selectedLogs.length === 0}
                    onClick={handleSendAllSelectedWhatsApp}
                    className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg shadow-xs inline-flex items-center gap-1.5"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>
                      {bulkSendingAll
                        ? 'Sending PDF + Text...'
                        : `Send All (${selectedLogs.length}) — PDF + Text`}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto space-y-2.5 pr-1 min-h-[180px]">
              {selectedLogs.map((item) => {
                const isSent = Boolean(bulkSentMap[item.id]);
                const enrichedDoc = getEnrichedDoc(item);
                const { messageText, normalizedPhone } = buildWhatsAppInvoiceShareData(
                  enrichedDoc,
                  currency
                );
                return (
                  <div
                    key={item.id}
                    className={`p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isSent
                        ? 'bg-emerald-50/40 border-emerald-200'
                        : 'bg-white border-slate-200'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 truncate">
                          {enrichedDoc.clientName || item.clientName}
                        </span>
                        <span className="font-mono text-xs text-blue-700 font-semibold">
                          #{item.invoiceNumber}
                        </span>
                        <span className="text-xs text-slate-500">· {item.month}</span>
                        {isSent && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 border border-emerald-300">
                            <Check className="w-2.5 h-2.5" />
                            Sent
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex items-center gap-3 flex-wrap">
                        <span className={normalizedPhone ? 'text-emerald-700 font-medium font-mono' : 'text-amber-600'}>
                          {normalizedPhone ? `WhatsApp: +${normalizedPhone}` : enrichedDoc.clientPhone || 'No Phone'}
                        </span>
                        <span>Total: <strong className="text-slate-900 font-mono">{formatCurrency(item.totalAmount, currency)}</strong></span>
                        <span>Due: <strong className="text-rose-600 font-mono">{formatCurrency(item.remainingDues, currency)}</strong></span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => openSharePlatformModal(item)}
                        className="px-2.5 py-2 text-xs font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1"
                        title="Choose platform to send PDF + text"
                      >
                        <Share2 className="w-3.5 h-3.5" />
                        <span>Share</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleWhatsApp(item)}
                        className={`px-3 py-2 text-xs font-bold rounded-lg inline-flex items-center gap-1.5 ${
                          isSent
                            ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>{isSent ? 'Resend' : 'WhatsApp'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDownload(item)}
                        title="Download PDF"
                        className="p-2 text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg border border-blue-200"
                      >
                        <Download className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard.writeText(messageText);
                          setBulkCopiedId(item.id);
                          setTimeout(() => setBulkCopiedId(null), 2000);
                        }}
                        title="Copy WhatsApp message"
                        className="p-2 text-slate-600 bg-slate-50 hover:bg-slate-100 rounded-lg border border-slate-200"
                      >
                        {bulkCopiedId === item.id ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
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
      )}

      {/* Share Invoice — Select Platform Tab / Modal (PDF File + Text Only) */}
      {sharePlatformModal && (() => {
        const cleanNormalized = normalizePhoneForWhatsApp(
          sharePlatformModal.phone.trim(),
          sharePlatformModal.enrichedDoc.companyPhone,
          currency
        );
        const supportsNativeShare = canSharePdfFilesNatively();

        return (
          <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4">
            <div className="bg-white rounded-2xl border border-slate-200 max-w-lg w-full p-5 sm:p-6 shadow-2xl space-y-4 max-h-[92vh] overflow-y-auto">
              <div className="flex items-start justify-between pb-3 border-b border-slate-200">
                <div className="flex items-center gap-2.5">
                  <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                    <Share2 className="w-4 h-4" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      Select Platform to Send Invoice
                    </h3>
                    <p className="text-xs text-slate-500">
                      {sharePlatformModal.enrichedDoc.clientName} · Invoice #
                      {sharePlatformModal.item.invoiceNumber} (
                      {sharePlatformModal.item.month})
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setSharePlatformModal(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded-lg"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              {/* PDF Attachment Strip */}
              <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-mono font-semibold text-slate-800 truncate">
                    {sharePlatformModal.filename}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    downloadInvoicePdfWithClientName(
                      sharePlatformModal.enrichedDoc,
                      currency
                    );
                    setToastMessage(
                      `Downloaded PDF (${sharePlatformModal.filename})`
                    );
                    setTimeout(() => setToastMessage(null), 3500);
                  }}
                  className="px-2.5 py-1 text-[11px] font-semibold text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-200 rounded-lg inline-flex items-center gap-1"
                >
                  <Download className="w-3 h-3" />
                  <span>Download PDF</span>
                </button>
              </div>

              {sharePlatformModal.nativeShareNotice && (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
                  {sharePlatformModal.nativeShareNotice}
                </div>
              )}

              {/* Platform Selection Grid */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Choose Platform (Sends PDF File + Summary Text Only)
                </label>

                {supportsNativeShare && (
                  <button
                    type="button"
                    onClick={() => void handleSendViaPlatform('native')}
                    className="w-full p-3 rounded-xl border-2 border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-left flex items-center justify-between gap-3 transition-colors"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-blue-600 text-white flex items-center justify-center shrink-0">
                        <Smartphone className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="text-xs font-bold text-slate-900">
                          All Device Apps (Share Sheet — PDF + Text)
                        </div>
                        <div className="text-[11px] text-slate-600">
                          Opens your device share menu to send the PDF file &amp; text directly
                        </div>
                      </div>
                    </div>
                    <ExternalLink className="w-4 h-4 text-blue-600 shrink-0" />
                  </button>
                )}

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => void handleSendViaPlatform('whatsapp')}
                    className="p-3 rounded-xl border border-emerald-200 bg-emerald-50/60 hover:bg-emerald-100 text-left flex items-center gap-2.5 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <MessageCircle className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">
                        WhatsApp
                      </div>
                      <div className="text-[10px] text-emerald-800 truncate">
                        {cleanNormalized
                          ? `+${cleanNormalized}`
                          : 'Pick contact in app'}
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSendViaPlatform('gmail')}
                    className="p-3 rounded-xl border border-rose-200 bg-rose-50/60 hover:bg-rose-100 text-left flex items-center gap-2.5 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">
                        Gmail
                      </div>
                      <div className="text-[10px] text-rose-800 truncate">
                        Opens compose tab
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSendViaPlatform('email')}
                    className="p-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left flex items-center gap-2.5 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-lg bg-slate-700 text-white flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">
                        Email App
                      </div>
                      <div className="text-[10px] text-slate-600 truncate">
                        Default mail client
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleSendViaPlatform('telegram')}
                    className="p-3 rounded-xl border border-sky-200 bg-sky-50/60 hover:bg-sky-100 text-left flex items-center gap-2.5 transition-colors"
                  >
                    <div className="w-9 h-9 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                      <Send className="w-4 h-4" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-slate-900">
                        Telegram
                      </div>
                      <div className="text-[10px] text-sky-800 truncate">
                        Opens share tab
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Optional WhatsApp Number Override */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    WhatsApp Number (Optional — clear to choose contact)
                  </label>
                  {sharePlatformModal.phone && (
                    <button
                      type="button"
                      onClick={() =>
                        setSharePlatformModal((prev) =>
                          prev ? { ...prev, phone: '' } : null
                        )
                      }
                      className="text-[11px] font-medium text-slate-500 hover:text-slate-800"
                    >
                      Clear
                    </button>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="tel"
                    value={sharePlatformModal.phone}
                    onChange={(e) =>
                      setSharePlatformModal((prev) =>
                        prev ? { ...prev, phone: e.target.value } : null
                      )
                    }
                    placeholder="Saved number or leave blank to pick recipient"
                    className="flex-1 px-3 py-2 text-xs rounded-lg border border-slate-300 focus:border-emerald-600 focus:outline-none font-mono"
                  />
                  {cleanNormalized && (
                    <span className="px-2.5 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-[11px] font-mono font-semibold shrink-0">
                      +{cleanNormalized}
                    </span>
                  )}
                </div>
              </div>

              {/* Editable Invoice Summary Text (No Link) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-semibold text-slate-700">
                    Invoice Message Text (Summary Only)
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard.writeText(
                        sharePlatformModal.messageText
                      );
                      setPdfTextCopied(true);
                      setTimeout(() => setPdfTextCopied(false), 2000);
                    }}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900 inline-flex items-center gap-1"
                  >
                    {pdfTextCopied ? (
                      <>
                        <Check className="w-3 h-3 text-emerald-600" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3 h-3" />
                        <span>Copy Text</span>
                      </>
                    )}
                  </button>
                </div>
                <textarea
                  rows={6}
                  value={sharePlatformModal.messageText}
                  onChange={(e) =>
                    setSharePlatformModal((prev) =>
                      prev ? { ...prev, messageText: e.target.value } : null
                    )
                  }
                  className="w-full p-3 rounded-xl bg-slate-900 text-slate-100 text-[11px] font-mono leading-relaxed border border-slate-700 focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setSharePlatformModal(null)}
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
