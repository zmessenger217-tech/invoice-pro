import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Edit3,
  FileSpreadsheet,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  Receipt,
  RotateCcw,
  ScrollText,
  Settings,
  ToggleLeft,
  Trash2,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import { AuthAndOnboarding } from './components/AuthAndOnboarding';
import { AccountManagementView } from './components/AccountManagementView';
import { ClientBillingViews } from './components/ClientBillingViews';
import { FinanceAndSettingsViews } from './components/FinanceAndSettingsViews';
import { InvoiceLogView } from './components/InvoiceLogView';
import { InvoicePreviewAndEditor } from './components/InvoicePreviewAndEditor';
import { PublicInvoicePdfViewer } from './components/PublicInvoicePdfViewer';
import { ReportsAndAnalyticsView } from './components/ReportsAndAnalyticsView';
import { SchoolChargesAndPartnerListView } from './components/SchoolChargesAndPartnerListView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallModal';
import {
  AVAILABLE_MONTHS,
  CATEGORY_MAP,
  createPaymentTimestamp,
  getCurrentMonthLabel,
  getDueDateForMonth,
  getIssueDateForMonth,
  getOrComputeMonthlyRecord,
  getTerminology,
  INITIAL_CLIENTS,
  INITIAL_COMPANY_PROFILE,
  INITIAL_EXPENSES,
  INITIAL_PARTNERS,
  isClientInvoiceGenerated,
  parseMonthLabel,
  syncPartnerWhatsappSplitForMonth,
} from './data/initialData';
import {
  auth,
  clearAllExpensesInFirestore,
  createExpenseInFirestore,
  deleteClientFromFirestore,
  deleteExpenseFromFirestore,
  deletePartnerFromFirestore,
  deleteAccountFromFirestore,
  loadOrBootstrapWorkspace,
  onAuthStateChanged,
  signInWithEmailPassword,
  signOutFirebaseUser,
  signUpWithEmailPassword,
  subscribeToWorkspaceRealtime,
  syncClientToFirestore,
  syncPartnerToFirestore,
  syncAccountToFirestore,
  syncWorkspaceProfileToFirestore,
  User,
} from './firebase';
import {
  AccountItem,
  ActiveNavTab,
  AuthScreenMode,
  ClientEntity,
  CompanyProfile,
  DeletedHistoryItem,
  ExpenseItem,
  GeneratedReceiptItem,
  InvoiceEditableDocument,
  PartnerItem,
  PaymentStatus,
  PaymentTransaction,
  SoftwareCategory,
} from './types';
import {
  buildEditableInvoiceFromClient,
  downloadInvoicePdfWithClientName,
  printInvoiceDocument,
  sendInvoicePdfAndTextViaWhatsApp,
} from './utils/invoicePdf';
import {
  DEFAULT_BRAND_LOGO_DATA_URL,
  DEFAULT_BRAND_LOGO_PATH,
  resolveActiveLogoUrl,
} from './utils/usePWAInstall';

const SESSION_UID_KEY = 'invoicepro_active_session_uid';
function getAccountStorageKey(uid: string): string {
  return `invoicepro_workspace_uid_${uid}`;
}

function AuthenticatedApp() {
  // Always start on the Login / Sign Up flow first as requested
  const [authScreenMode, setAuthScreenMode] =
    useState<AuthScreenMode>('login');
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const isSigningUpRef = useRef(false);
  const [activeTab, setActiveTab] = useState<ActiveNavTab>('dashboard');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getCurrentMonthLabel()
  );
  const [realWorldMonth, setRealWorldMonth] = useState<string>(() =>
    getCurrentMonthLabel()
  );
  const lastRealWorldMonthRef = useRef<string>(getCurrentMonthLabel());

  // Remove any legacy shared localStorage keys on mount so accounts never share browser cache
  useEffect(() => {
    try {
      localStorage.removeItem('invoicepro_workspace_v1');
      localStorage.removeItem('invoicepro_workspace_clean_v2');
    } catch {
      // ignore
    }
  }, []);

  const [company, setCompany] = useState<CompanyProfile>(() => ({
    ...INITIAL_COMPANY_PROFILE,
    logoDataUrl: DEFAULT_BRAND_LOGO_DATA_URL,
  }));

  const [clients, setClients] = useState<ClientEntity[]>(INITIAL_CLIENTS);

  const [expenses, setExpenses] = useState<ExpenseItem[]>(INITIAL_EXPENSES);

  const [partners, setPartners] = useState<PartnerItem[]>(INITIAL_PARTNERS);

  const [accounts, setAccounts] = useState<AccountItem[]>([]);

  const handleSaveAccount = async (account: AccountItem, isNew: boolean) => {
    const updatedList = isNew
      ? [account, ...accounts]
      : accounts.map((acc) => (acc.id === account.id ? account : acc));
    setAccounts(updatedList);
    if (firebaseUser) {
      try {
        await syncAccountToFirestore(firebaseUser.uid, account, isNew);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleDeleteAccount = async (accountId: string) => {
    const updatedList = accounts.filter((acc) => acc.id !== accountId);
    setAccounts(updatedList);
    if (firebaseUser) {
      try {
        await deleteAccountFromFirestore(firebaseUser.uid, accountId);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const [centerPopup, setCenterPopup] = useState<{
    title: string;
    message: string;
    type: 'success' | 'delete' | 'info';
    undoAction?: () => void;
    undoLabel?: string;
  } | null>(null);
  const popupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showCenterPopup = (
    title: string,
    message: string,
    type: 'success' | 'delete' | 'info' = 'success',
    undoAction?: () => void,
    undoLabel = 'Undo'
  ) => {
    if (popupTimerRef.current) {
      clearTimeout(popupTimerRef.current);
    }
    setCenterPopup({ title, message, type, undoAction, undoLabel });
    popupTimerRef.current = setTimeout(
      () => {
        setCenterPopup(null);
      },
      undoAction ? 6500 : 2200
    );
  };

  const companyRef = useRef<CompanyProfile>(company);
  companyRef.current = company;

  const partnersRef = useRef<PartnerItem[]>(partners);
  partnersRef.current = partners;

  const pushDeletedHistory = async (entry: DeletedHistoryItem) => {
    const baseCompany = companyRef.current;
    const nextHistory = [
      entry,
      ...(baseCompany.deletedHistory || []).filter((h) => h.id !== entry.id),
    ].slice(0, 25);
    const nextCompanySnapshot: CompanyProfile = {
      ...baseCompany,
      deletedHistory: nextHistory,
    };
    companyRef.current = nextCompanySnapshot;
    setCompany(nextCompanySnapshot);
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await syncWorkspaceProfileToFirestore(activeUser.uid, nextCompanySnapshot);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const removeDeletedHistoryEntry = async (historyId: string) => {
    const baseCompany = companyRef.current;
    const nextHistory = (baseCompany.deletedHistory || []).filter(
      (h) => h.id !== historyId
    );
    const nextCompanySnapshot: CompanyProfile = {
      ...baseCompany,
      deletedHistory: nextHistory,
    };
    companyRef.current = nextCompanySnapshot;
    setCompany(nextCompanySnapshot);
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await syncWorkspaceProfileToFirestore(activeUser.uid, nextCompanySnapshot);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleRestoreDeletedItem = async (
    historyId: string,
    directEntry?: DeletedHistoryItem
  ) => {
    const item =
      directEntry ||
      (companyRef.current.deletedHistory || []).find((h) => h.id === historyId);
    if (!item) return;

    const activeUser = firebaseUser || auth.currentUser;

    if (item.type === 'partner' && item.payload.partner) {
      const partnerToRestore = item.payload.partner;
      const expensesToRestore = item.payload.expenses || [];
      setPartners((prev) => {
        const exists = prev.some((p) => p.id === partnerToRestore.id);
        return exists
          ? prev.map((p) => (p.id === partnerToRestore.id ? partnerToRestore : p))
          : [...prev, partnerToRestore];
      });
      if (expensesToRestore.length > 0) {
        setExpenses((prev) => {
          const restoredIds = new Set(expensesToRestore.map((e) => e.id));
          return [...expensesToRestore, ...prev.filter((e) => !restoredIds.has(e.id))];
        });
      }
      await removeDeletedHistoryEntry(historyId);
      showCenterPopup(
        'Partner Restored',
        `${partnerToRestore.name} and their payment history have been restored.`,
        'success'
      );
      if (activeUser) {
        try {
          await syncPartnerToFirestore(activeUser.uid, partnerToRestore, true);
          for (const exp of expensesToRestore) {
            await createExpenseInFirestore(activeUser.uid, exp);
          }
        } catch (err) {
          console.error(err);
        }
      }
      return;
    }

    if (
      item.type === 'partner_payment' &&
      item.payload.partnerId &&
      item.payload.month &&
      item.payload.previousPaidMonthRecord
    ) {
      const { partnerId, partnerName, month, previousPaidMonthRecord } =
        item.payload;
      const expensesToRestore = item.payload.expenses || [];
      const existingPartner = partnersRef.current.find((p) => p.id === partnerId);
      const restoredPartnerObj: PartnerItem | null = existingPartner
        ? {
            ...existingPartner,
            paidMonths: {
              ...existingPartner.paidMonths,
              [month]: previousPaidMonthRecord,
            },
          }
        : null;
      if (restoredPartnerObj) {
        setPartners((prev) =>
          prev.map((p) => (p.id === partnerId ? restoredPartnerObj : p))
        );
      }
      if (expensesToRestore.length > 0) {
        setExpenses((prev) => {
          const restoredIds = new Set(expensesToRestore.map((e) => e.id));
          return [...expensesToRestore, ...prev.filter((e) => !restoredIds.has(e.id))];
        });
      }
      await removeDeletedHistoryEntry(historyId);
      showCenterPopup(
        'Partner Payment Restored',
        `Restored ${partnerName || 'partner'}'s payment details for ${month}.`,
        'success'
      );
      if (activeUser && restoredPartnerObj) {
        try {
          await syncPartnerToFirestore(activeUser.uid, restoredPartnerObj, false);
          for (const exp of expensesToRestore) {
            await createExpenseInFirestore(activeUser.uid, exp);
          }
        } catch (err) {
          console.error(err);
        }
      }
      return;
    }

    if (item.type === 'expense' && item.payload.expense) {
      const expToRestore = item.payload.expense;
      setExpenses((prev) => {
        const exists = prev.some((e) => e.id === expToRestore.id);
        return exists
          ? prev.map((e) => (e.id === expToRestore.id ? expToRestore : e))
          : [expToRestore, ...prev];
      });
      await removeDeletedHistoryEntry(historyId);
      showCenterPopup(
        'Expense Restored',
        `${expToRestore.description} has been restored.`,
        'success'
      );
      if (activeUser) {
        try {
          await createExpenseInFirestore(activeUser.uid, expToRestore);
        } catch (err) {
          console.error(err);
        }
      }
      return;
    }

    if (item.type === 'client' && item.payload.client) {
      const clientToRestore = item.payload.client;
      setClients((prev) => {
        const exists = prev.some((c) => c.id === clientToRestore.id);
        return exists
          ? prev.map((c) => (c.id === clientToRestore.id ? clientToRestore : c))
          : [...prev, clientToRestore];
      });
      await removeDeletedHistoryEntry(historyId);
      showCenterPopup(
        `${term.singular} Restored`,
        `${clientToRestore.name} has been restored.`,
        'success'
      );
      if (activeUser) {
        try {
          await syncClientToFirestore(activeUser.uid, clientToRestore, true);
        } catch (err) {
          console.error(err);
        }
      }
      return;
    }

    if (
      item.type === 'client_payment' &&
      item.payload.clientId &&
      item.payload.month &&
      item.payload.previousClientMonthlyRecord
    ) {
      const { clientId, month, previousClientMonthlyRecord } = item.payload;
      const targetClient = clients.find((c) => c.id === clientId);
      if (targetClient) {
        const updatedRecords = {
          ...(targetClient.monthlyRecords || {}),
          [month]: previousClientMonthlyRecord,
        };
        const affectedMonths = new Set<string>([month]);
        const startIdx = AVAILABLE_MONTHS.indexOf(month);
        if (startIdx !== -1) {
          let carryDues = previousClientMonthlyRecord.remainingDues;
          for (let i = startIdx + 1; i < AVAILABLE_MONTHS.length; i++) {
            const nextM = AVAILABLE_MONTHS[i];
            if (updatedRecords[nextM]) {
              const nextRec = updatedRecords[nextM];
              const nextTotal = nextRec.currentMonthTotal + carryDues;
              const nextRemaining =
                nextTotal < 0
                  ? nextTotal - nextRec.amountPaid
                  : Math.max(0, nextTotal - nextRec.amountPaid);
              const nextStatus: PaymentStatus =
                nextRemaining <= 0
                  ? 'Paid'
                  : nextRec.amountPaid > 0
                  ? 'Partially Paid'
                  : 'Unpaid';
              updatedRecords[nextM] = {
                ...nextRec,
                previousDues: carryDues,
                totalAmount: nextTotal,
                remainingDues: nextRemaining,
                status: nextStatus,
              };
              affectedMonths.add(nextM);
              carryDues = nextRemaining;
            }
          }
        }
        const restoredClient: ClientEntity = {
          ...targetClient,
          monthlyRecords: updatedRecords,
        };
        setClients((prev) =>
          prev.map((c) => (c.id === clientId ? restoredClient : c))
        );
        let updatedCompany = companyRef.current;
        if (
          updatedCompany.receiptLog?.some(
            (r) => r.clientId === clientId && affectedMonths.has(r.month)
          )
        ) {
          const updatedLog = updatedCompany.receiptLog.map((r) => {
            if (r.clientId === clientId && affectedMonths.has(r.month)) {
              const recForMonth = updatedRecords[r.month];
              if (!recForMonth) return r;
              const docData = buildEditableInvoiceFromClient(
                updatedCompany,
                restoredClient,
                r.month
              );
              return {
                ...r,
                previousDues: recForMonth.previousDues,
                totalAmount: recForMonth.totalAmount,
                amountPaid: recForMonth.amountPaid,
                remainingDues: recForMonth.remainingDues,
                status: recForMonth.status,
                doc: docData,
              };
            }
            return r;
          });
          updatedCompany = { ...updatedCompany, receiptLog: updatedLog };
          setCompany(updatedCompany);
        }
        if (editorClientId === clientId) {
          setInvoiceDoc(
            buildEditableInvoiceFromClient(updatedCompany, restoredClient, month)
          );
        }
        await removeDeletedHistoryEntry(historyId);
        showCenterPopup(
          'Payment Restored',
          `Restored payment record for ${targetClient.name} (${month}).`,
          'success'
        );
        if (activeUser) {
          try {
            await Promise.all([
              syncClientToFirestore(activeUser.uid, restoredClient, false),
              syncWorkspaceProfileToFirestore(activeUser.uid, updatedCompany),
            ]);
          } catch (err) {
            console.error(err);
          }
        }
      }
      return;
    }

    if (item.type === 'monthly_reset') {
      const expensesToRestore = item.payload.expenses || [];
      const partnersToRestore = item.payload.partnersSnapshot || [];
      if (expensesToRestore.length > 0) {
        setExpenses(expensesToRestore);
      }
      if (partnersToRestore.length > 0) {
        setPartners(partnersToRestore);
      }
      await removeDeletedHistoryEntry(historyId);
      showCenterPopup(
        'Expenses & Partner Payouts Restored',
        `Restored reset data for ${item.payload.month || selectedMonth}.`,
        'success'
      );
      if (activeUser) {
        try {
          for (const exp of expensesToRestore) {
            await createExpenseInFirestore(activeUser.uid, exp);
          }
          for (const p of partnersToRestore) {
            await syncPartnerToFirestore(activeUser.uid, p, false);
          }
        } catch (err) {
          console.error(err);
        }
      }
    }
  };

  const handleClearDeletedItem = async (historyId: string) => {
    await removeDeletedHistoryEntry(historyId);
  };

  const handleRestoreOrphanPartner = async (recoveredPartner: PartnerItem) => {
    const existing = partnersRef.current.find(
      (p) =>
        p.id === recoveredPartner.id ||
        p.name.trim().toLowerCase() === recoveredPartner.name.trim().toLowerCase()
    );
    const partnerToSync: PartnerItem = existing
      ? {
          ...existing,
          paidMonths: {
            ...recoveredPartner.paidMonths,
            ...existing.paidMonths,
          },
        }
      : recoveredPartner;

    setPartners((prev) => {
      const alreadyExists = prev.some((p) => p.id === partnerToSync.id);
      return alreadyExists
        ? prev.map((p) => (p.id === partnerToSync.id ? partnerToSync : p))
        : [...prev, partnerToSync];
    });
    showCenterPopup(
      'Partner Details Recovered',
      `${partnerToSync.name} has been restored from your existing records.`,
      'success'
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await syncPartnerToFirestore(activeUser.uid, partnerToSync, false);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const [editorClientId, setEditorClientId] = useState<string>('');
  const [invoiceDoc, setInvoiceDoc] = useState<InvoiceEditableDocument>(() =>
    buildEditableInvoiceFromClient(
      INITIAL_COMPANY_PROFILE,
      undefined,
      getCurrentMonthLabel()
    )
  );
  const noteSyncTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingSyncRef = useRef<{
    client?: ClientEntity;
    company?: CompanyProfile;
  }>({});

  // Keep invoiceDoc and editorClientId dynamically synced with the current account's clients, company, and selectedMonth
  useEffect(() => {
    const validClient =
      clients.find((c) => c.id === editorClientId) || clients[0] || undefined;
    const nextClientId = validClient ? validClient.id : '';
    if (nextClientId !== editorClientId) {
      setEditorClientId(nextClientId);
    }
    setInvoiceDoc(
      buildEditableInvoiceFromClient(company, validClient, selectedMonth)
    );
  }, [selectedMonth, clients, company]);

  // Automatically persist invoiceNote, QR codes, and charge edits (including WhatsApp charges) to client ledger & workspace Firestore as user edits
  const handleChangeInvoiceDoc = (nextDoc: InvoiceEditableDocument) => {
    const noteChanged = nextDoc.invoiceNote !== invoiceDoc.invoiceNote;
    const qrsChanged = nextDoc.qrCodes !== invoiceDoc.qrCodes;
    const chargesChanged =
      nextDoc.softwareCharges !== invoiceDoc.softwareCharges ||
      nextDoc.whatsappCharges !== invoiceDoc.whatsappCharges ||
      nextDoc.whatsappRate !== invoiceDoc.whatsappRate ||
      nextDoc.whatsappMessages !== invoiceDoc.whatsappMessages ||
      nextDoc.whatsappBillingType !== invoiceDoc.whatsappBillingType ||
      nextDoc.chatbotCharges !== invoiceDoc.chatbotCharges ||
      nextDoc.previousDues !== invoiceDoc.previousDues ||
      nextDoc.amountPaid !== invoiceDoc.amountPaid;

    const month = nextDoc.billingMonth || selectedMonth;
    const target =
      clients.find((c) => c.id === nextDoc.clientId) ||
      clients.find((c) => c.id === editorClientId) ||
      clients[0];

    let effectiveNextDoc = nextDoc;
    let updatedClientForSync: ClientEntity | undefined;

    if (target && (noteChanged || chargesChanged)) {
      const currentRec = getOrComputeMonthlyRecord(target, month);
      const billingType =
        nextDoc.whatsappBillingType ||
        currentRec.whatsappBillingType ||
        target.whatsappBillingType ||
        'per_message';
      const softwareCharges = Number(nextDoc.softwareCharges) || 0;
      const whatsappRate = Number(nextDoc.whatsappRate) || 0;
      const whatsappMessages = Number(nextDoc.whatsappMessages) || 0;
      const computedPerMsg = Math.round(whatsappRate * whatsappMessages);
      const directWhatsapp = Number(nextDoc.whatsappCharges) || 0;
      const whatsappCharges =
        billingType === 'per_month'
          ? directWhatsapp > 0
            ? directWhatsapp
            : computedPerMsg
          : computedPerMsg > 0
          ? computedPerMsg
          : directWhatsapp;
      const chatbotCharges = Number(nextDoc.chatbotCharges) || 0;
      const previousDues = Number(nextDoc.previousDues) || 0;
      const currentMonthTotal =
        softwareCharges + whatsappCharges + chatbotCharges;
      const totalAmount = currentMonthTotal + previousDues;

      // If this client was already marked Paid, and the user added WhatsApp/service charges without manually changing amountPaid, keep amountPaid synced with totalAmount so revenue updates immediately
      const wasPaidInFull =
        currentRec.status === 'Paid' &&
        currentRec.totalAmount > 0 &&
        currentRec.amountPaid >= currentRec.totalAmount;
      const userEditedAmountPaidDirectly =
        nextDoc.amountPaid !== invoiceDoc.amountPaid;
      const amountPaid =
        wasPaidInFull && !userEditedAmountPaidDirectly
          ? totalAmount
          : Number(nextDoc.amountPaid) || 0;

      const remainingDues =
        totalAmount < 0
          ? totalAmount - amountPaid
          : Math.max(0, totalAmount - amountPaid);
      const status =
        remainingDues <= 0
          ? 'Paid'
          : amountPaid > 0
          ? 'Partially Paid'
          : 'Unpaid';

      effectiveNextDoc = {
        ...nextDoc,
        whatsappBillingType: billingType,
        whatsappCharges,
        whatsappLabel:
          billingType === 'per_month' && nextDoc.whatsappLabel?.includes('(')
            ? 'WhatsApp Charges'
            : nextDoc.whatsappLabel || (billingType === 'per_month' ? 'WhatsApp Charges' : `WhatsApp Charges (${whatsappRate} × ${whatsappMessages.toLocaleString()})`),
        amountPaid,
        status,
      };

      const isPerMessageOnly = billingType === 'per_message';
      const partnerSplit = syncPartnerWhatsappSplitForMonth(
        currentRec,
        target,
        billingType,
        whatsappCharges,
        softwareCharges,
        chatbotCharges
      );
      updatedClientForSync = {
        ...target,
        softwareCharges: softwareCharges >= 0 ? softwareCharges : target.softwareCharges,
        whatsappEnabled: whatsappCharges > 0 ? true : target.whatsappEnabled,
        whatsappBillingType: isPerMessageOnly ? target.whatsappBillingType : billingType,
        whatsappRate: isPerMessageOnly ? target.whatsappRate : Math.max(0, whatsappRate),
        whatsappMessages: 0,
        whatsappCharges: isPerMessageOnly ? target.whatsappCharges : Math.max(0, whatsappCharges),
        chatbotCharges: chatbotCharges >= 0 ? chatbotCharges : target.chatbotCharges,
        monthlyRecords: {
          ...target.monthlyRecords,
          [month]: {
            ...currentRec,
            softwareCharges,
            whatsappBillingType: billingType,
            whatsappRate,
            whatsappMessages,
            whatsappCharges,
            chatbotCharges,
            previousDues,
            currentMonthTotal,
            totalAmount,
            amountPaid,
            remainingDues,
            status,
            ...partnerSplit,
            invoiceNote: effectiveNextDoc.invoiceNote ?? '',
          },
        },
      };
      setClients((prev) =>
        prev.map((c) => (c.id === target.id ? updatedClientForSync! : c))
      );
    }

    setInvoiceDoc(effectiveNextDoc);

    if (!noteChanged && !qrsChanged && !chargesChanged) return;

    const updatedReceiptLog = Array.isArray(company.receiptLog)
      ? company.receiptLog.map((r) => {
          if (target && r.clientId === target.id && r.month === month) {
            const rec = updatedClientForSync
              ? getOrComputeMonthlyRecord(updatedClientForSync, month)
              : undefined;
            return {
              ...r,
              softwareCharges:
                rec?.softwareCharges ?? effectiveNextDoc.softwareCharges,
              whatsappBillingType:
                rec?.whatsappBillingType ??
                effectiveNextDoc.whatsappBillingType,
              whatsappRate: rec?.whatsappRate ?? effectiveNextDoc.whatsappRate,
              whatsappMessages:
                rec?.whatsappMessages ?? effectiveNextDoc.whatsappMessages,
              whatsappCharges:
                rec?.whatsappCharges ?? effectiveNextDoc.whatsappCharges,
              chatbotCharges:
                rec?.chatbotCharges ?? effectiveNextDoc.chatbotCharges,
              previousDues: rec?.previousDues ?? effectiveNextDoc.previousDues,
              currentMonthTotal: rec?.currentMonthTotal ?? r.currentMonthTotal,
              totalAmount: rec?.totalAmount ?? r.totalAmount,
              amountPaid: rec?.amountPaid ?? effectiveNextDoc.amountPaid,
              remainingDues: rec?.remainingDues ?? r.remainingDues,
              status: rec?.status ?? effectiveNextDoc.status,
              invoiceNote: effectiveNextDoc.invoiceNote ?? '',
              doc: {
                ...r.doc,
                ...effectiveNextDoc,
                invoiceNote: effectiveNextDoc.invoiceNote ?? '',
                qrCodes: effectiveNextDoc.qrCodes || r.doc?.qrCodes,
              },
            };
          }
          return r;
        })
      : company.receiptLog;

    const updatedCompanyForSync: CompanyProfile = {
      ...company,
      defaultInvoiceNote: noteChanged
        ? effectiveNextDoc.invoiceNote ?? ''
        : company.defaultInvoiceNote,
      qrCodes:
        qrsChanged && effectiveNextDoc.qrCodes
          ? effectiveNextDoc.qrCodes
          : company.qrCodes,
      qrCodeDataUrl:
        qrsChanged && effectiveNextDoc.qrCodes?.[0]?.dataUrl
          ? effectiveNextDoc.qrCodes[0].dataUrl
          : company.qrCodeDataUrl,
      receiptLog: updatedReceiptLog,
    };
    setCompany(updatedCompanyForSync);

    pendingSyncRef.current = {
      client: updatedClientForSync || pendingSyncRef.current.client,
      company: updatedCompanyForSync,
    };

    if (noteSyncTimeoutRef.current) {
      clearTimeout(noteSyncTimeoutRef.current);
    }
    noteSyncTimeoutRef.current = setTimeout(async () => {
      const activeUser = firebaseUser || auth.currentUser;
      const toSync = pendingSyncRef.current;
      pendingSyncRef.current = {};
      if (!activeUser) return;
      try {
        await Promise.all([
          toSync.client
            ? syncClientToFirestore(activeUser.uid, toSync.client, false)
            : Promise.resolve(),
          toSync.company
            ? syncWorkspaceProfileToFirestore(activeUser.uid, toSync.company)
            : Promise.resolve(),
        ]);
      } catch (err) {
        console.error(err);
      }
    }, 350);
  };

  // Save cache strictly under the authenticated user's UID key only
  useEffect(() => {
    if (!firebaseUser) return;
    try {
      localStorage.setItem(
        getAccountStorageKey(firebaseUser.uid),
        JSON.stringify({ company, clients, expenses, partners, accounts })
      );
    } catch {
      // ignore
    }
  }, [firebaseUser, company, clients, expenses, partners, accounts]);

  // Ensure default brand logo is converted to a base64 Data URL so jsPDF and Print always render it
  useEffect(() => {
    if (
      company.logoDataUrl &&
      company.logoDataUrl.startsWith('data:image/') &&
      company.logoDataUrl !== DEFAULT_BRAND_LOGO_DATA_URL
    ) {
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 160;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, 160, 160);
          const dataUrl = canvas.toDataURL('image/png');
          setCompany((prev) => ({ ...prev, logoDataUrl: dataUrl }));
          setInvoiceDoc((prev) => ({ ...prev, logoDataUrl: dataUrl }));
        }
      } catch {
        // ignore canvas security fallback
      }
    };
    img.src = DEFAULT_BRAND_LOGO_PATH;
  }, []);

  // Dynamically update document title and favicon/app icon with company name and logo
  useEffect(() => {
    if (company.name) {
      document.title = `${company.name} — Invoice & Finance Manager`;
    }
    const activeLogoUrl = resolveActiveLogoUrl(company.logoDataUrl);
    const appleTouchIcon = document.getElementById('dynamic-apple-touch-icon') as HTMLLinkElement;
    const favicon = document.getElementById('dynamic-favicon') as HTMLLinkElement;
    if (appleTouchIcon && activeLogoUrl) {
      appleTouchIcon.href = activeLogoUrl;
    }
    if (favicon && activeLogoUrl) {
      favicon.href = activeLogoUrl;
    }
  }, [company.name, company.logoDataUrl]);

  // Listen to Firebase Auth state changes — only restore active tab session if user explicitly logged in during this session
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const activeSessionUid = sessionStorage.getItem(SESSION_UID_KEY);
        if (activeSessionUid === user.uid) {
          setFirebaseUser(user);
          if (!isSigningUpRef.current) {
            setAuthScreenMode((prev) => (prev === 'login' ? 'app' : prev));
          }
        }
      } else {
        setFirebaseUser(null);
      }
    });
    return () => unsubscribe();
  }, []);

  // Real-time Firestore synchronization via onSnapshot whenever user is authenticated
  useEffect(() => {
    if (!firebaseUser) return;

    const unsubscribeRealtime = subscribeToWorkspaceRealtime(
      firebaseUser,
      {
        ...INITIAL_COMPANY_PROFILE,
        logoDataUrl: DEFAULT_BRAND_LOGO_DATA_URL,
      },
      {
        onCompanyChange: (remoteCompany) => {
          setCompany(remoteCompany);
          setInvoiceDoc((prev) => ({
            ...prev,
            headerTitle:
              remoteCompany.invoiceHeaderTitle || prev.headerTitle || 'INVOICE',
            headerNote: remoteCompany.invoiceHeaderNote ?? prev.headerNote,
            invoiceDate: remoteCompany.defaultIssueDate || prev.invoiceDate,
            dueDate: remoteCompany.defaultDueDate || prev.dueDate,
            companyName: remoteCompany.name || prev.companyName,
            companyTagline: remoteCompany.tagline,
            companyPhone: remoteCompany.phone,
            companyEmail: remoteCompany.email,
            companyWebsite: remoteCompany.website,
            footerThankYou:
              remoteCompany.invoiceFooterThankYou || prev.footerThankYou,
            footerTerms: remoteCompany.invoiceFooterTerms ?? prev.footerTerms,
            qrLabel: remoteCompany.qrLabel || prev.qrLabel,
            showQrCode: remoteCompany.showQrCode !== false,
            logoDataUrl: resolveActiveLogoUrl(remoteCompany.logoDataUrl),
            qrCodeDataUrl: remoteCompany.qrCodeDataUrl,
            qrCodes:
              remoteCompany.qrCodes && remoteCompany.qrCodes.length > 0
                ? remoteCompany.qrCodes
                : prev.qrCodes,
            invoiceNote:
              prev.invoiceNote || remoteCompany.defaultInvoiceNote || '',
            theme: remoteCompany.invoiceTheme || prev.theme,
            softwareLabel:
              remoteCompany.defaultSoftwareLabel || prev.softwareLabel,
            chatbotLabel:
              remoteCompany.defaultChatbotLabel || prev.chatbotLabel,
          }));
        },
        onClientsChange: (remoteClients) => {
          setClients(remoteClients);
        },
        onExpensesChange: (remoteExpenses) => {
          setExpenses(remoteExpenses);
        },
        onPartnersChange: (remotePartners) => {
          setPartners(remotePartners);
        },
        onAccountsChange: (remoteAccounts) => {
          setAccounts(remoteAccounts);
        },
      }
    );

    return () => {
      unsubscribeRealtime();
    };
  }, [firebaseUser]);

  // Real-time calendar monitor: automatically switches to the new month when a new month starts in the real world
  useEffect(() => {
    const checkRealWorldMonthRollover = () => {
      const currentMonthNow = getCurrentMonthLabel();
      if (currentMonthNow !== lastRealWorldMonthRef.current) {
        lastRealWorldMonthRef.current = currentMonthNow;
        setRealWorldMonth(currentMonthNow);
        setSelectedMonth(currentMonthNow);
        showCenterPopup(
          'New Month Started',
          `Real-time calendar advanced to ${currentMonthNow}. Billing cycle updated automatically.`,
          'info'
        );
      }
    };

    const intervalId = setInterval(checkRealWorldMonthRollover, 5000);
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkRealWorldMonthRollover();
      }
    };
    window.addEventListener('focus', checkRealWorldMonthRollover);
    document.addEventListener('visibilitychange', handleVisibilityOrFocus);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('focus', checkRealWorldMonthRollover);
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    };
  }, []);

  const term = useMemo(() => getTerminology(company), [company]);

  const activeClients = useMemo(
    () => clients.filter((c) => c.enabled),
    [clients]
  );

  const activeLedgerRecords = useMemo(
    () =>
      activeClients.map((c) => getOrComputeMonthlyRecord(c, selectedMonth)),
    [activeClients, selectedMonth]
  );

  // Monthly revenue is only updated when someone pays (actual collected cash flow), not pre-added scheduled data
  const monthlyRevenue = useMemo(
    () => activeLedgerRecords.reduce((sum, r) => sum + r.amountPaid, 0),
    [activeLedgerRecords]
  );

  const totalCollected = monthlyRevenue;

  const totalOutstandingDues = useMemo(
    () => activeLedgerRecords.reduce((sum, r) => sum + r.remainingDues, 0),
    [activeLedgerRecords]
  );

  const activeExpenses = useMemo(() => {
    return expenses.filter((e) => {
      const isPartnerExpense =
        e.category === 'Partner Payout' ||
        e.id.startsWith('exp-partner-') ||
        Boolean(e.partnerId) ||
        Boolean(e.partnerName);
      if (!isPartnerExpense) return true;

      const matchedPartner = partners.find(
        (p) =>
          p.id === e.partnerId ||
          e.id.includes(p.id) ||
          (e.partnerName &&
            p.name.trim().toLowerCase() === e.partnerName.trim().toLowerCase())
      );
      if (!matchedPartner) return false;
      const monthInfo = matchedPartner.paidMonths?.[e.month];
      const hasPaidAmount =
        monthInfo?.amountPaid !== undefined
          ? Number(monthInfo.amountPaid) > 0
          : Boolean(monthInfo?.paid);
      return hasPaidAmount;
    });
  }, [expenses, partners]);

  const partnerPayoutsTotal = useMemo(
    () =>
      partners.reduce((sum, p) => {
        const monthInfo = p.paidMonths[selectedMonth];
        const isPaid = Boolean(monthInfo?.paid);
        const isAbdulSattar =
          p.id === 'part-abdul-sattar' ||
          p.name.trim().toUpperCase().includes('ABDUL SATTAR') ||
          partners.length === 1;
        const linkedSchoolsTotal = activeClients
          .map((c) => {
            const rec = getOrComputeMonthlyRecord(c, selectedMonth);
            const explicitPartnerId = rec.partnerId || c.partnerId;
            const explicitPartnerName = (
              rec.partnerName ||
              c.partnerName ||
              ''
            )
              .trim()
              .toUpperCase();
            const isExplicitlyThisPartner =
              explicitPartnerId === p.id ||
              (explicitPartnerName &&
                explicitPartnerName === p.name.trim().toUpperCase());
            const isExplicitlyOtherPartner =
              Boolean(explicitPartnerId && explicitPartnerId !== p.id) &&
              partners.some((other) => other.id === explicitPartnerId);
            const isLinked =
              isExplicitlyThisPartner ||
              (isAbdulSattar && !isExplicitlyOtherPartner);
            if (!isLinked || rec.partnerPaymentEnabled === false) return 0;
            return Math.max(0, Number(rec.partnerTotalPayment) || 0);
          })
          .reduce((s, val) => s + val, 0);
        const payout =
          linkedSchoolsTotal > 0 ? linkedSchoolsTotal : p.monthlyPayment || 0;
        const paidAmt =
          monthInfo?.amountPaid !== undefined
            ? Number(monthInfo.amountPaid) || 0
            : isPaid
            ? payout
            : 0;
        return sum + paidAmt;
      }, 0),
    [partners, activeClients, selectedMonth]
  );

  const directMonthlyExpenses = useMemo(
    () =>
      activeExpenses
        .filter(
          (e) =>
            e.month === selectedMonth &&
            e.category !== 'Partner Payout' &&
            !e.partnerId
        )
        .reduce((sum, e) => {
          const amt = Number(e.amount) || 0;
          const paid =
            e.amountPaid !== undefined
              ? Number(e.amountPaid)
              : e.status === 'Paid' || e.isPaid !== false
              ? amt
              : 0;
          return sum + paid;
        }, 0),
    [activeExpenses, selectedMonth]
  );

  const monthlyExpenses = partnerPayoutsTotal + directMonthlyExpenses;

  const dashboardMonthlyBreakdown = useMemo(() => {
    return AVAILABLE_MONTHS.map((m) => {
      const activeForMonth = activeClients;
      const toBeCollected = activeForMonth.reduce(
        (sum, c) => sum + getOrComputeMonthlyRecord(c, m).totalAmount,
        0
      );
      const collected = activeForMonth.reduce(
        (sum, c) => sum + getOrComputeMonthlyRecord(c, m).amountPaid,
        0
      );
      const partnerExp = partners.reduce((sum, p) => {
        const pRec = p.paidMonths?.[m];
        if (pRec?.amountPaid !== undefined && Number(pRec.amountPaid) > 0) {
          return sum + Number(pRec.amountPaid);
        }
        return sum + (pRec?.paid ? p.monthlyPayment || 0 : 0);
      }, 0);
      const directExp = activeExpenses
        .filter(
          (e) =>
            e.month === m &&
            e.category !== 'Partner Payout' &&
            !e.partnerId
        )
        .reduce((sum, e) => {
          const amt = Number(e.amount) || 0;
          const paid =
            e.amountPaid !== undefined
              ? Number(e.amountPaid)
              : e.status === 'Paid' || e.isPaid !== false
              ? amt
              : 0;
          return sum + paid;
        }, 0);
      const totalExp = partnerExp + directExp;
      const dues = activeForMonth.reduce(
        (sum, c) => sum + getOrComputeMonthlyRecord(c, m).remainingDues,
        0
      );
      return {
        month: m,
        toBeCollected,
        collected,
        expenses: totalExp,
        dues,
        netBalance: collected - totalExp,
      };
    }).filter(
      (r) =>
        r.toBeCollected > 0 ||
        r.collected > 0 ||
        r.expenses > 0 ||
        r.dues > 0 ||
        r.month === selectedMonth
    );
  }, [activeClients, partners, activeExpenses, selectedMonth]);

  const handleResetMonthlyExpenses = async () => {
    const prevExpenses = [...expenses];
    const prevPartners = [...partners];
    const historyEntry: DeletedHistoryItem = {
      id: `del-reset-${Date.now()}`,
      type: 'monthly_reset',
      title: `Monthly Expenses & Partner Payouts Reset (${selectedMonth})`,
      subtitle: `${prevExpenses.length} expenses and ${prevPartners.length} partner payout records`,
      deletedAt: new Date().toISOString(),
      payload: {
        month: selectedMonth,
        expenses: prevExpenses,
        partnersSnapshot: prevPartners,
      },
    };
    await pushDeletedHistory(historyEntry);

    setExpenses([]);
    const updatedPartners = partners.map((p) => ({
      ...p,
      paidMonths: {
        ...p.paidMonths,
        [selectedMonth]: {
          paid: false,
          amountPaid: 0,
        },
      },
    }));
    setPartners(updatedPartners);
    showCenterPopup(
      'Expenses Reset',
      `Monthly expenses for ${selectedMonth} have been reset to 0.`,
      'info',
      () => void handleRestoreDeletedItem(historyEntry.id, historyEntry)
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await clearAllExpensesInFirestore(activeUser.uid);
        await Promise.all(
          updatedPartners.map((p) =>
            syncPartnerToFirestore(activeUser.uid, p, false)
          )
        );
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleUpdateCompany = async (updated: CompanyProfile) => {
    setCompany(updated);
    setInvoiceDoc((prev) => ({
      ...prev,
      headerTitle: updated.invoiceHeaderTitle || prev.headerTitle || 'INVOICE',
      headerNote: updated.invoiceHeaderNote ?? prev.headerNote,
      invoiceDate: updated.defaultIssueDate || prev.invoiceDate,
      dueDate: updated.defaultDueDate || prev.dueDate,
      companyName: updated.name || prev.companyName,
      companyTagline: updated.tagline,
      companyPhone: updated.phone,
      companyEmail: updated.email,
      companyWebsite: updated.website,
      footerThankYou: updated.invoiceFooterThankYou || prev.footerThankYou,
      footerTerms: updated.invoiceFooterTerms ?? prev.footerTerms,
      qrLabel: updated.qrLabel || prev.qrLabel,
      showQrCode: updated.showQrCode !== false,
      logoDataUrl: updated.logoDataUrl,
      qrCodeDataUrl: updated.qrCodeDataUrl,
      qrCodes: updated.qrCodes || prev.qrCodes,
      theme: updated.invoiceTheme || prev.theme,
      softwareLabel: updated.defaultSoftwareLabel || prev.softwareLabel,
      chatbotLabel: updated.defaultChatbotLabel || prev.chatbotLabel,
    }));
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await syncWorkspaceProfileToFirestore(activeUser.uid, updated);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleSaveAsDefaultInvoice = async (docData: InvoiceEditableDocument) => {
    const updatedCompany: CompanyProfile = {
      ...company,
      name: docData.companyName.trim() || company.name,
      tagline: docData.companyTagline.trim() || company.tagline,
      phone: docData.companyPhone.trim(),
      email: docData.companyEmail.trim(),
      website: docData.companyWebsite.trim(),
      logoDataUrl: docData.logoDataUrl,
      qrCodeDataUrl: docData.qrCodeDataUrl,
      qrCodes: docData.qrCodes || company.qrCodes,
      showQrCode: docData.showQrCode,
      qrLabel: docData.qrLabel.trim() || 'Scan to Pay',
      defaultIssueDate: docData.invoiceDate.trim(),
      defaultDueDate: docData.dueDate.trim(),
      invoiceHeaderTitle: docData.headerTitle.trim() || 'INVOICE',
      invoiceHeaderNote: docData.headerNote.trim(),
      defaultInvoiceNote: (docData.invoiceNote || '').trim(),
      invoiceFooterThankYou:
        docData.footerThankYou.trim() || 'Thank you for your business & trust!',
      invoiceFooterTerms: docData.footerTerms.trim(),
      invoiceTheme: docData.theme,
      defaultSoftwareLabel: docData.softwareLabel.trim() || 'Software Charges',
      defaultChatbotLabel: docData.chatbotLabel.trim() || 'Chatbot Charges',
    };
    await handleUpdateCompany(updatedCompany);
  };

  const handleSaveInvoiceChanges = async (docData: InvoiceEditableDocument) => {
    const target =
      clients.find((c) => c.id === docData.clientId) ||
      clients.find((c) => c.id === editorClientId);
    if (!target) return;

    const month = docData.billingMonth || selectedMonth;
    const currentRec = getOrComputeMonthlyRecord(target, month);

    const billingType =
      docData.whatsappBillingType ||
      currentRec.whatsappBillingType ||
      target.whatsappBillingType ||
      'per_message';
    const softwareCharges = Number(docData.softwareCharges) || 0;
    const whatsappRate = Number(docData.whatsappRate) || 0;
    const whatsappMessages = Number(docData.whatsappMessages) || 0;
    const whatsappCharges =
      billingType === 'per_month'
        ? Number(docData.whatsappCharges) || 0
        : Number(docData.whatsappCharges) ||
          Math.round(whatsappRate * whatsappMessages);
    const chatbotCharges = Number(docData.chatbotCharges) || 0;
    const previousDues = Number(docData.previousDues) || 0;
    const currentMonthTotal =
      softwareCharges + whatsappCharges + chatbotCharges;
    const totalAmount = currentMonthTotal + previousDues;
    const amountPaid = Number(docData.amountPaid) || 0;
    const remainingDues =
      totalAmount < 0
        ? totalAmount - amountPaid
        : Math.max(0, totalAmount - amountPaid);
    const status =
      remainingDues <= 0
        ? 'Paid'
        : amountPaid > 0
        ? 'Partially Paid'
        : 'Unpaid';

    const isPerMessageOnly = billingType === 'per_message';
    const partnerSplit = syncPartnerWhatsappSplitForMonth(
      currentRec,
      target,
      billingType,
      whatsappCharges,
      softwareCharges,
      chatbotCharges
    );
    const updatedClient: ClientEntity = {
      ...target,
      name: docData.clientName || target.name,
      phone: docData.clientPhone || target.phone,
      address: docData.clientAddress || target.address,
      softwareCharges: softwareCharges >= 0 ? softwareCharges : target.softwareCharges,
      whatsappBillingType: isPerMessageOnly ? target.whatsappBillingType : billingType,
      whatsappRate: isPerMessageOnly ? target.whatsappRate : Math.max(0, whatsappRate),
      whatsappMessages: 0,
      whatsappCharges: isPerMessageOnly ? target.whatsappCharges : Math.max(0, whatsappCharges),
      chatbotCharges: chatbotCharges >= 0 ? chatbotCharges : target.chatbotCharges,
      monthlyRecords: {
        ...target.monthlyRecords,
        [month]: {
          ...currentRec,
          invoiceGenerated: true,
          invoiceGeneratedAt:
            currentRec.invoiceGeneratedAt || new Date().toISOString(),
          softwareCharges,
          whatsappBillingType: billingType,
          whatsappRate,
          whatsappMessages,
          whatsappCharges,
          chatbotCharges,
          previousDues,
          previousDuesLabel:
            docData.previousDuesLabel || currentRec.previousDuesLabel,
          currentMonthTotal,
          totalAmount,
          amountPaid,
          remainingDues,
          status,
          ...partnerSplit,
          invoiceNumber: docData.invoiceNumber || currentRec.invoiceNumber,
          invoiceDate: docData.invoiceDate || currentRec.invoiceDate,
          dueDate: docData.dueDate || currentRec.dueDate,
          invoiceNote: docData.invoiceNote,
        },
      },
    };

    const resolvedWhatsappLabel =
      billingType === 'per_month' && docData.whatsappLabel?.includes('(')
        ? 'WhatsApp Charges'
        : docData.whatsappLabel ||
          (billingType === 'per_month'
            ? 'WhatsApp Charges'
            : `WhatsApp Charges (${whatsappRate} × ${whatsappMessages.toLocaleString()})`);

    const finalDocData: InvoiceEditableDocument = {
      ...docData,
      whatsappBillingType: billingType,
      whatsappCharges,
      whatsappLabel: resolvedWhatsappLabel,
    };

    const savedReceiptItem: GeneratedReceiptItem = {
      id: `inv-log-${Date.now()}-${target.id}`,
      clientId: target.id,
      clientName: updatedClient.name,
      clientPhone: updatedClient.phone,
      invoiceNumber:
        docData.invoiceNumber ||
        currentRec.invoiceNumber ||
        `INV-${String(Date.now()).slice(-4)}`,
      month,
      invoiceDate: docData.invoiceDate,
      dueDate: docData.dueDate,
      softwareCharges,
      whatsappBillingType: billingType,
      whatsappRate,
      whatsappMessages,
      whatsappCharges,
      chatbotCharges,
      previousDues,
      currentMonthTotal,
      totalAmount,
      amountPaid,
      remainingDues,
      status,
      generatedAt: new Date().toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
      invoiceNote: docData.invoiceNote,
      doc: finalDocData,
    };

    const existingLog = (company.receiptLog || []).filter(
      (r) => !(r.clientId === target.id && r.month === month)
    );
    const updatedCompany: CompanyProfile = {
      ...company,
      qrCodes:
        docData.qrCodes && docData.qrCodes.length > 0
          ? docData.qrCodes
          : company.qrCodes,
      qrCodeDataUrl: docData.qrCodeDataUrl || company.qrCodeDataUrl,
      receiptLog: [savedReceiptItem, ...existingLog],
      receiptLogMonth: month,
    };

    setClients((prev) =>
      prev.map((c) => (c.id === target.id ? updatedClient : c))
    );
    setCompany(updatedCompany);
    setInvoiceDoc(docData);

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await Promise.all([
          syncClientToFirestore(activeUser.uid, updatedClient, false),
          syncWorkspaceProfileToFirestore(activeUser.uid, updatedCompany),
        ]);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleSaveClient = async (client: ClientEntity, isNew: boolean) => {
    setClients((prev) => {
      if (isNew) return [...prev, client];
      return prev.map((c) => (c.id === client.id ? client : c));
    });
    setEditorClientId(client.id);
    setInvoiceDoc(buildEditableInvoiceFromClient(company, client, selectedMonth));
    showCenterPopup(
      isNew ? `${term.singular} Added` : `${term.singular} Updated`,
      `${client.name} has been ${isNew ? 'added' : 'saved'} successfully.`,
      'success'
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await syncClientToFirestore(activeUser.uid, client, isNew);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleRecordPaymentWithCharges = async (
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
    explicitWhatsappCharges?: number,
    accountId?: string,
    accountName?: string,
    bankName?: string,
    priorMonthPayments?: { month: string; amount: number }[]
  ) => {
    const target = clients.find((c) => c.id === clientId);
    if (!target) return;

    let updatedRecords = { ...(target.monthlyRecords || {}) };
    const ts = createPaymentTimestamp(month);
    const affectedMonths = new Set<string>([month]);

    // 1. Process prior month payments or negative adjustments if user adjusted overdue balances
    if (priorMonthPayments && priorMonthPayments.length > 0) {
      priorMonthPayments.forEach((pItem) => {
        if (pItem.amount === 0 || pItem.month === month) return;
        const priorMonth = pItem.month;
        affectedMonths.add(priorMonth);
        const priorRec = getOrComputeMonthlyRecord(
          { ...target, monthlyRecords: updatedRecords },
          priorMonth
        );
        const priorPaidNow = pItem.amount;
        const priorNewTotalPaid = priorRec.amountPaid + priorPaidNow;
        const priorNewRemaining =
          priorRec.totalAmount < 0
            ? priorRec.totalAmount - priorNewTotalPaid
            : Math.max(0, priorRec.totalAmount - priorNewTotalPaid);
        const priorNewStatus: PaymentStatus =
          priorNewRemaining <= 0
            ? 'Paid'
            : priorNewTotalPaid > 0
            ? 'Partially Paid'
            : 'Unpaid';

        const priorPaymentTx: PaymentTransaction = {
          id: `pay-prior-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          date: ts.date,
          time: ts.time,
          day: ts.day,
          amount: priorPaidNow,
          method,
          note: note.trim()
            ? `${note.trim()} (${priorPaidNow < 0 ? 'Adjusted' : 'Paid'} towards ${priorMonth} dues in ${month})`
            : `${priorPaidNow < 0 ? 'Negative adjustment towards' : 'Paid towards'} ${priorMonth} dues in ${month}`,
          billingMonth: priorMonth,
          paymentFromAccountId: accountId,
          paymentFromAccountName: accountName,
          bankName: bankName,
        };

        updatedRecords[priorMonth] = {
          ...priorRec,
          amountPaid: priorNewTotalPaid,
          remainingDues: priorNewRemaining,
          status: priorNewStatus,
          payments: [priorPaymentTx, ...(priorRec.payments || [])],
        };
      });

      // Cascade forward through intermediate months up to current month
      const allMonths = AVAILABLE_MONTHS;
      const sortedPriorMonths = [...priorMonthPayments]
        .map((p) => p.month)
        .sort((a, b) => allMonths.indexOf(a) - allMonths.indexOf(b));
      const earliestMonth = sortedPriorMonths[0];
      const earliestIdx = allMonths.indexOf(earliestMonth);
      const currIdx = allMonths.indexOf(month);

      if (earliestIdx !== -1 && currIdx !== -1 && earliestIdx < currIdx) {
        for (let i = earliestIdx + 1; i < currIdx; i++) {
          const mName = allMonths[i];
          const prevMName = allMonths[i - 1];
          const prevRec =
            updatedRecords[prevMName] ||
            getOrComputeMonthlyRecord(
              { ...target, monthlyRecords: updatedRecords },
              prevMName
            );
          const carried = prevRec.remainingDues;

          if (updatedRecords[mName]) {
            const cur = updatedRecords[mName];
            const newTot = cur.currentMonthTotal + carried;
            const newRem =
              newTot < 0
                ? newTot - cur.amountPaid
                : Math.max(0, newTot - cur.amountPaid);
            const newStat: PaymentStatus =
              newRem <= 0
                ? 'Paid'
                : cur.amountPaid > 0
                ? 'Partially Paid'
                : 'Unpaid';
            updatedRecords[mName] = {
              ...cur,
              previousDues: carried,
              totalAmount: newTot,
              remainingDues: newRem,
              status: newStat,
            };
            affectedMonths.add(mName);
          }
        }
      }
    }

    // 2. Re-compute current month with the newly adjusted previous dues
    const currentRec = getOrComputeMonthlyRecord(
      { ...target, monthlyRecords: updatedRecords },
      month
    );
    const billingType =
      whatsappBillingType ||
      target.whatsappBillingType ||
      currentRec.whatsappBillingType ||
      'per_message';
    const whatsappCharges =
      explicitWhatsappCharges !== undefined
        ? explicitWhatsappCharges
        : billingType === 'per_month'
        ? (whatsappRate !== 0
            ? whatsappRate
            : Number(currentRec.whatsappCharges) ||
              Number(target.whatsappCharges) ||
              0)
        : Math.round(whatsappRate * whatsappMessages);
    const currentMonthTotal =
      softwareCharges + whatsappCharges + chatbotCharges;
    const totalAmount = currentMonthTotal + currentRec.previousDues;
    const newTotalPaid = currentRec.amountPaid + amountPaidNow;
    const newRemaining =
      totalAmount < 0
        ? totalAmount - newTotalPaid
        : Math.max(0, totalAmount - newTotalPaid);
    const newStatus: PaymentStatus =
      newRemaining <= 0
        ? 'Paid'
        : newTotalPaid > 0
        ? 'Partially Paid'
        : 'Unpaid';

    const resolvedNote =
      note.trim() ||
      (amountPaidNow < 0 ? 'Negative Balance Adjustment' : undefined);

    const newPaymentTx: PaymentTransaction = {
      id: `pay-${Date.now()}`,
      date: ts.date,
      time: ts.time,
      day: ts.day,
      amount: amountPaidNow,
      method,
      note: resolvedNote,
      billingMonth: month,
      paymentFromAccountId: accountId,
      paymentFromAccountName: accountName,
      bankName: bankName,
    };

    const partnerSplit = syncPartnerWhatsappSplitForMonth(
      currentRec,
      target,
      billingType,
      whatsappCharges,
      softwareCharges,
      chatbotCharges
    );

    updatedRecords[month] = {
      ...currentRec,
      softwareCharges,
      whatsappBillingType: billingType,
      whatsappRate: billingType === 'per_month' ? 0 : whatsappRate,
      whatsappMessages: billingType === 'per_month' ? 0 : whatsappMessages,
      whatsappCharges,
      chatbotCharges,
      currentMonthTotal,
      totalAmount,
      amountPaid: newTotalPaid,
      remainingDues: newRemaining,
      status: newStatus,
      ...partnerSplit,
      payments:
        amountPaidNow !== 0
          ? [newPaymentTx, ...(currentRec.payments || [])]
          : currentRec.payments || [],
    };

    // Cascade forward to all subsequent months that are already explicitly recorded
    const allMonthsInOrder = AVAILABLE_MONTHS;
    const startIdx = allMonthsInOrder.indexOf(month);
    if (startIdx !== -1) {
      let carryDues = newRemaining;
      for (let i = startIdx + 1; i < allMonthsInOrder.length; i++) {
        const nextM = allMonthsInOrder[i];
        if (updatedRecords[nextM]) {
          const nextRec = updatedRecords[nextM];
          const nextTotal = nextRec.currentMonthTotal + carryDues;
          const nextRemaining =
            nextTotal < 0
              ? nextTotal - nextRec.amountPaid
              : Math.max(0, nextTotal - nextRec.amountPaid);
          const nextStatus: PaymentStatus =
            nextRemaining <= 0
              ? 'Paid'
              : nextRec.amountPaid > 0
              ? 'Partially Paid'
              : 'Unpaid';
          updatedRecords[nextM] = {
            ...nextRec,
            previousDues: carryDues,
            totalAmount: nextTotal,
            remainingDues: nextRemaining,
            status: nextStatus,
          };
          affectedMonths.add(nextM);
          carryDues = nextRemaining;
        }
      }
    }

    // Per-message WhatsApp billing applies ONLY to the selected month, never mutating other months' defaults
    const isPerMessageOnly = billingType === 'per_message';
    const updatedClient: ClientEntity = {
      ...target,
      softwareCharges: softwareCharges >= 0 ? softwareCharges : target.softwareCharges,
      whatsappBillingType: isPerMessageOnly ? target.whatsappBillingType : billingType,
      whatsappRate: isPerMessageOnly
        ? target.whatsappRate
        : billingType === 'per_month'
        ? 0
        : Math.max(0, whatsappRate),
      whatsappMessages: 0,
      whatsappCharges: isPerMessageOnly
        ? target.whatsappCharges
        : Math.max(0, whatsappCharges),
      chatbotCharges: chatbotCharges >= 0 ? chatbotCharges : target.chatbotCharges,
      monthlyRecords: updatedRecords,
    };

    setClients((prev) =>
      prev.map((c) => (c.id === clientId ? updatedClient : c))
    );

    let updatedCompany = company;
    if (
      company.receiptLog?.some(
        (r) => r.clientId === clientId && affectedMonths.has(r.month)
      )
    ) {
      const updatedLog = company.receiptLog.map((r) => {
        if (r.clientId === clientId && affectedMonths.has(r.month)) {
          const recForMonth = updatedRecords[r.month];
          if (!recForMonth) return r;
          const docData = buildEditableInvoiceFromClient(
            company,
            updatedClient,
            r.month
          );
          return {
            ...r,
            softwareCharges: recForMonth.softwareCharges,
            whatsappBillingType: recForMonth.whatsappBillingType,
            whatsappRate: recForMonth.whatsappRate,
            whatsappMessages: recForMonth.whatsappMessages,
            whatsappCharges: recForMonth.whatsappCharges,
            chatbotCharges: recForMonth.chatbotCharges,
            previousDues: recForMonth.previousDues,
            currentMonthTotal: recForMonth.currentMonthTotal,
            totalAmount: recForMonth.totalAmount,
            amountPaid: recForMonth.amountPaid,
            remainingDues: recForMonth.remainingDues,
            status: recForMonth.status,
            doc: docData,
          };
        }
        return r;
      });
      updatedCompany = { ...company, receiptLog: updatedLog };
      setCompany(updatedCompany);
    }

    if (editorClientId === clientId) {
      setInvoiceDoc(
        buildEditableInvoiceFromClient(updatedCompany, updatedClient, month)
      );
    }

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await Promise.all([
          syncClientToFirestore(activeUser.uid, updatedClient, false),
          syncWorkspaceProfileToFirestore(activeUser.uid, updatedCompany),
        ]);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleUndoLastClientPayment = async (
    clientId: string,
    month: string
  ) => {
    const target = clients.find((c) => c.id === clientId);
    if (!target) return;

    const currentRec = getOrComputeMonthlyRecord(target, month);
    const paymentsList = currentRec.payments || [];
    const lastTx = paymentsList[0];
    if (!lastTx && currentRec.amountPaid === 0) {
      showCenterPopup(
        'No Payment to Undo',
        `${target.name} does not have any recorded payment in ${month}.`,
        'info'
      );
      return;
    }

    const revertedAmount = lastTx ? Number(lastTx.amount) || 0 : currentRec.amountPaid;
    const nextPayments = lastTx ? paymentsList.slice(1) : [];
    const nextPaid = lastTx ? currentRec.amountPaid - revertedAmount : 0;
    const nextRemaining =
      currentRec.totalAmount < 0
        ? currentRec.totalAmount - nextPaid
        : Math.max(0, currentRec.totalAmount - nextPaid);
    const nextStatus: PaymentStatus =
      nextRemaining <= 0
        ? 'Paid'
        : nextPaid > 0
        ? 'Partially Paid'
        : 'Unpaid';

    const historyEntry: DeletedHistoryItem = {
      id: `del-client-pay-${Date.now()}`,
      type: 'client_payment',
      title: `Last Payment Undone: ${target.name}`,
      subtitle: `${month} · Reverted: ${company.currency || 'Rs.'} ${revertedAmount.toLocaleString()}${lastTx ? ` (${lastTx.date})` : ''}`,
      deletedAt: new Date().toISOString(),
      payload: {
        clientId: target.id,
        clientName: target.name,
        month,
        previousClientMonthlyRecord: currentRec,
      },
    };
    await pushDeletedHistory(historyEntry);

    const updatedRecords = {
      ...(target.monthlyRecords || {}),
      [month]: {
        ...currentRec,
        amountPaid: nextPaid,
        remainingDues: nextRemaining,
        status: nextStatus,
        payments: nextPayments,
      },
    };

    const affectedMonths = new Set<string>([month]);
    const startIdx = AVAILABLE_MONTHS.indexOf(month);
    if (startIdx !== -1) {
      let carryDues = nextRemaining;
      for (let i = startIdx + 1; i < AVAILABLE_MONTHS.length; i++) {
        const nextM = AVAILABLE_MONTHS[i];
        if (updatedRecords[nextM]) {
          const nextRec = updatedRecords[nextM];
          const nextTotal = nextRec.currentMonthTotal + carryDues;
          const nextRem =
            nextTotal < 0
              ? nextTotal - nextRec.amountPaid
              : Math.max(0, nextTotal - nextRec.amountPaid);
          const nextStat: PaymentStatus =
            nextRem <= 0
              ? 'Paid'
              : nextRec.amountPaid > 0
              ? 'Partially Paid'
              : 'Unpaid';
          updatedRecords[nextM] = {
            ...nextRec,
            previousDues: carryDues,
            totalAmount: nextTotal,
            remainingDues: nextRem,
            status: nextStat,
          };
          affectedMonths.add(nextM);
          carryDues = nextRem;
        }
      }
    }

    const updatedClient: ClientEntity = {
      ...target,
      monthlyRecords: updatedRecords,
    };

    setClients((prev) =>
      prev.map((c) => (c.id === clientId ? updatedClient : c))
    );

    let updatedCompany = companyRef.current;
    if (
      updatedCompany.receiptLog?.some(
        (r) => r.clientId === clientId && affectedMonths.has(r.month)
      )
    ) {
      const updatedLog = updatedCompany.receiptLog.map((r) => {
        if (r.clientId === clientId && affectedMonths.has(r.month)) {
          const recForMonth = updatedRecords[r.month];
          if (!recForMonth) return r;
          const docData = buildEditableInvoiceFromClient(
            updatedCompany,
            updatedClient,
            r.month
          );
          return {
            ...r,
            previousDues: recForMonth.previousDues,
            currentMonthTotal: recForMonth.currentMonthTotal,
            totalAmount: recForMonth.totalAmount,
            amountPaid: recForMonth.amountPaid,
            remainingDues: recForMonth.remainingDues,
            status: recForMonth.status,
            doc: docData,
          };
        }
        return r;
      });
      updatedCompany = { ...updatedCompany, receiptLog: updatedLog };
      setCompany(updatedCompany);
    }

    if (editorClientId === clientId) {
      setInvoiceDoc(
        buildEditableInvoiceFromClient(updatedCompany, updatedClient, month)
      );
    }

    showCenterPopup(
      'Last Payment Undone',
      `Reverted ${company.currency || 'Rs.'} ${revertedAmount.toLocaleString()} payment for ${target.name} (${month}).`,
      'info',
      () => void handleRestoreDeletedItem(historyEntry.id, historyEntry),
      'Restore'
    );

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await Promise.all([
          syncClientToFirestore(activeUser.uid, updatedClient, false),
          syncWorkspaceProfileToFirestore(activeUser.uid, updatedCompany),
        ]);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleGenerateInvoiceWithCharges = async (
    clientId: string,
    month: string,
    softwareCharges: number,
    whatsappRate: number,
    whatsappMessages: number,
    chatbotCharges: number
  ) => {
    const target = clients.find((c) => c.id === clientId);
    if (!target) return;

    const currentRec = getOrComputeMonthlyRecord(target, month);
    const isAlreadyGenerated = isClientInvoiceGenerated(
      target,
      month,
      company.receiptLog
    );
    if (isAlreadyGenerated) {
      showCenterPopup(
        'Invoice Already Generated',
        `An invoice for ${target.name} has already been generated for ${month}. You cannot generate an invoice of the same school 2 times in one month.`,
        'info'
      );
      handleOpenInvoiceInEditor(clientId, month);
      return;
    }

    const billingType =
      target.whatsappBillingType ||
      currentRec.whatsappBillingType ||
      'per_message';
    const whatsappCharges =
      billingType === 'per_month'
        ? (whatsappRate > 0
            ? whatsappRate
            : Number(currentRec.whatsappCharges) ||
              Number(target.whatsappCharges) ||
              0)
        : Math.round(whatsappRate * whatsappMessages);
    const currentMonthTotal =
      softwareCharges + whatsappCharges + chatbotCharges;
    const totalAmount = currentMonthTotal + currentRec.previousDues;
    const remainingDues = Math.max(0, totalAmount - currentRec.amountPaid);
    const status =
      remainingDues === 0
        ? 'Paid'
        : currentRec.amountPaid > 0
        ? 'Partially Paid'
        : 'Unpaid';

    const isPerMessageOnly = billingType === 'per_message';
    const partnerSplit = syncPartnerWhatsappSplitForMonth(
      currentRec,
      target,
      billingType,
      whatsappCharges,
      softwareCharges,
      chatbotCharges
    );
    const updatedClient: ClientEntity = {
      ...target,
      softwareCharges: softwareCharges >= 0 ? softwareCharges : target.softwareCharges,
      whatsappBillingType: isPerMessageOnly ? target.whatsappBillingType : billingType,
      whatsappRate: isPerMessageOnly
        ? target.whatsappRate
        : billingType === 'per_month'
        ? 0
        : Math.max(0, whatsappRate),
      whatsappMessages: 0,
      whatsappCharges: isPerMessageOnly
        ? target.whatsappCharges
        : Math.max(0, whatsappCharges),
      chatbotCharges: chatbotCharges >= 0 ? chatbotCharges : target.chatbotCharges,
      monthlyRecords: {
        ...target.monthlyRecords,
        [month]: {
          ...currentRec,
          invoiceGenerated: true,
          invoiceGeneratedAt: new Date().toISOString(),
          softwareCharges,
          whatsappBillingType: billingType,
          whatsappRate: billingType === 'per_month' ? 0 : whatsappRate,
          whatsappMessages: billingType === 'per_month' ? 0 : whatsappMessages,
          whatsappCharges,
          chatbotCharges,
          currentMonthTotal,
          totalAmount,
          remainingDues,
          status,
          ...partnerSplit,
        },
      },
    };

    const docData = buildEditableInvoiceFromClient(
      company,
      updatedClient,
      month
    );

    const newReceiptItem: GeneratedReceiptItem = {
      id: `inv-log-${Date.now()}-${clientId}`,
      clientId,
      clientName: target.name,
      clientPhone: target.phone,
      invoiceNumber:
        currentRec.invoiceNumber ||
        `INV-${String(Date.now()).slice(-4)}`,
      month,
      invoiceDate: docData.invoiceDate,
      dueDate: docData.dueDate,
      softwareCharges,
      whatsappBillingType: billingType,
      whatsappRate,
      whatsappMessages,
      whatsappCharges,
      chatbotCharges,
      previousDues: currentRec.previousDues,
      currentMonthTotal,
      totalAmount,
      amountPaid: currentRec.amountPaid,
      remainingDues,
      status,
      generatedAt: new Date().toLocaleString('en-US', {
        dateStyle: 'medium',
        timeStyle: 'short',
      }),
      invoiceNote: docData.invoiceNote,
      doc: docData,
    };

    const existingLog = (company.receiptLog || []).filter(
      (r) => !(r.clientId === clientId && r.month === month)
    );
    const updatedCompany: CompanyProfile = {
      ...company,
      receiptLog: [newReceiptItem, ...existingLog],
      receiptLogMonth: month,
    };

    setClients((prev) =>
      prev.map((c) => (c.id === clientId ? updatedClient : c))
    );
    setCompany(updatedCompany);
    setEditorClientId(clientId);
    setSelectedMonth(month);
    setInvoiceDoc(docData);
    setActiveTab('invoice-editor');

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await Promise.all([
          syncClientToFirestore(activeUser.uid, updatedClient, false),
          syncWorkspaceProfileToFirestore(activeUser.uid, updatedCompany),
        ]);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleGenerateAllMonthlyInvoices = async (
    month: string
  ): Promise<{ count: number; totalAmount: number }> => {
    const targets = clients.filter(
      (c) => c.enabled && !isClientInvoiceGenerated(c, month, company.receiptLog)
    );
    if (targets.length === 0) {
      showCenterPopup(
        'All Invoices Generated',
        `All active ${term.plural.toLowerCase()} already have an invoice generated for ${month}.`,
        'info'
      );
      return { count: 0, totalAmount: 0 };
    }

    const targetIds = new Set(targets.map((c) => c.id));
    const nowTimestamp = Date.now();
    const formattedDateNow = new Date().toLocaleString('en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });

    const newReceiptItems: GeneratedReceiptItem[] = [];
    const updatedClientsMap = new Map<string, ClientEntity>();
    let grandTotalAmount = 0;

    for (let i = 0; i < targets.length; i++) {
      const client = targets[i];
      const currentRec = getOrComputeMonthlyRecord(client, month);
      const clientBillingType =
        currentRec.whatsappBillingType ||
        client.whatsappBillingType ||
        'per_message';

      const softwareCharges = Number(currentRec.softwareCharges) || 0;
      const whatsappRate = Number(currentRec.whatsappRate) || 0;
      const whatsappMessages =
        clientBillingType === 'per_month'
          ? 0
          : Number(currentRec.whatsappMessages) || 0;
      const whatsappCharges = Number(currentRec.whatsappCharges) || 0;
      const chatbotCharges = Number(currentRec.chatbotCharges) || 0;
      const partnerSplit = syncPartnerWhatsappSplitForMonth(
        currentRec,
        client,
        clientBillingType,
        whatsappCharges,
        softwareCharges,
        chatbotCharges
      );

      const currentMonthTotal =
        softwareCharges + whatsappCharges + chatbotCharges;
      const totalAmount = currentMonthTotal + currentRec.previousDues;
      const remainingDues = Math.max(0, totalAmount - currentRec.amountPaid);
      const status =
        remainingDues === 0
          ? 'Paid'
          : currentRec.amountPaid > 0
          ? 'Partially Paid'
          : 'Unpaid';

      grandTotalAmount += totalAmount;

      const updatedClient: ClientEntity = {
        ...client,
        monthlyRecords: {
          ...client.monthlyRecords,
          [month]: {
            ...currentRec,
            invoiceGenerated: true,
            invoiceGeneratedAt: new Date().toISOString(),
            softwareCharges,
            whatsappBillingType: clientBillingType,
            whatsappRate: clientBillingType === 'per_month' ? 0 : whatsappRate,
            whatsappMessages,
            whatsappCharges,
            chatbotCharges,
            currentMonthTotal,
            totalAmount,
            remainingDues,
            status,
            ...partnerSplit,
          },
        },
      };

      updatedClientsMap.set(client.id, updatedClient);

      const docData = buildEditableInvoiceFromClient(
        company,
        updatedClient,
        month
      );

      const newReceiptItem: GeneratedReceiptItem = {
        id: `inv-log-${nowTimestamp}-${client.id}`,
        clientId: client.id,
        clientName: client.name,
        clientPhone: client.phone,
        invoiceNumber:
          currentRec.invoiceNumber || `INV-${String(i + 1).padStart(3, '0')}`,
        month,
        invoiceDate: docData.invoiceDate,
        dueDate: docData.dueDate,
        softwareCharges,
        whatsappBillingType: clientBillingType,
        whatsappRate,
        whatsappMessages,
        whatsappCharges,
        chatbotCharges,
        previousDues: currentRec.previousDues,
        currentMonthTotal,
        totalAmount,
        amountPaid: currentRec.amountPaid,
        remainingDues,
        status,
        generatedAt: formattedDateNow,
        doc: docData,
      };

      newReceiptItems.push(newReceiptItem);
    }

    const nextClients = clients.map((c) =>
      updatedClientsMap.has(c.id) ? updatedClientsMap.get(c.id)! : c
    );

    const existingLog = (company.receiptLog || []).filter(
      (r) => !(targetIds.has(r.clientId) && r.month === month)
    );

    const updatedCompany: CompanyProfile = {
      ...company,
      receiptLog: [...newReceiptItems, ...existingLog],
      receiptLogMonth: month,
    };

    setClients(nextClients);
    setCompany(updatedCompany);

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        const clientSyncPromises = Array.from(updatedClientsMap.values()).map(
          (c) => syncClientToFirestore(activeUser.uid, c, false)
        );
        await Promise.all([
          ...clientSyncPromises,
          syncWorkspaceProfileToFirestore(activeUser.uid, updatedCompany),
        ]);
      } catch (err) {
        console.error(err);
      }
    }

    return {
      count: targets.length,
      totalAmount: grandTotalAmount,
    };
  };

  const handleDeleteInvoice = async (clientId: string, month: string) => {
    const target = clients.find((c) => c.id === clientId);
    if (!target) return;

    const currentRec = getOrComputeMonthlyRecord(target, month);
    const partnerSplit = syncPartnerWhatsappSplitForMonth(
      currentRec,
      target,
      currentRec.whatsappBillingType || target.whatsappBillingType || 'per_message',
      0,
      0,
      0
    );
    const updatedClient: ClientEntity = {
      ...target,
      monthlyRecords: {
        ...target.monthlyRecords,
        [month]: {
          ...currentRec,
          invoiceGenerated: false,
          invoiceGeneratedAt: undefined,
          softwareCharges: 0,
          whatsappMessages: 0,
          whatsappCharges: 0,
          chatbotCharges: 0,
          currentMonthTotal: 0,
          totalAmount: currentRec.previousDues,
          amountPaid: 0,
          remainingDues: currentRec.previousDues,
          status: currentRec.previousDues === 0 ? 'Paid' : 'Unpaid',
          ...partnerSplit,
          payments: [],
        },
      },
    };

    const updatedReceipts = (company.receiptLog || []).filter(
      (r) => !(r.clientId === clientId && r.month === month)
    );
    const updatedCompany: CompanyProfile = {
      ...company,
      receiptLog: updatedReceipts,
    };

    setClients((prev) =>
      prev.map((c) => (c.id === clientId ? updatedClient : c))
    );
    setCompany(updatedCompany);

    if (editorClientId === clientId && selectedMonth === month) {
      setInvoiceDoc(
        buildEditableInvoiceFromClient(company, updatedClient, month)
      );
    }

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await Promise.all([
          syncClientToFirestore(activeUser.uid, updatedClient, false),
          syncWorkspaceProfileToFirestore(activeUser.uid, updatedCompany),
        ]);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleDeleteInvoiceFromLog = async (
    logId: string,
    resetClientMonthLedger?: boolean,
    clientId?: string,
    month?: string
  ) => {
    const updatedReceipts = (company.receiptLog || []).filter(
      (r) => r.id !== logId
    );
    const updatedCompany: CompanyProfile = {
      ...company,
      receiptLog: updatedReceipts,
    };
    setCompany(updatedCompany);

    let updatedClient: ClientEntity | null = null;
    if (resetClientMonthLedger && clientId && month) {
      const target = clients.find((c) => c.id === clientId);
      if (target) {
        const currentRec = getOrComputeMonthlyRecord(target, month);
        const partnerSplit = syncPartnerWhatsappSplitForMonth(
          currentRec,
          target,
          currentRec.whatsappBillingType || target.whatsappBillingType || 'per_message',
          0,
          0,
          0
        );
        updatedClient = {
          ...target,
          monthlyRecords: {
            ...target.monthlyRecords,
            [month]: {
              ...currentRec,
              invoiceGenerated: false,
              invoiceGeneratedAt: undefined,
              softwareCharges: 0,
              whatsappMessages: 0,
              whatsappCharges: 0,
              chatbotCharges: 0,
              currentMonthTotal: 0,
              totalAmount: currentRec.previousDues,
              amountPaid: 0,
              remainingDues: currentRec.previousDues,
              status: currentRec.previousDues === 0 ? 'Paid' : 'Unpaid',
              ...partnerSplit,
              payments: [],
            },
          },
        };
        setClients((prev) =>
          prev.map((c) => (c.id === clientId ? updatedClient! : c))
        );

        if (editorClientId === clientId && selectedMonth === month) {
          setInvoiceDoc(
            buildEditableInvoiceFromClient(company, updatedClient, month)
          );
        }
      }
    }

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await Promise.all([
          syncWorkspaceProfileToFirestore(activeUser.uid, updatedCompany),
          updatedClient
            ? syncClientToFirestore(activeUser.uid, updatedClient, false)
            : Promise.resolve(),
        ]);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleOpenInvoiceInEditor = (
    clientId: string,
    month: string,
    doc?: InvoiceEditableDocument
  ) => {
    setEditorClientId(clientId);
    setSelectedMonth(month);
    if (doc) {
      setInvoiceDoc({
        ...doc,
        logoDataUrl: resolveActiveLogoUrl(
          doc.logoDataUrl || company.logoDataUrl
        ),
        companyName: doc.companyName || company.name || 'Your Company Name',
        companyTagline: doc.companyTagline || company.tagline,
        companyPhone: doc.companyPhone || company.phone,
        companyEmail: doc.companyEmail || company.email,
        companyWebsite: doc.companyWebsite || company.website,
        qrCodes:
          doc.qrCodes && doc.qrCodes.length > 0
            ? doc.qrCodes
            : company.qrCodes,
        qrCodeDataUrl: doc.qrCodeDataUrl || company.qrCodeDataUrl,
        invoiceNote: doc.invoiceNote ?? company.defaultInvoiceNote ?? '',
      });
    } else {
      const target = clients.find((c) => c.id === clientId);
      if (target) {
        setInvoiceDoc(buildEditableInvoiceFromClient(company, target, month));
      }
    }
    setActiveTab('invoice-editor');
  };

  const handleClearInvoiceLog = async (month?: string) => {
    const updatedReceipts = month
      ? (company.receiptLog || []).filter((r) => r.month !== month)
      : [];
    const updatedCompany: CompanyProfile = {
      ...company,
      receiptLog: updatedReceipts,
    };
    setCompany(updatedCompany);

    const updatedClients = clients.map((client) => {
      if (!client.monthlyRecords) return client;
      let changed = false;
      const nextRecords = { ...client.monthlyRecords };
      if (month) {
        if (nextRecords[month] && nextRecords[month].invoiceGenerated) {
          nextRecords[month] = {
            ...nextRecords[month],
            invoiceGenerated: false,
            invoiceGeneratedAt: undefined,
          };
          changed = true;
        }
      } else {
        for (const m of Object.keys(nextRecords)) {
          if (nextRecords[m].invoiceGenerated) {
            nextRecords[m] = {
              ...nextRecords[m],
              invoiceGenerated: false,
              invoiceGeneratedAt: undefined,
            };
            changed = true;
          }
        }
      }
      return changed ? { ...client, monthlyRecords: nextRecords } : client;
    });

    setClients(updatedClients);

    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        const clientSyncPromises = updatedClients
          .filter((c, idx) => c !== clients[idx])
          .map((c) => syncClientToFirestore(activeUser.uid, c, false));
        await Promise.all([
          syncWorkspaceProfileToFirestore(activeUser.uid, updatedCompany),
          ...clientSyncPromises,
        ]);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleToggleClientEnabled = async (clientId: string) => {
    const target = clients.find((c) => c.id === clientId);
    if (!target) return;
    const updated: ClientEntity = { ...target, enabled: !target.enabled };
    setClients((prev) => prev.map((c) => (c.id === clientId ? updated : c)));
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await syncClientToFirestore(activeUser.uid, updated, false);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleDeleteClient = async (clientId: string) => {
    const deletedTarget = clients.find((c) => c.id === clientId);
    const historyEntry: DeletedHistoryItem | null = deletedTarget
      ? {
          id: `del-client-${Date.now()}`,
          type: 'client',
          title: `${term.singular}: ${deletedTarget.name}`,
          subtitle: `Phone: ${deletedTarget.phone || 'N/A'}`,
          deletedAt: new Date().toISOString(),
          payload: { client: deletedTarget },
        }
      : null;
    if (historyEntry) {
      await pushDeletedHistory(historyEntry);
    }
    const remaining = clients.filter((c) => c.id !== clientId);
    setClients(remaining);
    if (editorClientId === clientId) {
      const nextClient = remaining[0];
      setEditorClientId(nextClient?.id || '');
      setInvoiceDoc(
        buildEditableInvoiceFromClient(company, nextClient, selectedMonth)
      );
    }
    showCenterPopup(
      `${term.singular} Deleted`,
      `${deletedTarget?.name || term.singular} has been removed.`,
      'delete',
      historyEntry
        ? () => void handleRestoreDeletedItem(historyEntry.id, historyEntry)
        : undefined
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await deleteClientFromFirestore(activeUser.uid, clientId);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleAddExpense = async (expense: ExpenseItem) => {
    setExpenses((prev) => [expense, ...prev]);
    showCenterPopup(
      'Expense Added',
      `${expense.description} has been saved to expenses.`,
      'success'
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await createExpenseInFirestore(activeUser.uid, expense);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleUpdateExpense = async (updatedExpense: ExpenseItem) => {
    setExpenses((prev) =>
      prev.map((e) => (e.id === updatedExpense.id ? updatedExpense : e))
    );
    showCenterPopup(
      'Expense Updated',
      `${updatedExpense.description} marked as ${updatedExpense.status || 'Paid'}.`,
      'success'
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await createExpenseInFirestore(activeUser.uid, updatedExpense);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleAddExpenses = async (newExpenses: ExpenseItem[]) => {
    setExpenses((prev) => [...newExpenses, ...prev]);
    showCenterPopup(
      'Expenses Saved',
      `Saved ${newExpenses.length} monthly recurring expense entries.`,
      'success'
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        for (const exp of newExpenses) {
          await createExpenseInFirestore(activeUser.uid, exp);
        }
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleDeleteExpense = async (expenseId: string) => {
    const deletedExp = expenses.find((e) => e.id === expenseId);
    const historyEntry: DeletedHistoryItem | null = deletedExp
      ? {
          id: `del-exp-${Date.now()}`,
          type: 'expense',
          title: `Expense: ${deletedExp.description}`,
          subtitle: `${company.currency || 'Rs.'} ${deletedExp.amount.toLocaleString()} · ${deletedExp.category} · ${deletedExp.month}`,
          deletedAt: new Date().toISOString(),
          payload: { expense: deletedExp },
        }
      : null;
    if (historyEntry) {
      await pushDeletedHistory(historyEntry);
    }
    setExpenses((prev) => prev.filter((e) => e.id !== expenseId));
    showCenterPopup(
      'Expense Deleted',
      'The expense entry has been removed.',
      'delete',
      historyEntry
        ? () => void handleRestoreDeletedItem(historyEntry.id, historyEntry)
        : undefined
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await deleteExpenseFromFirestore(activeUser.uid, expenseId);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleAddPartner = async (partner: PartnerItem) => {
    setPartners((prev) => [...prev, partner]);
    showCenterPopup(
      'Partner Added',
      `${partner.name} has been added to your partners list.`,
      'success'
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await syncPartnerToFirestore(activeUser.uid, partner, true);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleTogglePartnerPaid = async (partnerId: string, month: string) => {
    const target = partners.find((p) => p.id === partnerId);
    if (!target) return;

    const currentlyPaid = Boolean(
      target.paidMonths[month]?.paid ||
        Number(target.paidMonths[month]?.amountPaid) > 0
    );
    const nextPaid = !currentlyPaid;
    const autoExpenseId = `exp-partner-${partnerId}-${month.replace(
      /\s+/g,
      '-'
    )}`;

    const isAbdulSattar =
      target.id === 'part-abdul-sattar' ||
      target.name.trim().toUpperCase().includes('ABDUL SATTAR') ||
      partners.length === 1;
    const schoolsCut = clients
      .filter((c) => c.enabled)
      .map((c) => {
        const r = getOrComputeMonthlyRecord(c, month);
        const explicitPartnerId = r.partnerId || c.partnerId;
        const isExplicitlyThis =
          explicitPartnerId === partnerId ||
          (r.partnerName || c.partnerName || '').trim().toUpperCase() ===
            target.name.trim().toUpperCase();
        const isExplicitlyOther =
          Boolean(explicitPartnerId && explicitPartnerId !== partnerId) &&
          partners.some((other) => other.id === explicitPartnerId);
        if (
          (!isExplicitlyThis && !(isAbdulSattar && !isExplicitlyOther)) ||
          r.partnerPaymentEnabled === false
        ) {
          return 0;
        }
        return Math.max(0, Number(r.partnerTotalPayment) || 0);
      })
      .reduce((sum, val) => sum + val, 0);
    const payoutAmount =
      schoolsCut > 0 ? schoolsCut : target.monthlyPayment;

    const ts = createPaymentTimestamp(month);
    const existingPayments = target.paidMonths[month]?.payments || [];
    const newTx: PaymentTransaction = {
      id: `part-pay-${Date.now()}`,
      date: ts.date,
      time: ts.time,
      day: ts.day,
      amount: payoutAmount,
      method: 'Bank Transfer',
      note: 'Full Partner Payout',
      billingMonth: month,
      paymentFromAccountName: 'Primary Account',
      bankName: 'Default Bank',
    };

    const updatedPartner: PartnerItem = {
      ...target,
      paidMonths: {
        ...target.paidMonths,
        [month]: {
          paid: nextPaid,
          amountPaid: nextPaid ? payoutAmount : 0,
          paidDate: nextPaid ? ts.date : undefined,
          paidTime: nextPaid ? ts.time : undefined,
          paidDay: nextPaid ? ts.day : undefined,
          expenseId: nextPaid ? autoExpenseId : undefined,
          payments: nextPaid ? [newTx, ...existingPayments] : [],
        },
      },
    };

    setPartners((prev) =>
      prev.map((p) => (p.id === partnerId ? updatedPartner : p))
    );

    const activeUser = firebaseUser || auth.currentUser;
    if (nextPaid && payoutAmount > 0) {
      const partnerExpense: ExpenseItem = {
        id: autoExpenseId,
        description: `Partner Payout — ${target.name} (${ts.day}, ${ts.date} at ${ts.time})`,
        amount: payoutAmount,
        category: 'Partner Payout',
        date: `${ts.date} (${ts.day}, ${ts.time})`,
        month,
        partnerId: target.id,
        partnerName: target.name,
      };
      setExpenses((prev) => [
        partnerExpense,
        ...prev.filter((e) => e.id !== autoExpenseId),
      ]);
      showCenterPopup(
        'Partner Paid',
        `Payment for ${target.name} has been recorded (${ts.day}, ${ts.date} at ${ts.time}).`,
        'success'
      );
      if (activeUser) {
        try {
          await createExpenseInFirestore(activeUser.uid, partnerExpense);
        } catch (err) {
          console.error(err);
        }
      }
    } else {
      const prevMonthRec = target.paidMonths[month];
      const removedExpenses = expenses.filter(
        (e) =>
          e.id === autoExpenseId ||
          (e.month === month &&
            (e.partnerId === partnerId ||
              e.id.includes(partnerId) ||
              (e.category === 'Partner Payout' &&
                e.partnerName?.trim().toLowerCase() ===
                  target.name.trim().toLowerCase())))
      );
      const historyEntry: DeletedHistoryItem | null =
        prevMonthRec &&
        (prevMonthRec.amountPaid ||
          prevMonthRec.paid ||
          (prevMonthRec.payments && prevMonthRec.payments.length > 0))
          ? {
              id: `del-part-pay-${Date.now()}`,
              type: 'partner_payment',
              title: `Partner Payment Cleared: ${target.name}`,
              subtitle: `${month} · Paid: ${company.currency || 'Rs.'} ${Number(prevMonthRec.amountPaid || 0).toLocaleString()}`,
              deletedAt: new Date().toISOString(),
              payload: {
                partnerId: target.id,
                partnerName: target.name,
                month,
                previousPaidMonthRecord: prevMonthRec,
                expenses: removedExpenses,
              },
            }
          : null;
      if (historyEntry) {
        await pushDeletedHistory(historyEntry);
      }
      const toRemoveIds = removedExpenses.map((e) => e.id);
      if (!toRemoveIds.includes(autoExpenseId)) {
        toRemoveIds.push(autoExpenseId);
      }
      setExpenses((prev) => prev.filter((e) => !toRemoveIds.includes(e.id)));
      showCenterPopup(
        'Marked Unpaid',
        `${target.name} marked as Unpaid and removed from monthly expenses.`,
        'info',
        historyEntry
          ? () => void handleRestoreDeletedItem(historyEntry.id, historyEntry)
          : undefined
      );
      if (activeUser) {
        try {
          await Promise.all(
            toRemoveIds.map((id) =>
              deleteExpenseFromFirestore(activeUser.uid, id).catch(() => {})
            )
          );
        } catch (err) {
          console.error(err);
        }
      }
    }

    if (activeUser) {
      try {
        await syncPartnerToFirestore(activeUser.uid, updatedPartner, false);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleUpdatePartnerPayment = async (
    partnerId: string,
    month: string,
    amountPaidInput: number,
    options?: {
      mode?: 'add' | 'set';
      method?: PaymentTransaction['method'];
      note?: string;
      paymentFromAccountId?: string;
      paymentFromAccountName?: string;
      accountId?: string;
      accountName?: string;
      bankName?: string;
    }
  ) => {
    const target = partners.find((p) => p.id === partnerId);
    if (!target) return;

    const isAbdulSattar =
      target.id === 'part-abdul-sattar' ||
      target.name.trim().toUpperCase().includes('ABDUL SATTAR') ||
      partners.length === 1;
    const schoolsCut = clients
      .filter((c) => c.enabled)
      .map((c) => {
        const r = getOrComputeMonthlyRecord(c, month);
        const explicitPartnerId = r.partnerId || c.partnerId;
        const isExplicitlyThis =
          explicitPartnerId === partnerId ||
          (r.partnerName || c.partnerName || '').trim().toUpperCase() ===
            target.name.trim().toUpperCase();
        const isExplicitlyOther =
          Boolean(explicitPartnerId && explicitPartnerId !== partnerId) &&
          partners.some((other) => other.id === explicitPartnerId);
        if (
          (!isExplicitlyThis && !(isAbdulSattar && !isExplicitlyOther)) ||
          r.partnerPaymentEnabled === false
        ) {
          return 0;
        }
        return Math.max(0, Number(r.partnerTotalPayment) || 0);
      })
      .reduce((sum, val) => sum + val, 0);
    const finalPayout = schoolsCut > 0 ? schoolsCut : target.monthlyPayment;

    const existingMonthRec = target.paidMonths[month];
    const existingPaid =
      existingMonthRec?.amountPaid !== undefined
        ? Number(existingMonthRec.amountPaid)
        : existingMonthRec?.paid
        ? finalPayout
        : 0;
    const existingPayments = existingMonthRec?.payments || [];

    const mode = options?.mode || (amountPaidInput === 0 ? 'set' : 'add');
    const cleanInput = Math.max(0, Number(amountPaidInput) || 0);
    const cleanAmountPaid =
      mode === 'add' ? existingPaid + cleanInput : cleanInput;
    const addedInstallment =
      mode === 'add'
        ? cleanInput
        : Math.max(0, cleanAmountPaid - existingPaid);

    const isFullyPaid =
      finalPayout > 0 ? cleanAmountPaid >= finalPayout : cleanAmountPaid > 0;
    const autoExpenseId = `exp-partner-${partnerId}-${month.replace(
      /\s+/g,
      '-'
    )}`;

    const ts = createPaymentTimestamp(month);
    const newPartnerTx: PaymentTransaction | null =
      addedInstallment > 0
        ? {
            id: `part-pay-${Date.now()}`,
            date: ts.date,
            time: ts.time,
            day: ts.day,
            amount: addedInstallment,
            method: options?.method || 'Bank Transfer',
            note: options?.note?.trim() || undefined,
            billingMonth: month,
            paymentFromAccountId: options?.paymentFromAccountId || options?.accountId,
            paymentFromAccountName: options?.paymentFromAccountName || options?.accountName,
            bankName: options?.bankName || options?.paymentFromAccountName || options?.accountName,
          }
        : null;

    const updatedPayments =
      cleanAmountPaid === 0
        ? []
        : newPartnerTx
        ? [newPartnerTx, ...existingPayments]
        : existingPayments;

    const updatedPartner: PartnerItem = {
      ...target,
      paidMonths: {
        ...target.paidMonths,
        [month]: {
          paid: isFullyPaid,
          amountPaid: cleanAmountPaid,
          paidDate: cleanAmountPaid > 0 ? ts.date : undefined,
          paidTime: cleanAmountPaid > 0 ? ts.time : undefined,
          paidDay: cleanAmountPaid > 0 ? ts.day : undefined,
          expenseId: cleanAmountPaid > 0 ? autoExpenseId : undefined,
          payments: updatedPayments,
        },
      },
    };

    setPartners((prev) =>
      prev.map((p) => (p.id === partnerId ? updatedPartner : p))
    );

    const activeUser = firebaseUser || auth.currentUser;
    if (cleanAmountPaid > 0) {
      const partnerExpense: ExpenseItem = {
        id: autoExpenseId,
        description: `Partner Payout (${isFullyPaid ? 'Full' : 'Partial'}) — ${target.name} (${ts.day}, ${ts.date} at ${ts.time})`,
        amount: cleanAmountPaid,
        category: 'Partner Payout',
        date: `${ts.date} (${ts.day}, ${ts.time})`,
        month,
        partnerId: target.id,
        partnerName: target.name,
      };
      setExpenses((prev) => [
        partnerExpense,
        ...prev.filter((e) => e.id !== autoExpenseId),
      ]);
      const remainingPartnerDues = Math.max(0, finalPayout - cleanAmountPaid);
      showCenterPopup(
        isFullyPaid ? 'Partner Paid in Full' : 'Partial Payment Added',
        isFullyPaid
          ? `Added ${company.currency || 'Rs.'} ${addedInstallment.toLocaleString()} (${ts.day}, ${ts.date} at ${ts.time}). Total Paid to ${target.name}: ${company.currency || 'Rs.'} ${cleanAmountPaid.toLocaleString()}. Remaining Dues: ${company.currency || 'Rs.'} 0.`
          : `Added ${company.currency || 'Rs.'} ${addedInstallment.toLocaleString()} (${ts.day}, ${ts.date} at ${ts.time}). Total Paid to ${target.name}: ${company.currency || 'Rs.'} ${cleanAmountPaid.toLocaleString()}. Remaining Partner Dues: ${company.currency || 'Rs.'} ${remainingPartnerDues.toLocaleString()}.`,
        'success'
      );
      if (activeUser) {
        try {
          await createExpenseInFirestore(activeUser.uid, partnerExpense);
        } catch (err) {
          console.error(err);
        }
      }
    } else {
      const removedExpenses = expenses.filter(
        (e) =>
          e.id === autoExpenseId ||
          (e.month === month &&
            (e.partnerId === partnerId ||
              e.id.includes(partnerId) ||
              (e.category === 'Partner Payout' &&
                e.partnerName?.trim().toLowerCase() ===
                  target.name.trim().toLowerCase())))
      );
      const historyEntry: DeletedHistoryItem | null =
        existingMonthRec &&
        (existingMonthRec.amountPaid ||
          existingMonthRec.paid ||
          (existingMonthRec.payments && existingMonthRec.payments.length > 0))
          ? {
              id: `del-part-pay-${Date.now()}`,
              type: 'partner_payment',
              title: `Partner Payment Cleared: ${target.name}`,
              subtitle: `${month} · Paid: ${company.currency || 'Rs.'} ${Number(
                existingMonthRec.amountPaid || existingPaid || 0
              ).toLocaleString()}`,
              deletedAt: new Date().toISOString(),
              payload: {
                partnerId: target.id,
                partnerName: target.name,
                month,
                previousPaidMonthRecord: existingMonthRec,
                expenses: removedExpenses,
              },
            }
          : null;
      if (historyEntry) {
        await pushDeletedHistory(historyEntry);
      }
      const toRemoveIds = removedExpenses.map((e) => e.id);
      if (!toRemoveIds.includes(autoExpenseId)) {
        toRemoveIds.push(autoExpenseId);
      }
      setExpenses((prev) => prev.filter((e) => !toRemoveIds.includes(e.id)));
      showCenterPopup(
        'Marked Unpaid',
        `${target.name} marked as Unpaid and removed from monthly expenses.`,
        'info',
        historyEntry
          ? () => void handleRestoreDeletedItem(historyEntry.id, historyEntry)
          : undefined
      );
      if (activeUser) {
        try {
          await Promise.all(
            toRemoveIds.map((id) =>
              deleteExpenseFromFirestore(activeUser.uid, id).catch(() => {})
            )
          );
        } catch (err) {
          console.error(err);
        }
      }
    }

    if (activeUser) {
      try {
        await syncPartnerToFirestore(activeUser.uid, updatedPartner, false);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleDeletePartner = async (partnerId: string) => {
    const deletedPartner = partners.find((p) => p.id === partnerId);
    const removedExpenses = expenses.filter(
      (e) =>
        e.partnerId === partnerId ||
        e.id.includes(partnerId) ||
        (deletedPartner &&
          e.partnerName?.trim().toLowerCase() ===
            deletedPartner.name.trim().toLowerCase())
    );
    const paidMonthsCount = deletedPartner
      ? Object.values(deletedPartner.paidMonths || {}).filter(
          (m) => m && (m.paid || Number(m.amountPaid) > 0 || (m.payments && m.payments.length > 0))
        ).length
      : 0;
    const historyEntry: DeletedHistoryItem | null = deletedPartner
      ? {
          id: `del-partner-${Date.now()}`,
          type: 'partner',
          title: `Partner Deleted: ${deletedPartner.name}`,
          subtitle: `${paidMonthsCount} paid month record(s) · ${removedExpenses.length} payout expense(s)`,
          deletedAt: new Date().toISOString(),
          payload: {
            partner: deletedPartner,
            expenses: removedExpenses,
          },
        }
      : null;
    if (historyEntry) {
      await pushDeletedHistory(historyEntry);
    }

    setPartners((prev) => prev.filter((p) => p.id !== partnerId));
    const toRemoveIds = removedExpenses.map((e) => e.id);
    if (toRemoveIds.length > 0) {
      setExpenses((prev) => prev.filter((e) => !toRemoveIds.includes(e.id)));
    }
    showCenterPopup(
      'Partner Deleted',
      `${deletedPartner?.name || 'Partner'} has been removed.`,
      'delete',
      historyEntry
        ? () => void handleRestoreDeletedItem(historyEntry.id, historyEntry)
        : undefined
    );
    const activeUser = firebaseUser || auth.currentUser;
    if (activeUser) {
      try {
        await deletePartnerFromFirestore(activeUser.uid, partnerId);
        await Promise.all(
          toRemoveIds.map((id) =>
            deleteExpenseFromFirestore(activeUser.uid, id).catch(() => {})
          )
        );
      } catch (err) {
        console.error(err);
      }
    }
  };

  const handleSelectEditorClientAndMonth = (
    clientId: string,
    month: string
  ) => {
    setEditorClientId(clientId);
    setSelectedMonth(month);
    const client = clients.find((c) => c.id === clientId) || clients[0];
    setInvoiceDoc(buildEditableInvoiceFromClient(company, client, month));
  };

  const handleQuickDownloadInvoice = (clientId: string, month: string) => {
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    const docData = buildEditableInvoiceFromClient(company, client, month);
    downloadInvoicePdfWithClientName(docData, company.currency || 'Rs.');
  };

  const handleQuickPrintInvoice = (clientId: string, month: string) => {
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    const docData = buildEditableInvoiceFromClient(company, client, month);
    printInvoiceDocument(docData, company.currency || 'Rs.');
  };

  const handleQuickWhatsAppInvoice = async (
    clientId: string,
    month: string
  ) => {
    const client = clients.find((c) => c.id === clientId);
    if (!client) return;
    setEditorClientId(clientId);
    setSelectedMonth(month);
    const docData = buildEditableInvoiceFromClient(company, client, month);
    setInvoiceDoc(docData);
    await sendInvoicePdfAndTextViaWhatsApp(
      docData,
      company.currency || 'Rs.',
      { allowFallbackOpenOnNotAllowed: true }
    );
  };

  // Render Auth / Onboarding Flow first
  if (authScreenMode !== 'app') {
    return (
      <AuthAndOnboarding
        mode={authScreenMode}
        setMode={setAuthScreenMode}
        company={company}
        onSaveCompanySetup={async (updated) => {
          isSigningUpRef.current = false;
          await handleUpdateCompany(updated);
        }}
        onLogin={async (email, password, rememberMe) => {
          isSigningUpRef.current = false;
          // Clear any previous state before authenticating
          setCompany({
            ...INITIAL_COMPANY_PROFILE,
            email: email.trim(),
            logoDataUrl: DEFAULT_BRAND_LOGO_DATA_URL,
          });
          setClients([]);
          setExpenses([]);
          setPartners([]);
          setEditorClientId('');

          const user = await signInWithEmailPassword(
            email,
            password,
            rememberMe
          );
          try {
            sessionStorage.setItem(SESSION_UID_KEY, user.uid);
          } catch {
            // ignore
          }
          setFirebaseUser(user);
          const currentMonthNow = getCurrentMonthLabel();
          const todayIso = new Date().toISOString().split('T')[0];
          const loaded = await loadOrBootstrapWorkspace(
            user,
            {
              ...INITIAL_COMPANY_PROFILE,
              email: email.trim(),
              logoDataUrl: DEFAULT_BRAND_LOGO_DATA_URL,
              accountCreatedAt: todayIso,
              startMonth: currentMonthNow,
            },
            [],
            [],
            []
          );
          setCompany(loaded.company);
          setClients(loaded.clients);
          setExpenses(loaded.expenses);
          setPartners(loaded.partners);
          setAccounts(loaded.accounts);
          setActiveTab('dashboard');
          setAuthScreenMode('app');
        }}
        onSignUp={async (fullName, email, password) => {
          isSigningUpRef.current = true;
          const currentMonthNow = getCurrentMonthLabel();
          const todayIso = new Date().toISOString().split('T')[0];
          const initialProfile: CompanyProfile = {
            ...INITIAL_COMPANY_PROFILE,
            email: email.trim(),
            logoDataUrl: DEFAULT_BRAND_LOGO_DATA_URL,
            accountCreatedAt: todayIso,
            startMonth: currentMonthNow,
          };
          setCompany(initialProfile);
          setClients([]);
          setExpenses([]);
          setPartners([]);
          setEditorClientId('');

          const user = await signUpWithEmailPassword(
            fullName,
            email,
            password,
            initialProfile
          );
          try {
            sessionStorage.setItem(SESSION_UID_KEY, user.uid);
          } catch {
            // ignore
          }
          setFirebaseUser(user);
          setCompany(initialProfile);
          setClients([]);
          setExpenses([]);
          setPartners([]);
          setActiveTab('dashboard');
          setAuthScreenMode('company-setup');
        }}
      />
    );
  }

  const navItems: {
    id: ActiveNavTab;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'add-client', label: `Add ${term.singular}`, icon: UserPlus },
    { id: 'check-balance', label: 'Check & Balance', icon: CheckSquare },
    {
      id: 'school-charges-list',
      label: `${term.plural} & Partner Cuts`,
      icon: FileSpreadsheet,
    },
    { id: 'invoices', label: 'Invoices', icon: FileText },
    { id: 'invoice-log', label: 'Invoice Log', icon: ScrollText },
    { id: 'invoice-editor', label: 'Invoice Editor', icon: Edit3 },
    { id: 'expenses', label: 'Expenses', icon: Receipt },
    { id: 'partners', label: 'Partners', icon: Users },
    { id: 'finance-report', label: 'Finance Report', icon: BarChart3 },
    { id: 'reports-analytics', label: 'Reports & Analytics', icon: TrendingUp },
    {
      id: 'enable-disable',
      label: `Enable / Disable ${term.singular}`,
      icon: ToggleLeft,
    },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'accounts', label: 'Account Management', icon: Wallet },
  ];

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col md:flex-row">
      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/60 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Collapsible & Scrollable Deep-Navy Sidebar */}
      <aside
        className={`fixed md:sticky top-0 left-0 z-50 h-screen bg-slate-900 text-slate-200 flex flex-col transition-transform duration-200 ease-out shrink-0 ${
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full md:translate-x-0'
        } ${sidebarCollapsed ? 'w-20' : 'w-64'}`}
      >
        {/* Brand Header */}
        <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab('dashboard')}
            className="flex items-center gap-2.5 text-left"
          >
            <img
              src={resolveActiveLogoUrl(company.logoDataUrl)}
              alt={company.name || 'InvoicePro Logo'}
              referrerPolicy="no-referrer"
              className="w-8 h-8 rounded-lg object-contain bg-white p-0.5 shrink-0"
            />
            {!sidebarCollapsed && (
              <span className="text-lg font-bold tracking-tight text-white whitespace-nowrap truncate max-w-[140px]">
                {company.name || 'InvoicePro'}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="md:hidden text-slate-400 hover:text-white"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Navigation Links */}
        <nav className="flex-1 overflow-y-auto py-4 px-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setMobileMenuOpen(false);
                }}
                title={sidebarCollapsed ? item.label : undefined}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs font-medium transition-colors ${
                  isActive
                    ? 'bg-blue-600 text-white font-semibold shadow-xs'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                } ${sidebarCollapsed ? 'justify-center' : ''}`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                {!sidebarCollapsed && (
                  <span className="truncate whitespace-nowrap">
                    {item.label}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Bottom Collapse / Expand & Logout */}
        <div className="p-3 border-t border-slate-800 space-y-1.5 shrink-0">
          <button
            type="button"
            onClick={async () => {
              isSigningUpRef.current = false;
              if (noteSyncTimeoutRef.current) {
                clearTimeout(noteSyncTimeoutRef.current);
                noteSyncTimeoutRef.current = null;
              }
              const activeUser = firebaseUser || auth.currentUser;
              const toSync = pendingSyncRef.current;
              pendingSyncRef.current = {};
              if (activeUser && (toSync.client || toSync.company)) {
                try {
                  await Promise.all([
                    toSync.client
                      ? syncClientToFirestore(
                          activeUser.uid,
                          toSync.client,
                          false
                        )
                      : Promise.resolve(),
                    toSync.company
                      ? syncWorkspaceProfileToFirestore(
                          activeUser.uid,
                          toSync.company
                        )
                      : Promise.resolve(),
                  ]);
                } catch {
                  // ignore sync error before signout
                }
              }
              try {
                sessionStorage.removeItem(SESSION_UID_KEY);
              } catch {
                // ignore
              }
              try {
                await signOutFirebaseUser();
              } catch {
                // ignore sign out error
              }
              setFirebaseUser(null);
              setCompany({
                ...INITIAL_COMPANY_PROFILE,
                logoDataUrl: DEFAULT_BRAND_LOGO_DATA_URL,
              });
              setClients(INITIAL_CLIENTS);
              setExpenses(INITIAL_EXPENSES);
              setPartners(INITIAL_PARTNERS);
              setEditorClientId('');
              setActiveTab('dashboard');
              setAuthScreenMode('login');
            }}
            title="Log Out"
            className={`w-full flex items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white transition-colors ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            <LogOut className="w-4 h-4 shrink-0" />
            {!sidebarCollapsed && <span className="truncate">Logout</span>}
          </button>

          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className={`hidden md:flex w-full items-center gap-3 px-3.5 py-2 rounded-xl text-xs font-medium text-slate-400 hover:bg-slate-800 hover:text-white transition-colors ${
              sidebarCollapsed ? 'justify-center' : ''
            }`}
          >
            {sidebarCollapsed ? (
              <ChevronRight className="w-4 h-4 shrink-0" />
            ) : (
              <>
                <ChevronLeft className="w-4 h-4 shrink-0" />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* Main Workspace Area */}
      <div className="flex-1 flex flex-col min-w-0 pb-16 md:pb-0">
        {/* Top Bar Contract: 3 Clean Zones */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          {/* Zone 1: Mobile Menu Trigger + Welcome Brand */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="p-2 rounded-lg text-slate-600 hover:bg-slate-100 md:hidden"
              aria-label="Open Navigation"
            >
              <Menu className="w-5 h-5" />
            </button>
            <span className="text-sm sm:text-base font-bold text-slate-900 truncate">
              Welcome{company.name ? `, ${company.name}` : ''}
            </span>
          </div>

          {/* Zone 2: Quick Top Navigation Links */}
          <nav className="hidden xl:flex items-center gap-6 text-xs font-medium text-slate-600">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap ${
                activeTab === 'dashboard' ? 'text-blue-600 font-semibold' : ''
              }`}
            >
              Dashboard
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('check-balance')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap ${
                activeTab === 'check-balance'
                  ? 'text-blue-600 font-semibold'
                  : ''
              }`}
            >
              Check &amp; Balance
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('invoices')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap ${
                activeTab === 'invoices'
                  ? 'text-blue-600 font-semibold'
                  : ''
              }`}
            >
              Invoices
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('invoice-log')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap ${
                activeTab === 'invoice-log'
                  ? 'text-blue-600 font-semibold'
                  : ''
              }`}
            >
              Invoice Log ({company.receiptLog?.length || 0})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('invoice-editor')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap ${
                activeTab === 'invoice-editor'
                  ? 'text-blue-600 font-semibold'
                  : ''
              }`}
            >
              Invoice Editor
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('finance-report')}
              className={`hover:text-slate-900 transition-colors whitespace-nowrap ${
                activeTab === 'finance-report'
                  ? 'text-blue-600 font-semibold'
                  : ''
              }`}
            >
              Finance Report
            </button>
          </nav>

          {/* Zone 3: Dynamic Terminology Category Selector + Company Setup */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
            <select
              aria-label="Software Category"
              value={company.category}
              onChange={(e) => {
                const newCat = e.target.value as SoftwareCategory;
                handleUpdateCompany({
                  ...company,
                  category: newCat,
                  tagline: CATEGORY_MAP[newCat].tagline,
                });
              }}
              className="hidden sm:block px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 bg-slate-50 text-slate-800 focus:border-blue-600 focus:outline-none max-w-[140px] truncate"
              title="Dynamically switch Software Category terminology across the entire app"
            >
              <option value="School Management">School Management</option>
              <option value="Store Management">Store Management</option>
              <option value="Hospital Management">Hospital Management</option>
              <option value="Restaurant Management">
                Restaurant Management
              </option>
              <option value="Other">Other ({term.singular})</option>
            </select>

            <PWAInstallButton
              company={company}
              onUpdateCompany={handleUpdateCompany}
              variant="topbar"
            />
            <button
              type="button"
              onClick={() => setAuthScreenMode('company-setup')}
              className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-blue-600 bg-blue-50 hover:bg-blue-100 rounded-lg transition-colors whitespace-nowrap"
            >
              <span className="hidden sm:inline">Company </span>Setup
            </button>
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 p-3 sm:p-6 lg:p-8 max-w-7xl w-full mx-auto pb-24 md:pb-8">
          {(activeTab === 'dashboard' ||
            activeTab === 'add-client' ||
            activeTab === 'check-balance' ||
            activeTab === 'invoices') && (
            <ClientBillingViews
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              company={company}
              term={term}
              clients={clients}
              expenses={activeExpenses}
              partners={partners}
              accounts={accounts}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              monthlyRevenue={monthlyRevenue}
              monthlyExpenses={monthlyExpenses}
              partnerPayoutsTotal={partnerPayoutsTotal}
              monthlyBreakdown={dashboardMonthlyBreakdown}
              onResetMonthlyExpenses={handleResetMonthlyExpenses}
              onSaveClient={handleSaveClient}
              onDeleteClient={handleDeleteClient}
              onRecordPaymentWithCharges={handleRecordPaymentWithCharges}
              onUndoLastClientPayment={handleUndoLastClientPayment}
              onGenerateInvoiceWithCharges={handleGenerateInvoiceWithCharges}
              onQuickDownloadInvoice={handleQuickDownloadInvoice}
              onQuickPrintInvoice={handleQuickPrintInvoice}
              onQuickWhatsAppInvoice={handleQuickWhatsAppInvoice}
              onDeleteInvoice={handleDeleteInvoice}
              onGenerateAllMonthlyInvoices={handleGenerateAllMonthlyInvoices}
            />
          )}

          {activeTab === 'school-charges-list' && (
            <SchoolChargesAndPartnerListView
              company={company}
              term={term}
              clients={clients}
              partners={partners}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              setActiveTab={setActiveTab}
              onOpenInvoiceEditor={(clientId, month) => {
                handleOpenInvoiceInEditor(clientId, month);
              }}
              onRecordPayment={(client) => {
                setActiveTab('check-balance');
              }}
            />
          )}

          {(activeTab === 'invoice-log' || activeTab === 'receipt-log') && (
            <InvoiceLogView
              company={company}
              term={term}
              clients={clients}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              onDeleteInvoiceFromLog={handleDeleteInvoiceFromLog}
              onClearInvoiceLog={handleClearInvoiceLog}
              onOpenInEditor={handleOpenInvoiceInEditor}
              onQuickDownloadInvoice={handleQuickDownloadInvoice}
              onQuickPrintInvoice={handleQuickPrintInvoice}
              onQuickWhatsAppInvoice={handleQuickWhatsAppInvoice}
            />
          )}

          {activeTab === 'invoice-editor' && (
            <InvoicePreviewAndEditor
              company={company}
              term={term}
              clients={clients}
              selectedClientId={editorClientId}
              selectedMonth={selectedMonth}
              onSelectClientAndMonth={handleSelectEditorClientAndMonth}
              invoiceDoc={invoiceDoc}
              onChangeInvoiceDoc={handleChangeInvoiceDoc}
              onSaveInvoiceChanges={handleSaveInvoiceChanges}
              onDeleteInvoice={handleDeleteInvoice}
              onSaveAsDefaultInvoice={handleSaveAsDefaultInvoice}
              onResetFromLedger={() =>
                handleSelectEditorClientAndMonth(editorClientId, selectedMonth)
              }
            />
          )}

          {(activeTab === 'expenses' ||
            activeTab === 'partners' ||
            activeTab === 'finance-report' ||
            activeTab === 'enable-disable' ||
            activeTab === 'settings') && (
            <FinanceAndSettingsViews
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              company={company}
              term={term}
              clients={clients}
              expenses={activeExpenses}
              partners={partners}
              accounts={accounts}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
              monthlyRevenue={monthlyRevenue}
              monthlyExpenses={monthlyExpenses}
              totalCollected={totalCollected}
              totalOutstandingDues={totalOutstandingDues}
              onAddExpense={handleAddExpense}
              onAddExpenses={handleAddExpenses}
              onUpdateExpense={handleUpdateExpense}
              onDeleteExpense={handleDeleteExpense}
              onAddPartner={handleAddPartner}
              onTogglePartnerPaid={handleTogglePartnerPaid}
              onUpdatePartnerPayment={handleUpdatePartnerPayment}
              onDeletePartner={handleDeletePartner}
              onToggleClientEnabled={handleToggleClientEnabled}
              onDeleteClient={handleDeleteClient}
              onUpdateCompany={handleUpdateCompany}
              deletedHistory={company.deletedHistory || []}
              onRestoreDeletedItem={handleRestoreDeletedItem}
              onClearDeletedItem={handleClearDeletedItem}
              onRestoreOrphanPartner={handleRestoreOrphanPartner}
            />
          )}

          {activeTab === 'reports-analytics' && (
            <ReportsAndAnalyticsView
              company={company}
              term={term}
              clients={clients}
              expenses={activeExpenses}
              partners={partners}
              selectedMonth={selectedMonth}
              setSelectedMonth={setSelectedMonth}
            />
          )}

          {activeTab === 'accounts' && (
            <AccountManagementView
              activeTab={activeTab}
              setActiveTab={setActiveTab}
              term={term}
              accounts={accounts}
              clients={clients}
              partners={partners}
              currency={company.currency || 'Rs.'}
              onSaveAccount={handleSaveAccount}
              onDeleteAccount={handleDeleteAccount}
            />
          )}
        </main>
      </div>

      <OfflineIndicator />

      {/* Global Centered Action Confirmation Popup */}
      {centerPopup && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 pointer-events-none">
          <div className="bg-white/95 backdrop-blur-md border border-slate-200 rounded-2xl shadow-2xl px-6 py-5 max-w-sm w-full text-center pointer-events-auto animate-in fade-in zoom-in-95 duration-200">
            <div
              className={`w-12 h-12 rounded-full mx-auto flex items-center justify-center mb-3 ${
                centerPopup.type === 'delete'
                  ? 'bg-rose-100 text-rose-600'
                  : centerPopup.type === 'info'
                  ? 'bg-amber-100 text-amber-600'
                  : 'bg-emerald-100 text-emerald-600'
              }`}
            >
              {centerPopup.type === 'delete' ? (
                <Trash2 className="w-6 h-6" />
              ) : (
                <CheckCircle2 className="w-6 h-6" />
              )}
            </div>
            <h4 className="text-base font-bold text-slate-900">
              {centerPopup.title}
            </h4>
            <p className="text-xs text-slate-600 mt-1">
              {centerPopup.message}
            </p>
            {centerPopup.undoAction && (
              <div className="mt-4 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const fn = centerPopup.undoAction;
                    setCenterPopup(null);
                    fn?.();
                  }}
                  className="px-4 py-2 text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700 rounded-lg inline-flex items-center gap-1.5 shadow-xs transition-colors"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>{centerPopup.undoLabel || 'Undo'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCenterPopup(null)}
                  className="px-3.5 py-2 text-xs font-semibold text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors"
                >
                  Dismiss
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 grid grid-cols-5 md:hidden pb-[max(0.25rem,env(safe-area-inset-bottom))] shadow-lg">
        <button
          type="button"
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-medium transition-colors ${
            activeTab === 'dashboard' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <LayoutDashboard className="w-5 h-5" />
          <span>Dashboard</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('check-balance')}
          className={`flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-medium transition-colors ${
            activeTab === 'check-balance' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <CheckSquare className="w-5 h-5" />
          <span>{term.plural}</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('invoices')}
          className={`flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-medium transition-colors ${
            activeTab === 'invoices' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <FileText className="w-5 h-5" />
          <span>Invoices</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('invoice-editor')}
          className={`flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-medium transition-colors ${
            activeTab === 'invoice-editor' ? 'text-blue-600 font-bold' : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <Edit3 className="w-5 h-5" />
          <span>Editor</span>
        </button>

        <button
          type="button"
          onClick={() => setMobileMenuOpen(true)}
          className="flex flex-col items-center justify-center py-2 gap-0.5 text-[10px] font-medium text-slate-500 hover:text-slate-900"
        >
          <Menu className="w-5 h-5" />
          <span>More</span>
        </button>
      </nav>
    </div>
  );
}

export default function App() {
  const params =
    typeof window !== 'undefined'
      ? new URLSearchParams(window.location.search)
      : null;
  const shareId = params?.get('invoice')?.trim() || null;
  const encodedData = params?.get('invoiceData')?.trim() || null;

  if (shareId || encodedData) {
    return (
      <PublicInvoicePdfViewer shareId={shareId} encodedData={encodedData} />
    );
  }

  return <AuthenticatedApp />;
}
