import { jsPDF } from 'jspdf';
import { CompanyProfile } from '../types';
import { formatCurrency } from '../data/initialData';

export interface AnalyticsMonthlyRow {
  month: string;
  shortMonth: string;
  toBeCollected: number;
  currentBilled: number;
  softwareCharges: number;
  whatsappCharges: number;
  chatbotCharges: number;
  previousDues: number;
  collected: number;
  directExpenses: number;
  partnerPayouts: number;
  totalExpenses: number;
  dues: number;
  netBalance: number;
  collectionRate: number;
  paidClients: number;
  partialClients: number;
  unpaidClients: number;
}

export interface AnalyticsClientRow {
  id: string;
  name: string;
  softwareCharges: number;
  whatsappCharges: number;
  chatbotCharges: number;
  previousDues: number;
  totalAmount: number;
  amountPaid: number;
  remainingDues: number;
  status: 'Paid' | 'Partially Paid' | 'Unpaid';
}

export interface AnalyticsCategoryItem {
  label: string;
  amount: number;
  percent: number;
  color: [number, number, number];
}

export interface AnalyticsPartnerRow {
  name: string;
  payoutAmount: number;
  paidMonthsCount: number;
  statusLabel: string;
}

export interface AnalyticsReportPdfOptions {
  company: CompanyProfile;
  termSingular: string;
  termPlural: string;
  mode: 'monthly' | 'yearly';
  periodLabel: string; // e.g. "December 2026" or "Year 2026"
  currency?: string;
  totals: {
    toBeCollected: number;
    currentBilled: number;
    collected: number;
    directExpenses: number;
    partnerPayouts: number;
    totalExpenses: number;
    dues: number;
    netBalance: number;
    collectionRate: number;
    profitMargin: number;
    activeClientsCount: number;
    paidClients: number;
    partialClients: number;
    unpaidClients: number;
  };
  serviceBreakdown: AnalyticsCategoryItem[];
  expenseBreakdown: AnalyticsCategoryItem[];
  paymentMethodBreakdown: AnalyticsCategoryItem[];
  monthlyRows: AnalyticsMonthlyRow[];
  clientRows: AnalyticsClientRow[];
  partnerRows: AnalyticsPartnerRow[];
}

function getLogoFormat(dataUrl: string): 'PNG' | 'JPEG' {
  if (dataUrl.startsWith('data:image/jpeg') || dataUrl.startsWith('data:image/jpg')) {
    return 'JPEG';
  }
  return 'PNG';
}

function drawSectionTitle(pdf: jsPDF, title: string, x: number, y: number): number {
  pdf.setTextColor(15, 23, 42);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(9.5);
  pdf.text(title, x, y);
  return y + 4;
}

export function buildAnalyticsReportPdf(options: AnalyticsReportPdfOptions): jsPDF {
  const {
    company,
    termSingular,
    termPlural,
    mode,
    periodLabel,
    currency = company.currency || 'Rs.',
    totals,
    serviceBreakdown,
    expenseBreakdown,
    paymentMethodBreakdown,
    monthlyRows,
    clientRows,
    partnerRows,
  } = options;

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let currY = 12;

  const ensureSpace = (neededHeight: number) => {
    if (currY + neededHeight > pageHeight - 18) {
      pdf.addPage();
      currY = 14;
      return true;
    }
    return false;
  };

  // 1. Header Banner
  pdf.setFillColor(15, 23, 42);
  pdf.roundedRect(margin, currY, contentWidth, 24, 2, 2, 'F');
  pdf.setFillColor(37, 99, 235);
  pdf.rect(margin, currY + 22.5, contentWidth, 1.5, 'F');

  let textStartX = margin + 5;
  if (company.logoDataUrl && company.logoDataUrl.startsWith('data:image/')) {
    try {
      pdf.setFillColor(255, 255, 255);
      pdf.roundedRect(margin + 4, currY + 3.5, 16, 16, 1.5, 1.5, 'F');
      pdf.addImage(
        company.logoDataUrl,
        getLogoFormat(company.logoDataUrl),
        margin + 5,
        currY + 4.5,
        14,
        14,
        undefined,
        'FAST'
      );
      textStartX = margin + 24;
    } catch {
      textStartX = margin + 5;
    }
  }

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(13.5);
  pdf.text((company.name || 'Financial Reports').slice(0, 40), textStartX, currY + 9);

  pdf.setTextColor(203, 213, 225);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(8);
  pdf.text(
    (company.tagline || 'Reports & Financial Analytics Statement').slice(0, 58),
    textStartX,
    currY + 14.5
  );

  const contactParts = [company.phone, company.email, company.website]
    .filter(Boolean)
    .join('  •  ');
  if (contactParts) {
    pdf.setTextColor(148, 163, 184);
    pdf.setFontSize(7.2);
    pdf.text(contactParts.slice(0, 72), textStartX, currY + 19.5);
  }

  pdf.setTextColor(255, 255, 255);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(10);
  pdf.text(
    mode === 'yearly' ? 'YEARLY ANALYTICS REPORT' : 'MONTHLY ANALYTICS REPORT',
    pageWidth - margin - 5,
    currY + 9,
    { align: 'right' }
  );

  pdf.setTextColor(147, 197, 253);
  pdf.setFont('helvetica', 'bold');
  pdf.setFontSize(8.5);
  pdf.text(`Period: ${periodLabel}`, pageWidth - margin - 5, currY + 14.5, {
    align: 'right',
  });

  const genDate = new Date().toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  pdf.setTextColor(148, 163, 184);
  pdf.setFont('helvetica', 'normal');
  pdf.setFontSize(7.2);
  pdf.text(`Generated: ${genDate}`, pageWidth - margin - 5, currY + 19.5, {
    align: 'right',
  });

  currY += 29;

  // 2. Top 4 KPI Summary Cards
  const kpiGap = 3;
  const kpiW = (contentWidth - kpiGap * 3) / 4;
  const kpiH = 18;
  const kpiCards: Array<{
    label: string;
    value: string;
    sub: string;
    bg: [number, number, number];
    border: [number, number, number];
    valColor: [number, number, number];
  }> = [
    {
      label: 'TOTAL TO COLLECT',
      value: formatCurrency(totals.toBeCollected, currency),
      sub: `Current Billed: ${formatCurrency(totals.currentBilled, currency)}`,
      bg: [248, 250, 252],
      border: [203, 213, 225],
      valColor: [15, 23, 42],
    },
    {
      label: 'COLLECTED REVENUE',
      value: formatCurrency(totals.collected, currency),
      sub: `Recovery: ${totals.collectionRate}%`,
      bg: [240, 253, 244],
      border: [187, 247, 208],
      valColor: [21, 128, 61],
    },
    {
      label: 'TOTAL EXPENSES',
      value: formatCurrency(totals.totalExpenses, currency),
      sub: `Partners: ${formatCurrency(totals.partnerPayouts, currency)}`,
      bg: [254, 242, 242],
      border: [254, 202, 202],
      valColor: [185, 28, 28],
    },
    {
      label: totals.netBalance >= 0 ? 'NET PROFIT' : 'NET DEFICIT',
      value: formatCurrency(totals.netBalance, currency),
      sub: `Margin: ${totals.profitMargin}%`,
      bg: totals.netBalance >= 0 ? [239, 246, 255] : [254, 242, 242],
      border: totals.netBalance >= 0 ? [191, 219, 254] : [254, 202, 202],
      valColor: totals.netBalance >= 0 ? [29, 78, 216] : [185, 28, 28],
    },
  ];

  kpiCards.forEach((card, i) => {
    const x = margin + i * (kpiW + kpiGap);
    pdf.setFillColor(...card.bg);
    pdf.setDrawColor(...card.border);
    pdf.roundedRect(x, currY, kpiW, kpiH, 1.5, 1.5, 'FD');

    pdf.setTextColor(100, 116, 139);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6.5);
    pdf.text(card.label, x + 3, currY + 4.8);

    pdf.setTextColor(...card.valColor);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(10);
    pdf.text(card.value, x + 3, currY + 11.2);

    pdf.setTextColor(100, 116, 139);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.3);
    pdf.text(card.sub, x + 3, currY + 15.8);
  });

  currY += kpiH + 4;

  // Secondary Metrics Strip
  pdf.setFillColor(248, 250, 252);
  pdf.setDrawColor(226, 232, 240);
  pdf.roundedRect(margin, currY, contentWidth, 9.5, 1.5, 1.5, 'FD');
  pdf.setFontSize(7.5);
  pdf.setFont('helvetica', 'normal');
  pdf.setTextColor(51, 65, 85);
  const stripItems = [
    `Outstanding Dues: ${formatCurrency(totals.dues, currency)}`,
    `Operating Expenses: ${formatCurrency(totals.directExpenses, currency)}`,
    `Partner Payouts: ${formatCurrency(totals.partnerPayouts, currency)}`,
    `Active ${termPlural}: ${totals.activeClientsCount}`,
  ];
  const slotW = contentWidth / stripItems.length;
  stripItems.forEach((txt, i) => {
    pdf.text(txt, margin + i * slotW + slotW / 2, currY + 6.1, { align: 'center' });
  });

  currY += 14.5;

  // 3. Visual Chart Section
  if (mode === 'yearly') {
    currY = drawSectionTitle(
      pdf,
      `MONTHLY REVENUE VS EXPENSES TREND (${periodLabel.toUpperCase()})`,
      margin,
      currY
    );
    const chartH = 44;
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(226, 232, 240);
    pdf.roundedRect(margin, currY, contentWidth, chartH, 1.5, 1.5, 'FD');

    const padL = 16;
    const padR = 5;
    const padT = 8;
    const padB = 9;
    const plotW = contentWidth - padL - padR;
    const plotH = chartH - padT - padB;
    const plotX = margin + padL;
    const plotY = currY + padT;

    const maxVal = Math.max(
      1,
      ...monthlyRows.map((r) => Math.max(r.collected, r.totalExpenses, r.toBeCollected))
    );

    // Legend top-right
    pdf.setFontSize(6.5);
    pdf.setFillColor(37, 99, 235);
    pdf.rect(margin + contentWidth - 46, currY + 2.8, 2.5, 2.5, 'F');
    pdf.setTextColor(51, 65, 85);
    pdf.text('Collected', margin + contentWidth - 42.5, currY + 5);
    pdf.setFillColor(225, 29, 72);
    pdf.rect(margin + contentWidth - 24, currY + 2.8, 2.5, 2.5, 'F');
    pdf.text('Expenses', margin + contentWidth - 20.5, currY + 5);

    // Grid lines
    pdf.setDrawColor(241, 245, 249);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6);
    pdf.setTextColor(148, 163, 184);
    for (let t = 0; t <= 2; t++) {
      const y = plotY + (plotH * t) / 2;
      const val = Math.round(maxVal * (1 - t / 2));
      pdf.line(plotX, y, plotX + plotW, y);
      const label = val >= 1000 ? `${Math.round(val / 1000)}k` : `${val}`;
      pdf.text(label, plotX - 2, y + 1.5, { align: 'right' });
    }

    const groupW = plotW / Math.max(1, monthlyRows.length);
    const barW = Math.min(4.8, groupW * 0.34);

    monthlyRows.forEach((row, idx) => {
      const gx = plotX + idx * groupW + groupW / 2;
      const colH = (row.collected / maxVal) * plotH;
      const expH = (row.totalExpenses / maxVal) * plotH;

      pdf.setFillColor(37, 99, 235);
      if (colH > 0) {
        pdf.rect(gx - barW - 0.5, plotY + plotH - colH, barW, colH, 'F');
      }
      pdf.setFillColor(225, 29, 72);
      if (expH > 0) {
        pdf.rect(gx + 0.5, plotY + plotH - expH, barW, expH, 'F');
      }

      pdf.setTextColor(100, 116, 139);
      pdf.setFontSize(6.2);
      pdf.text(row.shortMonth, gx, plotY + plotH + 5, { align: 'center' });
    });

    currY += chartH + 6;
  } else {
    // Monthly Collection Status Bar & Payment Methods
    currY = drawSectionTitle(
      pdf,
      `COLLECTION STATUS & PAYMENT METHODS (${periodLabel.toUpperCase()})`,
      margin,
      currY
    );
    const boxH = 26;
    const halfW = (contentWidth - 4) / 2;

    // Left: Payment Status
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(226, 232, 240);
    pdf.roundedRect(margin, currY, halfW, boxH, 1.5, 1.5, 'FD');
    pdf.setTextColor(71, 85, 105);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.2);
    pdf.text(`${termSingular.toUpperCase()} PAYMENT STATUS`, margin + 3.5, currY + 5.5);

    const statusTotal = Math.max(
      1,
      totals.paidClients + totals.partialClients + totals.unpaidClients
    );
    const barX = margin + 3.5;
    const barFullW = halfW - 7;
    const barY = currY + 9;
    const paidW = (totals.paidClients / statusTotal) * barFullW;
    const partW = (totals.partialClients / statusTotal) * barFullW;
    const unpW = (totals.unpaidClients / statusTotal) * barFullW;

    pdf.setFillColor(241, 245, 249);
    pdf.rect(barX, barY, barFullW, 4, 'F');
    if (paidW > 0) {
      pdf.setFillColor(22, 163, 74);
      pdf.rect(barX, barY, paidW, 4, 'F');
    }
    if (partW > 0) {
      pdf.setFillColor(217, 119, 6);
      pdf.rect(barX + paidW, barY, partW, 4, 'F');
    }
    if (unpW > 0) {
      pdf.setFillColor(220, 38, 38);
      pdf.rect(barX + paidW + partW, barY, unpW, 4, 'F');
    }

    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(7);
    pdf.setTextColor(21, 128, 61);
    pdf.text(`Paid: ${totals.paidClients}`, barX, currY + 19);
    pdf.setTextColor(180, 83, 9);
    pdf.text(`Partial: ${totals.partialClients}`, barX + barFullW * 0.35, currY + 19);
    pdf.setTextColor(185, 28, 28);
    pdf.text(`Unpaid: ${totals.unpaidClients}`, barX + barFullW * 0.72, currY + 19);

    // Right: Payment Methods
    const rx = margin + halfW + 4;
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(226, 232, 240);
    pdf.roundedRect(rx, currY, halfW, boxH, 1.5, 1.5, 'FD');
    pdf.setTextColor(71, 85, 105);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.2);
    pdf.text('PAYMENT METHODS', rx + 3.5, currY + 5.5);

    if (paymentMethodBreakdown.length === 0) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      pdf.setTextColor(148, 163, 184);
      pdf.text('No payment transactions recorded.', rx + 3.5, currY + 14);
    } else {
      let py = currY + 10.5;
      paymentMethodBreakdown.slice(0, 4).forEach((pm) => {
        pdf.setFont('helvetica', 'normal');
        pdf.setFontSize(6.8);
        pdf.setTextColor(51, 65, 85);
        pdf.text(pm.label, rx + 3.5, py);
        pdf.setFont('helvetica', 'bold');
        pdf.text(
          `${formatCurrency(pm.amount, currency)} (${pm.percent}%)`,
          rx + halfW - 3.5,
          py,
          { align: 'right' }
        );
        py += 4;
      });
    }

    currY += boxH + 6;
  }

  // 4. Side-by-Side Breakdown: Service Revenue Mix & Expense Categories
  const breakdownBoxH = 34;
  ensureSpace(breakdownBoxH + 10);
  const halfW = (contentWidth - 4) / 2;

  const drawBreakdownCard = (
    x: number,
    title: string,
    items: AnalyticsCategoryItem[],
    emptyText: string
  ) => {
    pdf.setFillColor(255, 255, 255);
    pdf.setDrawColor(226, 232, 240);
    pdf.roundedRect(x, currY, halfW, breakdownBoxH, 1.5, 1.5, 'FD');

    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7.5);
    pdf.text(title, x + 3.5, currY + 5.5);

    if (items.length === 0 || items.every((i) => i.amount === 0)) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      pdf.setTextColor(148, 163, 184);
      pdf.text(emptyText, x + 3.5, currY + 16);
      return;
    }

    let iy = currY + 11;
    const maxItem = Math.max(1, ...items.map((it) => it.amount));
    const innerW = halfW - 7;
    items.slice(0, 4).forEach((it) => {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(6.8);
      pdf.setTextColor(51, 65, 85);
      pdf.text(it.label.slice(0, 22), x + 3.5, iy);

      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(15, 23, 42);
      pdf.text(`${formatCurrency(it.amount, currency)} (${it.percent}%)`, x + halfW - 3.5, iy, {
        align: 'right',
      });

      pdf.setFillColor(241, 245, 249);
      pdf.rect(x + 3.5, iy + 1.3, innerW, 2, 'F');
      pdf.setFillColor(...it.color);
      const w = (it.amount / maxItem) * innerW;
      if (w > 0) {
        pdf.rect(x + 3.5, iy + 1.3, w, 2, 'F');
      }
      iy += 6;
    });
  };

  drawBreakdownCard(
    margin,
    'SERVICE REVENUE BREAKDOWN',
    serviceBreakdown,
    'No service charges recorded for this period.'
  );
  drawBreakdownCard(
    margin + halfW + 4,
    'EXPENSES & PARTNER PAYOUTS BY CATEGORY',
    expenseBreakdown,
    'No expenses recorded for this period.'
  );

  currY += breakdownBoxH + 7;

  // 5. Detailed Table (Yearly: 12-Month Breakdown | Monthly: Client Breakdown)
  if (mode === 'yearly') {
    ensureSpace(30);
    currY = drawSectionTitle(
      pdf,
      `MONTH-BY-MONTH FINANCIAL BREAKDOWN (${periodLabel.toUpperCase()})`,
      margin,
      currY
    );

    const cols = {
      month: 30,
      billed: 25,
      collected: 26,
      expenses: 24,
      partners: 24,
      dues: 23,
      net: 20,
      rate: 10,
    };

    const drawHeader = () => {
      pdf.setFillColor(15, 23, 42);
      pdf.roundedRect(margin, currY, contentWidth, 7, 1, 1, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.6);
      let x = margin + 2;
      pdf.text('Month', x, currY + 4.8);
      x += cols.month;
      pdf.text('To Collect', x + cols.billed - 2, currY + 4.8, { align: 'right' });
      x += cols.billed;
      pdf.text('Collected', x + cols.collected - 2, currY + 4.8, { align: 'right' });
      x += cols.collected;
      pdf.text('Direct Exp', x + cols.expenses - 2, currY + 4.8, { align: 'right' });
      x += cols.expenses;
      pdf.text('Partners', x + cols.partners - 2, currY + 4.8, { align: 'right' });
      x += cols.partners;
      pdf.text('Dues', x + cols.dues - 2, currY + 4.8, { align: 'right' });
      x += cols.dues;
      pdf.text('Net', x + cols.net - 2, currY + 4.8, { align: 'right' });
      x += cols.net;
      pdf.text('%', x + cols.rate - 1, currY + 4.8, { align: 'right' });
      currY += 7;
    };

    drawHeader();

    monthlyRows.forEach((row, idx) => {
      if (ensureSpace(7)) {
        drawHeader();
      }
      pdf.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      pdf.rect(margin, currY, contentWidth, 6.8, 'F');
      pdf.setDrawColor(241, 245, 249);
      pdf.line(margin, currY + 6.8, margin + contentWidth, currY + 6.8);

      pdf.setFontSize(6.8);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(15, 23, 42);
      let x = margin + 2;
      pdf.text(row.month, x, currY + 4.6);

      pdf.setFont('helvetica', 'normal');
      x += cols.month;
      pdf.text(formatCurrency(row.toBeCollected, currency), x + cols.billed - 2, currY + 4.6, { align: 'right' });

      x += cols.billed;
      pdf.setTextColor(21, 128, 61);
      pdf.text(formatCurrency(row.collected, currency), x + cols.collected - 2, currY + 4.6, { align: 'right' });

      x += cols.collected;
      pdf.setTextColor(71, 85, 105);
      pdf.text(formatCurrency(row.directExpenses, currency), x + cols.expenses - 2, currY + 4.6, { align: 'right' });

      x += cols.expenses;
      pdf.setTextColor(29, 78, 216);
      pdf.text(formatCurrency(row.partnerPayouts, currency), x + cols.partners - 2, currY + 4.6, { align: 'right' });

      x += cols.partners;
      pdf.setTextColor(row.dues > 0 ? 185 : 100, row.dues > 0 ? 28 : 116, row.dues > 0 ? 28 : 139);
      pdf.text(formatCurrency(row.dues, currency), x + cols.dues - 2, currY + 4.6, { align: 'right' });

      x += cols.dues;
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(row.netBalance >= 0 ? 21 : 185, row.netBalance >= 0 ? 128 : 28, row.netBalance >= 0 ? 61 : 28);
      pdf.text(formatCurrency(row.netBalance, currency), x + cols.net - 2, currY + 4.6, { align: 'right' });

      x += cols.net;
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(71, 85, 105);
      pdf.text(`${row.collectionRate}%`, x + cols.rate - 1, currY + 4.6, { align: 'right' });

      currY += 6.8;
    });

    // Totals row
    ensureSpace(8);
    pdf.setFillColor(241, 245, 249);
    pdf.rect(margin, currY, contentWidth, 7.5, 'F');
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6.9);
    pdf.setTextColor(15, 23, 42);
    let tx = margin + 2;
    pdf.text('YEAR TOTAL', tx, currY + 5);
    tx += cols.month;
    pdf.text(formatCurrency(totals.toBeCollected, currency), tx + cols.billed - 2, currY + 5, { align: 'right' });
    tx += cols.billed;
    pdf.setTextColor(21, 128, 61);
    pdf.text(formatCurrency(totals.collected, currency), tx + cols.collected - 2, currY + 5, { align: 'right' });
    tx += cols.collected;
    pdf.setTextColor(71, 85, 105);
    pdf.text(formatCurrency(totals.directExpenses, currency), tx + cols.expenses - 2, currY + 5, { align: 'right' });
    tx += cols.expenses;
    pdf.setTextColor(29, 78, 216);
    pdf.text(formatCurrency(totals.partnerPayouts, currency), tx + cols.partners - 2, currY + 5, { align: 'right' });
    tx += cols.partners;
    pdf.setTextColor(185, 28, 28);
    pdf.text(formatCurrency(totals.dues, currency), tx + cols.dues - 2, currY + 5, { align: 'right' });
    tx += cols.dues;
    pdf.setTextColor(totals.netBalance >= 0 ? 21 : 185, totals.netBalance >= 0 ? 128 : 28, totals.netBalance >= 0 ? 61 : 28);
    pdf.text(formatCurrency(totals.netBalance, currency), tx + cols.net - 2, currY + 5, { align: 'right' });
    tx += cols.net;
    pdf.setTextColor(15, 23, 42);
    pdf.text(`${totals.collectionRate}%`, tx + cols.rate - 1, currY + 5, { align: 'right' });
    currY += 12;
  } else {
    ensureSpace(30);
    currY = drawSectionTitle(
      pdf,
      `${termSingular.toUpperCase()} BILLING & COLLECTION REPORT (${periodLabel.toUpperCase()})`,
      margin,
      currY
    );

    const cols = {
      name: 44,
      sw: 21,
      wa: 21,
      bot: 19,
      total: 23,
      paid: 21,
      due: 19,
      status: 14,
    };

    const drawHeader = () => {
      pdf.setFillColor(15, 23, 42);
      pdf.roundedRect(margin, currY, contentWidth, 7, 1, 1, 'F');
      pdf.setTextColor(255, 255, 255);
      pdf.setFont('helvetica', 'bold');
      pdf.setFontSize(6.5);
      let x = margin + 2;
      pdf.text(termSingular, x, currY + 4.8);
      x += cols.name;
      pdf.text('Software', x + cols.sw - 2, currY + 4.8, { align: 'right' });
      x += cols.sw;
      pdf.text('WhatsApp', x + cols.wa - 2, currY + 4.8, { align: 'right' });
      x += cols.wa;
      pdf.text('Chatbot', x + cols.bot - 2, currY + 4.8, { align: 'right' });
      x += cols.bot;
      pdf.text('Total Due', x + cols.total - 2, currY + 4.8, { align: 'right' });
      x += cols.total;
      pdf.text('Paid', x + cols.paid - 2, currY + 4.8, { align: 'right' });
      x += cols.paid;
      pdf.text('Balance', x + cols.due - 2, currY + 4.8, { align: 'right' });
      x += cols.due;
      pdf.text('Status', x + cols.status - 1, currY + 4.8, { align: 'right' });
      currY += 7;
    };

    drawHeader();

    if (clientRows.length === 0) {
      pdf.setFillColor(248, 250, 252);
      pdf.rect(margin, currY, contentWidth, 12, 'F');
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7.5);
      pdf.setTextColor(148, 163, 184);
      pdf.text(`No ${termPlural.toLowerCase()} recorded for this period.`, pageWidth / 2, currY + 7.5, {
        align: 'center',
      });
      currY += 15;
    } else {
      clientRows.forEach((row, idx) => {
        if (ensureSpace(7)) {
          drawHeader();
        }
        pdf.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
        pdf.rect(margin, currY, contentWidth, 6.8, 'F');
        pdf.setDrawColor(241, 245, 249);
        pdf.line(margin, currY + 6.8, margin + contentWidth, currY + 6.8);

        pdf.setFontSize(6.6);
        pdf.setFont('helvetica', 'bold');
        pdf.setTextColor(15, 23, 42);
        let x = margin + 2;
        pdf.text((row.name || 'Unnamed').slice(0, 26), x, currY + 4.6);

        pdf.setFont('helvetica', 'normal');
        x += cols.name;
        pdf.text(formatCurrency(row.softwareCharges, currency), x + cols.sw - 2, currY + 4.6, { align: 'right' });
        x += cols.sw;
        pdf.text(formatCurrency(row.whatsappCharges, currency), x + cols.wa - 2, currY + 4.6, { align: 'right' });
        x += cols.wa;
        pdf.text(formatCurrency(row.chatbotCharges, currency), x + cols.bot - 2, currY + 4.6, { align: 'right' });
        x += cols.bot;
        pdf.setFont('helvetica', 'bold');
        pdf.text(formatCurrency(row.totalAmount, currency), x + cols.total - 2, currY + 4.6, { align: 'right' });
        x += cols.total;
        pdf.setTextColor(21, 128, 61);
        pdf.text(formatCurrency(row.amountPaid, currency), x + cols.paid - 2, currY + 4.6, { align: 'right' });
        x += cols.paid;
        pdf.setTextColor(row.remainingDues > 0 ? 185 : 100, row.remainingDues > 0 ? 28 : 116, row.remainingDues > 0 ? 28 : 139);
        pdf.text(formatCurrency(row.remainingDues, currency), x + cols.due - 2, currY + 4.6, { align: 'right' });
        x += cols.due;
        pdf.setFont('helvetica', 'bold');
        const stShort = row.status === 'Partially Paid' ? 'Partial' : row.status;
        if (row.status === 'Paid') pdf.setTextColor(21, 128, 61);
        else if (row.status === 'Partially Paid') pdf.setTextColor(180, 83, 9);
        else pdf.setTextColor(185, 28, 28);
        pdf.text(stShort, x + cols.status - 1, currY + 4.6, { align: 'right' });

        currY += 6.8;
      });
      currY += 5;
    }
  }

  // 6. Partner Payouts Summary
  if (partnerRows.length > 0) {
    ensureSpace(22);
    currY = drawSectionTitle(pdf, 'PARTNER PAYOUTS SUMMARY', margin, currY);
    pdf.setFillColor(30, 41, 59);
    pdf.roundedRect(margin, currY, contentWidth, 6.5, 1, 1, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(6.8);
    pdf.text('Partner Name', margin + 2.5, currY + 4.5);
    pdf.text('Status', margin + 100, currY + 4.5);
    pdf.text('Total Disbursed', margin + contentWidth - 2.5, currY + 4.5, { align: 'right' });
    currY += 6.5;

    partnerRows.forEach((pr, idx) => {
      ensureSpace(7);
      pdf.setFillColor(idx % 2 === 0 ? 255 : 248, idx % 2 === 0 ? 255 : 250, idx % 2 === 0 ? 255 : 252);
      pdf.rect(margin, currY, contentWidth, 6.5, 'F');
      pdf.setFontSize(6.9);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(15, 23, 42);
      pdf.text(pr.name.slice(0, 40), margin + 2.5, currY + 4.4);
      pdf.setFont('helvetica', 'normal');
      pdf.setTextColor(71, 85, 105);
      pdf.text(pr.statusLabel, margin + 100, currY + 4.4);
      pdf.setFont('helvetica', 'bold');
      pdf.setTextColor(29, 78, 216);
      pdf.text(formatCurrency(pr.payoutAmount, currency), margin + contentWidth - 2.5, currY + 4.4, {
        align: 'right',
      });
      currY += 6.5;
    });
  }

  // 7. Page Footers
  const totalPages = pdf.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    pdf.setPage(p);
    pdf.setDrawColor(226, 232, 240);
    pdf.line(margin, pageHeight - 13, margin + contentWidth, pageHeight - 13);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(6.8);
    pdf.setTextColor(148, 163, 184);
    pdf.text(
      `Official ${mode === 'yearly' ? 'Yearly' : 'Monthly'} Report — ${company.name || 'Company'}`,
      margin,
      pageHeight - 8.5
    );
    pdf.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8.5, {
      align: 'right',
    });
  }

  return pdf;
}

export function downloadAnalyticsReportPdf(options: AnalyticsReportPdfOptions): string {
  const pdf = buildAnalyticsReportPdf(options);
  const safeCompany = (options.company.name || 'Company')
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_');
  const safePeriod = options.periodLabel
    .trim()
    .replace(/[^a-zA-Z0-9]+/g, '_');
  const filename = `${safeCompany}_${safePeriod}_${options.mode === 'yearly' ? 'Yearly' : 'Monthly'}_Analytics_Report.pdf`;
  pdf.save(filename);
  return filename;
}
