import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  Printer,
  QrCode,
} from 'lucide-react';
import { formatCurrency } from '../data/initialData';
import { fetchPublicInvoiceById } from '../firebase';
import { InvoiceEditableDocument } from '../types';
import {
  buildInvoicePdfInstance,
  decodePublicInvoiceData,
  downloadInvoicePdfWithClientName,
  getClientPdfFilename,
  getResolvedQrCodes,
  printInvoiceDocument,
} from '../utils/invoicePdf';
import { resolveActiveLogoUrl } from '../utils/usePWAInstall';

interface PublicInvoicePdfViewerProps {
  shareId?: string | null;
  encodedData?: string | null;
}

export const PublicInvoicePdfViewer: React.FC<PublicInvoicePdfViewerProps> = ({
  shareId,
  encodedData,
}) => {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [invoiceState, setInvoiceState] = useState<{
    doc: InvoiceEditableDocument;
    currency: string;
  } | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadInvoice() {
      setLoading(true);
      setError(null);

      if (shareId) {
        // 1. Check same-browser cache first for immediate render
        try {
          const cached = sessionStorage.getItem(`probill_public_inv_${shareId}`);
          if (cached) {
            const parsed = JSON.parse(cached) as {
              doc?: InvoiceEditableDocument;
              currency?: string;
            };
            if (parsed?.doc && !cancelled) {
              setInvoiceState({
                doc: parsed.doc,
                currency: parsed.currency || 'Rs.',
              });
              setLoading(false);
            }
          }
        } catch {
          // ignore cache parse errors
        }

        // 2. Fetch authoritative public invoice record from Firestore (works unauthenticated)
        try {
          const fetched = await fetchPublicInvoiceById(shareId);
          if (cancelled) return;
          if (fetched) {
            setInvoiceState(fetched);
            setLoading(false);
            return;
          }
        } catch {
          // If Firestore failed but cache already loaded, keep displaying cache
          if (!cancelled) {
            setInvoiceState((prev) => {
              if (!prev) {
                setError(
                  'Unable to load this invoice PDF right now. Please ask the sender to share the link again.'
                );
              }
              return prev;
            });
            setLoading(false);
          }
          return;
        }

        if (!cancelled) {
          setInvoiceState((prev) => {
            if (!prev) {
              setError(
                'Invoice link not found or expired. Please contact the sender for an updated link.'
              );
            }
            return prev;
          });
          setLoading(false);
        }
        return;
      }

      if (encodedData) {
        const decoded = decodePublicInvoiceData(encodedData);
        if (!cancelled) {
          if (decoded) {
            setInvoiceState(decoded);
          } else {
            setError(
              'Invalid or incomplete invoice link. Please request a fresh link from the sender.'
            );
          }
          setLoading(false);
        }
        return;
      }

      if (!cancelled) {
        setError('No invoice reference found in this link.');
        setLoading(false);
      }
    }

    void loadInvoice();
    return () => {
      cancelled = true;
    };
  }, [shareId, encodedData]);

  useEffect(() => {
    if (!invoiceState) return;
    let objectUrl: string | null = null;
    try {
      const pdf = buildInvoicePdfInstance(
        invoiceState.doc,
        invoiceState.currency
      );
      const blob = pdf.output('blob');
      objectUrl = URL.createObjectURL(blob);
      setPdfBlobUrl(objectUrl);
    } catch {
      setPdfBlobUrl(null);
    }
    return () => {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [invoiceState]);

  if (loading && !invoiceState) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-8 max-w-sm w-full text-center space-y-3">
          <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto" />
          <h1 className="text-base font-bold text-slate-900">
            Loading Invoice PDF...
          </h1>
          <p className="text-xs text-slate-500">
            Preparing your official billing document.
          </p>
        </div>
      </div>
    );
  }

  if (error && !invoiceState) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-lg p-8 max-w-md w-full text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
            <AlertCircle className="w-6 h-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900">
            Invoice Unavailable
          </h1>
          <p className="text-xs text-slate-600 leading-relaxed">{error}</p>
        </div>
      </div>
    );
  }

  if (!invoiceState) return null;

  const { doc: docData, currency } = invoiceState;
  const filename = getClientPdfFilename(docData);
  const currentMonthTotal =
    (Number(docData.softwareCharges) || 0) +
    (Number(docData.whatsappCharges) || 0) +
    (Number(docData.chatbotCharges) || 0);
  const previousDues = Number(docData.previousDues) || 0;
  const totalAmount = currentMonthTotal + previousDues;
  const amountPaid = Number(docData.amountPaid) || 0;
  const remainingDues =
    totalAmount < 0
      ? totalAmount - amountPaid
      : Math.max(0, totalAmount - amountPaid);

  const statusText =
    remainingDues === 0
      ? 'PAID'
      : amountPaid > 0
      ? 'PARTIALLY PAID'
      : 'UNPAID';

  const qrCodes = getResolvedQrCodes(docData).filter(
    (q) => q.dataUrl || q.bankName || q.accountNumber
  );

  return (
    <div className="min-h-screen bg-slate-100 py-5 px-3 sm:px-6">
      <div className="max-w-5xl mx-auto space-y-4">
        {/* Top Action Toolbar */}
        <div className="bg-slate-900 text-white rounded-2xl p-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 shadow-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white p-1 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src={resolveActiveLogoUrl(docData.logoDataUrl)}
                alt={docData.companyName}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-sm sm:text-base font-bold truncate">
                  {docData.companyName}
                </h1>
                <span className="px-2 py-0.5 rounded-md bg-blue-600/30 text-blue-200 font-mono text-[11px] font-bold">
                  #{docData.invoiceNumber.replace(/^#/, '')}
                </span>
              </div>
              <p className="text-xs text-slate-300 truncate">
                {docData.clientName} • {docData.billingMonth}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => downloadInvoicePdfWithClientName(docData, currency)}
              className="px-4 py-2 text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 rounded-xl inline-flex items-center gap-1.5 shadow-xs transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>Download PDF Invoice</span>
            </button>

            {pdfBlobUrl && (
              <a
                href={pdfBlobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl inline-flex items-center gap-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Open PDF</span>
              </a>
            )}

            <button
              type="button"
              onClick={() => printInvoiceDocument(docData, currency)}
              className="px-3 py-2 text-xs font-semibold text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-xl inline-flex items-center gap-1.5 transition-colors"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Print</span>
            </button>
          </div>
        </div>

        {/* Interactive Summary Card (Works identically on mobile & desktop) */}
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
          <div className="p-4 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4 border-b border-slate-100">
            <div className="md:col-span-2 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wider text-blue-600">
                Billed To
              </div>
              <div className="text-lg font-bold text-slate-900">
                {docData.clientName}
              </div>
              <div className="text-xs text-slate-500">
                {docData.headerNote || 'Official Monthly Billing Statement'}
              </div>
            </div>

            <div className="bg-slate-50 rounded-xl p-3.5 border border-slate-200 grid grid-cols-2 gap-2 text-xs">
              <div>
                <div className="text-[10px] font-semibold text-slate-400 uppercase">
                  Issue Date
                </div>
                <div className="font-mono font-bold text-slate-800 mt-0.5">
                  {docData.invoiceDate}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-400 uppercase">
                  Due Date
                </div>
                <div className="font-mono font-bold text-rose-600 mt-0.5">
                  {docData.dueDate}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-400 uppercase">
                  Status
                </div>
                <div
                  className={`font-bold mt-0.5 ${
                    remainingDues === 0
                      ? 'text-emerald-700'
                      : amountPaid > 0
                      ? 'text-amber-700'
                      : 'text-rose-700'
                  }`}
                >
                  {statusText}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold text-slate-400 uppercase">
                  PDF File
                </div>
                <div className="font-mono text-[11px] text-slate-600 truncate mt-0.5">
                  {filename}
                </div>
              </div>
            </div>
          </div>

          <div className="p-4 sm:p-6 grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="lg:col-span-2 overflow-hidden rounded-xl border border-slate-200">
              <table className="w-full text-xs">
                <thead className="bg-slate-900 text-white">
                  <tr>
                    <th className="py-2.5 px-3 text-left font-semibold">#</th>
                    <th className="py-2.5 px-3 text-left font-semibold">
                      Service Description
                    </th>
                    <th className="py-2.5 px-3 text-right font-semibold">
                      Amount
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  <tr>
                    <td className="py-2.5 px-3 font-mono text-slate-400 font-bold">
                      01
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">
                      {docData.softwareLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(docData.softwareCharges, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-mono text-slate-400 font-bold">
                      02
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">
                      {docData.whatsappLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(docData.whatsappCharges, currency)}
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2.5 px-3 font-mono text-slate-400 font-bold">
                      03
                    </td>
                    <td className="py-2.5 px-3 font-medium text-slate-800">
                      {docData.chatbotLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(docData.chatbotCharges, currency)}
                    </td>
                  </tr>
                  <tr className="bg-slate-50">
                    <td className="py-2.5 px-3"></td>
                    <td className="py-2.5 px-3 font-bold text-slate-800">
                      Current Month Subtotal
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold text-slate-900">
                      {formatCurrency(currentMonthTotal, currency)}
                    </td>
                  </tr>
                  <tr className="bg-rose-50/70 text-rose-700">
                    <td className="py-2.5 px-3"></td>
                    <td className="py-2.5 px-3 font-bold">
                      {docData.previousDuesLabel}
                    </td>
                    <td className="py-2.5 px-3 text-right font-mono font-bold">
                      {formatCurrency(previousDues, currency)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="bg-slate-50 rounded-xl border border-slate-200 p-4 space-y-3 flex flex-col justify-between">
              <div className="space-y-2.5 text-xs">
                <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                  Payment Summary
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-slate-600 font-medium">
                    Total Payable
                  </span>
                  <span className="font-mono font-bold text-base text-slate-900">
                    {formatCurrency(totalAmount, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-t border-slate-200 pt-2">
                  <span className="text-slate-600 font-medium">Amount Paid</span>
                  <span className="font-mono font-bold text-emerald-600">
                    {formatCurrency(amountPaid, currency)}
                  </span>
                </div>
                <div className="flex items-center justify-between bg-rose-50 border border-rose-200 rounded-lg px-3 py-2 text-rose-700">
                  <span className="font-bold">Balance Due</span>
                  <span className="font-mono font-extrabold text-sm">
                    {formatCurrency(remainingDues, currency)}
                  </span>
                </div>
              </div>

              {docData.invoiceNote && docData.invoiceNote.trim() && (
                <div className="bg-amber-50 border border-amber-200 rounded-lg p-2.5 text-[11px] text-amber-900">
                  <span className="font-bold block uppercase text-[10px] text-amber-700 mb-0.5">
                    Note
                  </span>
                  {docData.invoiceNote.trim()}
                </div>
              )}

              <button
                type="button"
                onClick={() => downloadInvoicePdfWithClientName(docData, currency)}
                className="w-full py-2.5 px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Download className="w-4 h-4" />
                <span>Download Official PDF</span>
              </button>
            </div>
          </div>

          {/* Payment QR Section if configured */}
          {docData.showQrCode !== false && qrCodes.length > 0 && (
            <div className="px-4 sm:px-6 pb-5 pt-1 border-t border-slate-100">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 mt-3 mb-2.5">
                <QrCode className="w-3.5 h-3.5 text-blue-600" />
                <span>Payment Methods / QR Codes</span>
              </div>
              <div className="flex flex-wrap gap-3">
                {qrCodes.map((qr) => (
                  <div
                    key={qr.id}
                    className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 flex items-center gap-3 min-w-[190px]"
                  >
                    {qr.dataUrl && qr.dataUrl.startsWith('data:image/') && (
                      <img
                        src={qr.dataUrl}
                        alt={qr.bankName || qr.label}
                        className="w-14 h-14 object-contain bg-white rounded-lg border border-slate-200 p-0.5"
                      />
                    )}
                    <div className="text-xs">
                      <div className="font-bold text-slate-800">
                        {qr.bankName || qr.label || 'Scan to Pay'}
                      </div>
                      {qr.accountTitle && (
                        <div className="text-[11px] text-slate-500">
                          {qr.accountTitle}
                        </div>
                      )}
                      {qr.accountNumber && (
                        <div className="font-mono text-[11px] text-slate-700 font-semibold">
                          {qr.accountNumber}
                        </div>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Embedded Native PDF Document Preview (Desktop & Tablet) */}
        {pdfBlobUrl && (
          <div className="hidden md:block bg-white rounded-2xl border border-slate-200 p-3 shadow-xs space-y-2">
            <div className="flex items-center justify-between px-2 text-xs text-slate-500">
              <div className="flex items-center gap-1.5 font-semibold text-slate-700">
                <FileText className="w-4 h-4 text-blue-600" />
                <span>Official PDF Preview ({filename})</span>
              </div>
              <div className="flex items-center gap-1 text-emerald-700 font-medium">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Ready to download</span>
              </div>
            </div>
            <iframe
              src={pdfBlobUrl}
              title={`Invoice PDF - ${docData.invoiceNumber}`}
              className="w-full h-[78vh] rounded-xl border border-slate-200 bg-slate-50"
            />
          </div>
        )}
      </div>
    </div>
  );
};
