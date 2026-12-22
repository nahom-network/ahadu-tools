import { useMemo, useState } from 'react';
import { Download, Plus, Trash2 } from 'lucide-react';
import { downloadBlob, sanitizeFilename } from '../lib/format';
import { useToast } from '../context/ToastContext';

interface LineItem {
  id: number;
  description: string;
  quantity: string;
  unitPrice: string;
}

const CURRENCIES = ['ETB', 'USD', 'EUR', 'GBP', 'KES', 'AED', 'CAD'];

function formatIso(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatMoney(value: number, currency: string): string {
  if (!Number.isFinite(value)) return '—';
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency, maximumFractionDigits: 2 }).format(value);
  } catch {
    return `${currency} ${value.toFixed(2)}`;
  }
}

export default function InvoiceGeneratorTool() {
  const { notify } = useToast();
  const today = new Date();
  const due = new Date(today.getTime() + 14 * 86400000);
  const [businessName, setBusinessName] = useState('Ahadu Studio');
  const [businessDetails, setBusinessDetails] = useState('Bole Road, Addis Ababa\nhello@ahadu.dev · +251 911 000 000');
  const [clientName, setClientName] = useState('Acme Trading PLC');
  const [clientDetails, setClientDetails] = useState('Kazanchis, Addis Ababa\naccounts@acme.example');
  const [invoiceNumber, setInvoiceNumber] = useState('INV-2026-001');
  const [issueDate, setIssueDate] = useState(formatIso(today));
  const [dueDate, setDueDate] = useState(formatIso(due));
  const [currency, setCurrency] = useState('ETB');
  const [taxRate, setTaxRate] = useState('15');
  const [discountRate, setDiscountRate] = useState('0');
  const [notes, setNotes] = useState('Thank you for working with us. Payment is due by the date above.');
  const [items, setItems] = useState<LineItem[]>([
    { id: 1, description: 'Website design & build', quantity: '1', unitPrice: '45000' },
    { id: 2, description: 'Monthly hosting & support', quantity: '3', unitPrice: '3500' },
  ]);
  const [generating, setGenerating] = useState(false);

  const totals = useMemo(() => {
    const subtotal = items.reduce((sum, item) => {
      const quantity = Number(item.quantity);
      const price = Number(item.unitPrice);
      return sum + (Number.isFinite(quantity) && Number.isFinite(price) ? quantity * price : 0);
    }, 0);
    const discount = subtotal * (Math.max(0, Number(discountRate) || 0) / 100);
    const taxable = subtotal - discount;
    const tax = taxable * (Math.max(0, Number(taxRate) || 0) / 100);
    return { subtotal, discount, tax, total: taxable + tax };
  }, [items, discountRate, taxRate]);

  function updateItem(id: number, field: keyof Omit<LineItem, 'id'>, value: string) {
    setItems((current) => current.map((item) => (item.id === id ? { ...item, [field]: value } : item)));
  }

  function addItem() {
    setItems((current) => [...current, { id: Date.now(), description: '', quantity: '1', unitPrice: '0' }]);
  }

  async function downloadPdf() {
    setGenerating(true);
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();
      const margin = 46;
      let y = 54;

      doc.setFillColor(19, 38, 31);
      doc.rect(0, 0, pageWidth, 12, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(22);
      doc.setTextColor(19, 38, 31);
      doc.text(businessName || 'Your business', margin, y);
      doc.setFontSize(11);
      doc.setFont('helvetica', 'normal');
      const businessLines = doc.splitTextToSize(businessDetails || '', 220) as string[];
      y += 18;
      for (const line of businessLines) {
        doc.text(line, margin, y);
        y += 13;
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(30);
      doc.setTextColor(255, 91, 47);
      doc.text('INVOICE', pageWidth - margin, 58, { align: 'right' });
      doc.setFontSize(10);
      doc.setTextColor(19, 38, 31);
      doc.setFont('helvetica', 'normal');
      doc.text(`Invoice #: ${invoiceNumber}`, pageWidth - margin, 78, { align: 'right' });
      doc.text(`Issued: ${issueDate}`, pageWidth - margin, 92, { align: 'right' });
      doc.text(`Due: ${dueDate}`, pageWidth - margin, 106, { align: 'right' });

      let leftY = Math.max(y, 112) + 18;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10);
      doc.text('BILL TO', margin, leftY);
      leftY += 15;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(11);
      doc.text(clientName || 'Client name', margin, leftY);
      leftY += 14;
      for (const line of doc.splitTextToSize(clientDetails || '', 250) as string[]) {
        doc.text(line, margin, leftY);
        leftY += 13;
      }

      y = Math.max(leftY + 18, 178);
      doc.setFillColor(242, 244, 237);
      doc.rect(margin, y - 14, pageWidth - margin * 2, 24, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('DESCRIPTION', margin + 8, y + 2);
      doc.text('QTY', pageWidth - margin - 180, y + 2, { align: 'right' });
      doc.text('UNIT PRICE', pageWidth - margin - 95, y + 2, { align: 'right' });
      doc.text('AMOUNT', pageWidth - margin - 8, y + 2, { align: 'right' });
      y += 26;

      doc.setFont('helvetica', 'normal');
      for (const item of items) {
        const quantity = Number(item.quantity) || 0;
        const price = Number(item.unitPrice) || 0;
        const lines = doc.splitTextToSize(item.description || 'Item', pageWidth - margin * 2 - 230) as string[];
        const rowHeight = Math.max(20, lines.length * 13 + 6);
        if (y + rowHeight > pageHeight - 150) {
          doc.addPage();
          y = 54;
        }
        doc.setFontSize(10);
        doc.text(lines, margin + 8, y);
        doc.text(String(quantity), pageWidth - margin - 180, y, { align: 'right' });
        doc.text(formatMoney(price, currency), pageWidth - margin - 95, y, { align: 'right' });
        doc.text(formatMoney(quantity * price, currency), pageWidth - margin - 8, y, { align: 'right' });
        y += rowHeight;
        doc.setDrawColor(220, 227, 217);
        doc.line(margin, y - 8, pageWidth - margin, y - 8);
      }

      y += 12;
      if (y > pageHeight - 170) {
        doc.addPage();
        y = 54;
      }
      const totalsX = pageWidth - margin - 190;
      const valueX = pageWidth - margin - 8;
      doc.setFontSize(10);
      doc.text('Subtotal', totalsX, y);
      doc.text(formatMoney(totals.subtotal, currency), valueX, y, { align: 'right' });
      y += 16;
      if (totals.discount > 0) {
        doc.text(`Discount (${Number(discountRate) || 0}%)`, totalsX, y);
        doc.text(`-${formatMoney(totals.discount, currency)}`, valueX, y, { align: 'right' });
        y += 16;
      }
      doc.text(`Tax (${Number(taxRate) || 0}%)`, totalsX, y);
      doc.text(formatMoney(totals.tax, currency), valueX, y, { align: 'right' });
      y += 12;
      doc.setDrawColor(19, 38, 31);
      doc.line(totalsX, y, valueX, y);
      y += 20;
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.text('Total', totalsX, y);
      doc.text(formatMoney(totals.total, currency), valueX, y, { align: 'right' });

      if (notes.trim()) {
        y += 36;
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.text('NOTES', margin, y);
        y += 14;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(9.5);
        for (const line of doc.splitTextToSize(notes, pageWidth - margin * 2) as string[]) {
          if (y > pageHeight - 40) break;
          doc.text(line, margin, y);
          y += 12;
        }
      }

      const bytes = doc.output('arraybuffer');
      downloadBlob(new Blob([bytes], { type: 'application/pdf' }), `${sanitizeFilename(invoiceNumber, 'invoice')}.pdf`);
      notify('Invoice PDF downloaded');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not create PDF');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <div className="tool-pad">
      <div className="invoice-layout">
        <div className="invoice-form">
          <div className="form-grid">
            <div className="field">
              <label htmlFor="invoice-business" className="field-label">Your business</label>
              <input id="invoice-business" className="input" value={businessName} onChange={(event) => setBusinessName(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="invoice-number" className="field-label">Invoice number</label>
              <input id="invoice-number" className="input" value={invoiceNumber} onChange={(event) => setInvoiceNumber(event.target.value)} />
            </div>
          </div>
          <div className="form-grid">
            <div className="field">
              <label htmlFor="invoice-business-details" className="field-label">Business address / contact</label>
              <textarea id="invoice-business-details" className="textarea invoice-textarea" value={businessDetails} onChange={(event) => setBusinessDetails(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="invoice-client" className="field-label">Bill to</label>
              <input id="invoice-client" className="input" value={clientName} onChange={(event) => setClientName(event.target.value)} />
              <textarea
                id="invoice-client-details"
                className="textarea invoice-textarea"
                value={clientDetails}
                aria-label="Client address and contact"
                onChange={(event) => setClientDetails(event.target.value)}
              />
            </div>
          </div>

          <div className="invoice-meta-grid">
            <div className="field">
              <label htmlFor="invoice-date" className="field-label">Issue date</label>
              <input id="invoice-date" type="date" className="input" value={issueDate} onChange={(event) => setIssueDate(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="invoice-due" className="field-label">Due date</label>
              <input id="invoice-due" type="date" className="input" value={dueDate} onChange={(event) => setDueDate(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="invoice-currency" className="field-label">Currency</label>
              <select id="invoice-currency" className="select" value={currency} onChange={(event) => setCurrency(event.target.value)}>
                {CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
              </select>
            </div>
            <div className="field">
              <label htmlFor="invoice-tax" className="field-label">Tax %</label>
              <input id="invoice-tax" type="number" className="input" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="invoice-discount" className="field-label">Discount %</label>
              <input id="invoice-discount" type="number" className="input" value={discountRate} onChange={(event) => setDiscountRate(event.target.value)} />
            </div>
          </div>

          <div className="invoice-items">
            <div className="util-head">
              <span className="field-label">Line items</span>
              <button type="button" className="btn btn--outline btn--sm" onClick={addItem}>
                <Plus size={14} aria-hidden="true" /> Add item
              </button>
            </div>
            {items.map((item, index) => (
              <div className="invoice-item-row" key={item.id}>
                <input
                  className="input"
                  value={item.description}
                  onChange={(event) => updateItem(item.id, 'description', event.target.value)}
                  placeholder={`Item ${index + 1} description`}
                  aria-label={`Item ${index + 1} description`}
                />
                <input
                  className="input"
                  type="number"
                  value={item.quantity}
                  onChange={(event) => updateItem(item.id, 'quantity', event.target.value)}
                  aria-label={`Item ${index + 1} quantity`}
                  placeholder="Qty"
                />
                <input
                  className="input"
                  type="number"
                  value={item.unitPrice}
                  onChange={(event) => updateItem(item.id, 'unitPrice', event.target.value)}
                  aria-label={`Item ${index + 1} unit price`}
                  placeholder="Price"
                />
                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => setItems((current) => current.filter((entry) => entry.id !== item.id))}
                  disabled={items.length === 1}
                  aria-label={`Remove item ${index + 1}`}
                >
                  <Trash2 size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <div className="field">
            <label htmlFor="invoice-notes" className="field-label">Notes</label>
            <textarea id="invoice-notes" className="textarea invoice-textarea" value={notes} onChange={(event) => setNotes(event.target.value)} />
          </div>
        </div>

        <aside className="invoice-preview">
          <div className="invoice-paper">
            <div className="invoice-paper-head">
              <div>
                <strong>{businessName || 'Your business'}</strong>
                <p>{businessDetails}</p>
              </div>
              <div className="invoice-paper-title">
                <span>INVOICE</span>
                <small>{invoiceNumber}</small>
              </div>
            </div>
            <div className="invoice-paper-meta">
              <div>
                <span>Bill to</span>
                <strong>{clientName || 'Client'}</strong>
                <p>{clientDetails}</p>
              </div>
              <div>
                <span>Dates</span>
                <p>Issued: {issueDate}</p>
                <p>Due: {dueDate}</p>
              </div>
            </div>
            <div className="invoice-paper-lines">
              {items.map((item) => {
                const quantity = Number(item.quantity) || 0;
                const price = Number(item.unitPrice) || 0;
                return (
                  <div className="invoice-paper-line" key={item.id}>
                    <span>{item.description || 'Item'}<small>{quantity} × {formatMoney(price, currency)}</small></span>
                    <strong>{formatMoney(quantity * price, currency)}</strong>
                  </div>
                );
              })}
            </div>
            <div className="invoice-paper-totals">
              <div><span>Subtotal</span><span>{formatMoney(totals.subtotal, currency)}</span></div>
              {totals.discount > 0 && <div><span>Discount</span><span>−{formatMoney(totals.discount, currency)}</span></div>}
              <div><span>Tax ({Number(taxRate) || 0}%)</span><span>{formatMoney(totals.tax, currency)}</span></div>
              <div className="invoice-total"><span>Total</span><strong>{formatMoney(totals.total, currency)}</strong></div>
            </div>
            {notes.trim() && <p className="invoice-paper-notes">{notes}</p>}
          </div>
          <button type="button" className="btn btn--primary btn--block" onClick={downloadPdf} disabled={generating}>
            <Download size={16} aria-hidden="true" /> {generating ? 'Building PDF…' : 'Download PDF invoice'}
          </button>
        </aside>
      </div>
      <p className="tool-privacy-line">Invoice details are typeset into a PDF locally with jsPDF — client information never leaves this tab.</p>
    </div>
  );
}
