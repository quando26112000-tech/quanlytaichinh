import React, { useMemo, useState } from 'react';
import { CreditCard, FileText, Plus, Printer, Trash2, Users } from 'lucide-react';
import type { InvoiceItem, InvoiceLineItem, InvoiceStatus, Language, WorkspaceData } from '../../types/finance';
import { calculateInvoiceTotals, formatCurrency, getCurrentYear, getTodayIsoDate } from '../../utils/accounting';
import { Button, Card, DropdownSelect, InputField, Modal, SegmentedTabs, StatusLabel } from '../ui/Primitives';
import { EmptyState } from '../ui/StateViews';

interface InvoicesViewProps {
  workspace: WorkspaceData;
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  onCreateInvoice: (inv: Omit<InvoiceItem, 'id'>) => void;
  onRecordPayment: (invoiceId: string, amount: number) => void;
}

export const InvoicesView: React.FC<InvoicesViewProps> = ({
  workspace,
  language,
  numberFormat,
  onCreateInvoice,
  onRecordPayment,
}) => {
  const isVi = language === 'vi';
  const [directionTab, setDirectionTab] = useState<'receivable' | 'payable' | 'parties'>('receivable');
  const [statusFilter, setStatusFilter] = useState<'all' | InvoiceStatus>('all');
  const [previewInvoice, setPreviewInvoice] = useState<InvoiceItem | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [createDirection, setCreateDirection] = useState<'receivable' | 'payable'>('receivable');
  const [paymentAmount, setPaymentAmount] = useState('');
  const [payError, setPayError] = useState('');

  // Create form state
  const [partyName, setPartyName] = useState('');
  const [partyEmail, setPartyEmail] = useState('');
  const [issueDate, setIssueDate] = useState(() => getTodayIsoDate());
  const [dueDate, setDueDate] = useState(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() + 15);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
  });
  const [discount, setDiscount] = useState('0');
  const [invError, setInvError] = useState('');
  const [lines, setLines] = useState<InvoiceLineItem[]>([
    { id: 'il-1', description: 'Dịch vụ tư vấn & triển khai hệ thống', quantity: 1, unitPrice: 25_000_000, taxRatePct: 10 },
  ]);

  const partiesSummary = useMemo(() => {
    const map = new Map<string, { name: string; email: string; role: 'receivable' | 'payable'; count: number; total: number; outstanding: number }>();
    for (const inv of workspace.invoices) {
      const calc = calculateInvoiceTotals(inv);
      const key = `${inv.direction}:${inv.partyName}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.total += calc.total;
        existing.outstanding += calc.remaining;
      } else {
        map.set(key, {
          name: inv.partyName,
          email: inv.partyEmail,
          role: inv.direction,
          count: 1,
          total: calc.total,
          outstanding: calc.remaining,
        });
      }
    }
    return Array.from(map.values());
  }, [workspace.invoices]);

  const list = useMemo(() => {
    return workspace.invoices.filter((inv) => {
      if (inv.direction !== directionTab) return false;
      if (statusFilter !== 'all' && inv.status !== statusFilter) return false;
      return true;
    });
  }, [workspace.invoices, directionTab, statusFilter]);

  const totals = useMemo(() => {
    return list.reduce(
      (acc, inv) => {
        const calc = calculateInvoiceTotals(inv);
        acc.total += calc.total;
        acc.paid += inv.paidAmount;
        acc.remaining += calc.remaining;
        if (inv.status === 'overdue') acc.overdue += calc.remaining;
        return acc;
      },
      { total: 0, paid: 0, remaining: 0, overdue: 0 }
    );
  }, [list]);

  const statusMeta = (status: InvoiceStatus) => {
    const map: Record<InvoiceStatus, { tone: 'success' | 'warning' | 'danger' | 'info' | 'neutral'; label: string }> = {
      draft: { tone: 'neutral', label: isVi ? 'Bản nháp' : 'Draft' },
      sent: { tone: 'info', label: isVi ? 'Đã phát hành' : 'Sent' },
      partially_paid: { tone: 'warning', label: isVi ? 'Thanh toán một phần' : 'Partial' },
      paid: { tone: 'success', label: isVi ? 'Đã thanh toán' : 'Paid' },
      overdue: { tone: 'danger', label: isVi ? 'Quá hạn' : 'Overdue' },
      cancelled: { tone: 'neutral', label: isVi ? 'Đã hủy' : 'Cancelled' },
    };
    return map[status];
  };

  const submitInvoice = (status: 'draft' | 'sent') => {
    if (!partyName.trim()) {
      setInvError(isVi ? 'Vui lòng nhập tên khách hàng hoặc nhà cung cấp.' : 'Customer or vendor name is required.');
      return;
    }
    if (lines.some((l) => !l.description.trim() || l.unitPrice <= 0 || l.quantity <= 0)) {
      setInvError(isVi ? 'Mỗi dòng hóa đơn phải có mô tả, số lượng > 0 và đơn giá > 0.' : 'All line items require description, quantity > 0, and unit price > 0.');
      return;
    }
    setInvError('');
    onCreateInvoice({
      invoiceNumber: `${createDirection === 'receivable' ? 'INV' : 'BILL'}-${getCurrentYear()}-${Math.floor(100 + Math.random() * 899)}`,
      direction: createDirection,
      partyName: partyName.trim(),
      partyEmail: partyEmail.trim() || 'billing@partner.vn',
      issueDate,
      dueDate,
      discountAmount: Math.max(0, Number(discount) || 0),
      paidAmount: 0,
      status,
      lines,
    });
    setCreateOpen(false);
    setPartyName('');
    setPartyEmail('');
  };

  const handleSaveInvoice = (e: React.FormEvent) => {
    e.preventDefault();
    submitInvoice('sent');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900 dark:text-white">
            {isVi ? 'Hóa đơn, Phải thu (AR) & Phải trả (AP)' : 'Invoices, Receivables & Payables'}
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {isVi
              ? 'Phát hành hóa đơn thuế GTGT, theo dõi công nợ khách hàng/nhà cung cấp và ghi nhận thanh toán'
              : 'Issue itemized invoices with tax & discounts, track AR/AP, and record payments'}
          </p>
        </div>

        <Button
          variant="primary"
          size="sm"
          icon={<Plus className="w-4 h-4" />}
          onClick={() => {
            setCreateDirection(directionTab === 'payable' ? 'payable' : 'receivable');
            setInvError('');
            setCreateOpen(true);
          }}
        >
          {directionTab === 'payable'
            ? isVi
              ? 'Ghi hóa đơn nhà cung cấp'
              : 'Record Vendor Bill'
            : isVi
            ? 'Tạo hóa đơn bán hàng'
            : 'Create Invoice'}
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <SegmentedTabs
          activeId={directionTab}
          onChange={(id) => setDirectionTab(id as typeof directionTab)}
          tabs={[
            {
              id: 'receivable',
              label: isVi ? 'Phải thu Khách hàng (AR)' : 'Receivables (AR)',
              count: workspace.invoices.filter((i) => i.direction === 'receivable').length,
            },
            {
              id: 'payable',
              label: isVi ? 'Phải trả Nhà cung cấp (AP)' : 'Payables (AP)',
              count: workspace.invoices.filter((i) => i.direction === 'payable').length,
            },
            {
              id: 'parties',
              label: isVi ? 'Danh bạ Đối tác' : 'Customers & Vendors',
              count: partiesSummary.length,
            },
          ]}
        />

        {directionTab !== 'parties' && (
          <DropdownSelect
            size="sm"
            value={statusFilter}
            onChange={(val) => setStatusFilter(val as 'all' | InvoiceStatus)}
            ariaLabel={isVi ? 'Lọc trạng thái hóa đơn' : 'Filter invoice status'}
            options={[
              { value: 'all', label: isVi ? 'Tất cả trạng thái' : 'All statuses' },
              { value: 'draft', label: isVi ? 'Bản nháp' : 'Draft' },
              { value: 'sent', label: isVi ? 'Đã phát hành' : 'Sent' },
              { value: 'partially_paid', label: isVi ? 'Thanh toán một phần' : 'Partially Paid' },
              { value: 'paid', label: isVi ? 'Đã thanh toán' : 'Paid' },
              { value: 'overdue', label: isVi ? 'Quá hạn' : 'Overdue' },
            ]}
          />
        )}
      </div>

      {directionTab === 'parties' ? (
        partiesSummary.length === 0 ? (
          <EmptyState
            title={isVi ? 'Chưa có danh bạ khách hàng hoặc nhà cung cấp' : 'No customers or vendors yet'}
            description={
              isVi
                ? 'Danh bạ đối tác sẽ tự động tổng hợp khi bạn tạo hóa đơn bán hàng (AR) hoặc hóa đơn mua hàng (AP).'
                : 'Partner directory is populated automatically from your invoices and vendor bills.'
            }
            actionLabel={isVi ? 'Tạo hóa đơn mới' : 'Create Invoice'}
            onAction={() => {
              setCreateDirection('receivable');
              setInvError('');
              setCreateOpen(true);
            }}
          />
        ) : (
          <Card padding="none" className="overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-500">
                    <th className="py-3 px-4">{isVi ? 'Đối tác' : 'Partner'}</th>
                    <th className="py-3 px-4">{isVi ? 'Phân loại' : 'Type'}</th>
                    <th className="py-3 px-4 text-right">{isVi ? 'Số hóa đơn' : 'Invoices'}</th>
                    <th className="py-3 px-4 text-right">{isVi ? 'Tổng giá trị' : 'Total Billed'}</th>
                    <th className="py-3 px-4 text-right">{isVi ? 'Công nợ còn lại' : 'Outstanding'}</th>
                    <th className="py-3 px-4">{isVi ? 'Thao tác' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {partiesSummary.map((p) => (
                    <tr key={`${p.role}-${p.name}`}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-2">
                          <Users className="w-4 h-4 text-neutral-400 shrink-0" />
                          <div>
                            <p className="font-medium text-neutral-900 dark:text-white">{p.name}</p>
                            <p className="text-neutral-500 dark:text-neutral-400">{p.email}</p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4">
                        <StatusLabel
                          tone={p.role === 'receivable' ? 'info' : 'warning'}
                          label={p.role === 'receivable' ? (isVi ? 'Khách hàng (AR)' : 'Customer') : isVi ? 'Nhà cung cấp (AP)' : 'Vendor'}
                        />
                      </td>
                      <td className="py-3 px-4 text-right font-mono">{p.count}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {formatCurrency(p.total, workspace.currency, numberFormat)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-neutral-900 dark:text-white">
                        {formatCurrency(p.outstanding, workspace.currency, numberFormat)}
                      </td>
                      <td className="py-3 px-4">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setCreateDirection(p.role);
                            setPartyName(p.name);
                            setPartyEmail(p.email);
                            setInvError('');
                            setCreateOpen(true);
                          }}
                        >
                          {isVi ? 'Lập hóa đơn' : 'New Invoice'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )
      ) : (
        <>
          {/* KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Tổng giá trị hóa đơn' : 'Total Invoiced'}
              </p>
              <p className="text-xl font-semibold font-mono tabular-nums text-neutral-900 dark:text-white mt-1.5">
                {formatCurrency(totals.total, workspace.currency, numberFormat)}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Còn phải thanh toán' : 'Outstanding Balance'}
              </p>
              <p className="text-xl font-semibold font-mono tabular-nums text-neutral-950 dark:text-white mt-1.5">
                {formatCurrency(totals.remaining, workspace.currency, numberFormat)}
              </p>
            </Card>
            <Card>
              <p className="text-xs text-neutral-500 dark:text-neutral-400">
                {isVi ? 'Nợ quá hạn' : 'Overdue'}
              </p>
              <p className="text-xl font-semibold font-mono tabular-nums text-[#DC2626] dark:text-red-400 mt-1.5">
                {formatCurrency(totals.overdue, workspace.currency, numberFormat)}
              </p>
            </Card>
          </div>

          {list.length === 0 ? (
            <EmptyState
              title={isVi ? 'Chưa có hóa đơn trong danh mục này' : 'No invoices found'}
              description={
                isVi
                  ? 'Không gian cá nhân hoặc bộ lọc hiện tại chưa có hóa đơn. Bạn có thể tạo hóa đơn mới để theo dõi công nợ.'
                  : 'Create an invoice or vendor bill to track receivables and payables.'
              }
              actionLabel={isVi ? 'Tạo hóa đơn đầu tiên' : 'Create First Invoice'}
              onAction={() => {
                setCreateDirection(directionTab === 'payable' ? 'payable' : 'receivable');
                setInvError('');
                setCreateOpen(true);
              }}
            />
          ) : (
            <Card padding="none" className="overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-500 dark:text-neutral-400">
                      <th className="py-3 px-4">{isVi ? 'Số hóa đơn' : 'Invoice #'}</th>
                      <th className="py-3 px-4">{isVi ? 'Khách hàng / Nhà cung cấp' : 'Party'}</th>
                      <th className="py-3 px-4">{isVi ? 'Ngày phát hành · Hạn' : 'Issued · Due'}</th>
                      <th className="py-3 px-4">{isVi ? 'Trạng thái' : 'Status'}</th>
                      <th className="py-3 px-4 text-right">{isVi ? 'Tổng tiền' : 'Total'}</th>
                      <th className="py-3 px-4 text-right">{isVi ? 'Còn lại' : 'Balance Due'}</th>
                      <th className="py-3 px-4">{isVi ? 'Thao tác' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                    {list.map((inv) => {
                      const calc = calculateInvoiceTotals(inv);
                      const meta = statusMeta(inv.status);
                      return (
                        <tr key={inv.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40">
                          <td className="py-3 px-4 font-mono font-semibold text-neutral-900 dark:text-white">
                            {inv.invoiceNumber}
                          </td>
                          <td className="py-3 px-4">
                            <p className="font-medium text-neutral-900 dark:text-neutral-100">{inv.partyName}</p>
                            <p className="text-neutral-500 dark:text-neutral-400">{inv.partyEmail}</p>
                          </td>
                          <td className="py-3 px-4 font-mono text-neutral-600 dark:text-neutral-300">
                            {inv.issueDate} · {inv.dueDate}
                          </td>
                          <td className="py-3 px-4">
                            <StatusLabel tone={meta.tone} label={meta.label} />
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-medium">
                            {formatCurrency(calc.total, workspace.currency, numberFormat)}
                          </td>
                          <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-neutral-900 dark:text-white">
                            {formatCurrency(calc.remaining, workspace.currency, numberFormat)}
                          </td>
                          <td className="py-3 px-4">
                            <Button
                              variant="outline"
                              size="sm"
                              icon={<FileText className="w-3.5 h-3.5" />}
                              onClick={() => {
                                setPreviewInvoice(inv);
                                setPaymentAmount(String(calc.remaining));
                                setPayError('');
                              }}
                            >
                              {isVi ? 'Xem & Thu tiền' : 'View / Pay'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      {/* Professional Invoice Preview & Record Payment Modal */}
      <Modal
        open={Boolean(previewInvoice)}
        onClose={() => setPreviewInvoice(null)}
        title={previewInvoice ? `${isVi ? 'Hóa đơn' : 'Invoice'} ${previewInvoice.invoiceNumber}` : ''}
        size="lg"
        footer={
          previewInvoice && (
            <>
              <Button variant="outline" icon={<Printer className="w-4 h-4" />} onClick={() => window.print()}>
                {isVi ? 'In hóa đơn' : 'Print'}
              </Button>
              <Button variant="primary" onClick={() => setPreviewInvoice(null)}>
                {isVi ? 'Đóng' : 'Close'}
              </Button>
            </>
          )
        }
      >
        {previewInvoice && (
          <div className="space-y-5">
            <div className="p-5 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 border-b border-neutral-200 dark:border-neutral-800 pb-4">
                <div>
                  <p className="text-lg font-bold text-neutral-950 dark:text-white">{workspace.name}</p>
                  <p className="text-xs text-neutral-500 mt-1">
                    {isVi ? 'Mã số thuế / Quốc gia:' : 'Country:'} {workspace.country}
                  </p>
                </div>
                <div className="sm:text-right text-xs space-y-1">
                  <p className="font-mono font-semibold text-base text-neutral-900 dark:text-white">
                    {previewInvoice.invoiceNumber}
                  </p>
                  <p className="text-neutral-500">
                    {isVi ? 'Phát hành:' : 'Issued:'} {previewInvoice.issueDate}
                  </p>
                  <p className="text-neutral-500">
                    {isVi ? 'Hạn thanh toán:' : 'Due:'} {previewInvoice.dueDate}
                  </p>
                </div>
              </div>

              <div className="text-xs">
                <p className="text-neutral-500">{isVi ? 'Đối tác thanh toán' : 'Bill To'}</p>
                <p className="font-semibold text-sm text-neutral-900 dark:text-white mt-0.5">{previewInvoice.partyName}</p>
                <p className="text-neutral-500">{previewInvoice.partyEmail}</p>
              </div>

              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-neutral-200 dark:border-neutral-800 text-neutral-500">
                    <th className="py-2">{isVi ? 'Hạng mục dịch vụ' : 'Description'}</th>
                    <th className="py-2 text-right">{isVi ? 'SL' : 'Qty'}</th>
                    <th className="py-2 text-right">{isVi ? 'Đơn giá' : 'Unit Price'}</th>
                    <th className="py-2 text-right">{isVi ? 'Thuế (%)' : 'Tax'}</th>
                    <th className="py-2 text-right">{isVi ? 'Thành tiền' : 'Amount'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                  {previewInvoice.lines.map((l) => (
                    <tr key={l.id}>
                      <td className="py-2.5 text-neutral-900 dark:text-neutral-100">{l.description}</td>
                      <td className="py-2.5 text-right font-mono">{l.quantity}</td>
                      <td className="py-2.5 text-right font-mono tabular-nums">
                        {formatCurrency(l.unitPrice, workspace.currency, numberFormat)}
                      </td>
                      <td className="py-2.5 text-right font-mono">{l.taxRatePct}%</td>
                      <td className="py-2.5 text-right font-mono tabular-nums font-medium">
                        {formatCurrency(l.quantity * l.unitPrice, workspace.currency, numberFormat)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {(() => {
                const calc = calculateInvoiceTotals(previewInvoice);
                return (
                  <div className="pt-3 border-t border-neutral-200 dark:border-neutral-800 flex flex-col items-end space-y-1 text-xs font-mono tabular-nums">
                    <p>{isVi ? 'Tạm tính:' : 'Subtotal:'} {formatCurrency(calc.subtotal, workspace.currency, numberFormat)}</p>
                    <p>{isVi ? 'Thuế GTGT:' : 'Tax:'} {formatCurrency(calc.taxTotal, workspace.currency, numberFormat)}</p>
                    {previewInvoice.discountAmount > 0 && (
                      <p>{isVi ? 'Chiết khấu:' : 'Discount:'} -{formatCurrency(previewInvoice.discountAmount, workspace.currency, numberFormat)}</p>
                    )}
                    <p className="text-sm font-bold text-neutral-900 dark:text-white pt-1">
                      {isVi ? 'Tổng thanh toán:' : 'Total:'} {formatCurrency(calc.total, workspace.currency, numberFormat)}
                    </p>
                    <p className="text-[#16A34A] dark:text-emerald-400">
                      {isVi ? 'Đã thanh toán:' : 'Paid:'} {formatCurrency(previewInvoice.paidAmount, workspace.currency, numberFormat)}
                    </p>
                    <p className="text-[#DC2626] dark:text-red-400 font-semibold">
                      {isVi ? 'Còn lại:' : 'Remaining:'} {formatCurrency(calc.remaining, workspace.currency, numberFormat)}
                    </p>
                  </div>
                );
              })()}
            </div>

            {calculateInvoiceTotals(previewInvoice).remaining > 0 && (
              <div className="p-4 rounded-xl border border-neutral-200 dark:border-neutral-800 space-y-3 no-print">
                <div className="flex flex-col sm:flex-row sm:items-end gap-3">
                  <div className="flex-1">
                    <InputField
                      label={isVi ? 'Số tiền thanh toán ghi nhận' : 'Record Payment Amount'}
                      type="number"
                      value={paymentAmount}
                      onChange={(e) => {
                        setPaymentAmount(e.target.value);
                        if (payError) setPayError('');
                      }}
                      error={payError}
                    />
                  </div>
                  <Button
                    variant="success"
                    icon={<CreditCard className="w-4 h-4" />}
                    onClick={() => {
                      const amt = Number(paymentAmount);
                      const remaining = calculateInvoiceTotals(previewInvoice).remaining;
                      if (!amt || amt <= 0) {
                        setPayError(isVi ? 'Số tiền thanh toán phải lớn hơn 0.' : 'Payment amount must be positive.');
                        return;
                      }
                      if (amt > remaining) {
                        setPayError(isVi ? 'Số tiền vượt quá số dư công nợ còn lại.' : 'Payment exceeds remaining balance.');
                        return;
                      }
                      onRecordPayment(previewInvoice.id, amt);
                      setPreviewInvoice(null);
                    }}
                  >
                    {isVi ? 'Ghi nhận thanh toán' : 'Record Payment'}
                  </Button>
                </div>
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Create Invoice Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={
          createDirection === 'payable'
            ? isVi
              ? 'Ghi hóa đơn nhà cung cấp (AP)'
              : 'Record Vendor Bill (AP)'
            : isVi
            ? 'Tạo hóa đơn bán hàng (AR)'
            : 'Create New Invoice (AR)'
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>{isVi ? 'Hủy' : 'Cancel'}</Button>
            <Button variant="outline" onClick={() => submitInvoice('draft')}>{isVi ? 'Lưu nháp' : 'Save Draft'}</Button>
            <Button variant="primary" type="submit" form="invoice-form">{isVi ? 'Phát hành hóa đơn' : 'Issue Invoice'}</Button>
          </>
        }
      >
        <form id="invoice-form" onSubmit={handleSaveInvoice} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <InputField
              label={isVi ? 'Tên khách hàng / Nhà cung cấp *' : 'Party Name *'}
              value={partyName}
              onChange={(e) => {
                setPartyName(e.target.value);
                if (invError) setInvError('');
              }}
              placeholder="Công ty CP..."
              error={invError}
            />
            <InputField
              label="Email"
              type="email"
              value={partyEmail}
              onChange={(e) => setPartyEmail(e.target.value)}
              placeholder="ketoan@partner.vn"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <InputField label={isVi ? 'Ngày phát hành' : 'Issue Date'} type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
            <InputField label={isVi ? 'Hạn thanh toán' : 'Due Date'} type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            <InputField label={isVi ? 'Chiết khấu' : 'Discount'} type="number" value={discount} onChange={(e) => setDiscount(e.target.value)} />
          </div>

          <div className="space-y-2">
            <p className="text-xs font-medium text-neutral-700 dark:text-neutral-300">
              {isVi ? 'Chi tiết hàng hóa / dịch vụ' : 'Line Items'}
            </p>
            {lines.map((l, idx) => (
              <div key={l.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center">
                <input
                  type="text"
                  aria-label={`Line description ${idx + 1}`}
                  value={l.description}
                  onChange={(e) => setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, description: e.target.value } : x)))}
                  placeholder={isVi ? 'Mô tả dịch vụ...' : 'Description...'}
                  className="sm:col-span-5 min-h-[38px] px-2.5 text-xs rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212]"
                />
                <input
                  type="number"
                  aria-label={`Line quantity ${idx + 1}`}
                  value={l.quantity}
                  onChange={(e) => setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, quantity: Number(e.target.value) || 1 } : x)))}
                  className="sm:col-span-2 min-h-[38px] px-2.5 text-xs font-mono rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212]"
                />
                <input
                  type="number"
                  aria-label={`Line unit price ${idx + 1}`}
                  value={l.unitPrice}
                  onChange={(e) => setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, unitPrice: Number(e.target.value) || 0 } : x)))}
                  className="sm:col-span-3 min-h-[38px] px-2.5 text-xs font-mono rounded-lg border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212]"
                />
                <div className="sm:col-span-2 flex items-center justify-between gap-1">
                  <DropdownSelect
                    size="sm"
                    ariaLabel={`VAT rate line ${idx + 1}`}
                    value={String(l.taxRatePct)}
                    onChange={(val) =>
                      setLines((prev) => prev.map((x, i) => (i === idx ? { ...x, taxRatePct: Number(val) } : x)))
                    }
                    options={[
                      { value: '0', label: 'VAT 0%' },
                      { value: '5', label: 'VAT 5%' },
                      { value: '8', label: 'VAT 8%' },
                      { value: '10', label: 'VAT 10%' },
                    ]}
                  />
                  {lines.length > 1 && (
                    <button
                      type="button"
                      aria-label={isVi ? 'Xóa dòng' : 'Remove line'}
                      onClick={() => setLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1 text-neutral-400 hover:text-red-500 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>
            ))}
            <Button
              variant="ghost"
              size="sm"
              onClick={() =>
                setLines((prev) => [
                  ...prev,
                  { id: `il-${Date.now()}`, description: '', quantity: 1, unitPrice: 5_000_000, taxRatePct: 10 },
                ])
              }
            >
              + {isVi ? 'Thêm dòng' : 'Add line item'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
