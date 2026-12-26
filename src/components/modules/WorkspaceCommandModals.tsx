import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import type { ActiveModule, CurrencyCode, Language, WorkspaceData, WorkspaceType } from '../../types/finance';
import { formatCurrency, SUPPORTED_CURRENCIES } from '../../utils/accounting';
import { Button, InputField, Modal, SelectField } from '../ui/Primitives';

export const CreateWorkspaceModal: React.FC<{
  open: boolean;
  language: Language;
  onClose: () => void;
  onCreate: (name: string, type: WorkspaceType, currency: CurrencyCode) => void;
}> = ({ open, language, onClose, onCreate }) => {
  const isVi = language === 'vi';
  const [name, setName] = useState('');
  const [type, setType] = useState<WorkspaceType>('business');
  const [currency, setCurrency] = useState<CurrencyCode>('VND');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError(isVi ? 'Vui lòng nhập tên không gian làm việc.' : 'Workspace name is required.');
      return;
    }
    onCreate(name.trim(), type, currency);
    setName('');
    setError('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isVi ? 'Tạo Không gian làm việc mới' : 'Create New Workspace'}
      subtitle={
        isVi
          ? 'Mỗi không gian lưu trữ dữ liệu tài chính và sổ kế toán hoàn toàn độc lập.'
          : 'Each workspace keeps isolated accounts, transactions, and ledgers.'
      }
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>{isVi ? 'Hủy' : 'Cancel'}</Button>
          <Button variant="primary" type="submit" form="ws-create-form">{isVi ? 'Tạo không gian' : 'Create'}</Button>
        </>
      }
    >
      <form id="ws-create-form" onSubmit={handleSubmit} className="space-y-4">
        <InputField
          label={isVi ? 'Tên không gian *' : 'Workspace Name *'}
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError('');
          }}
          placeholder={isVi ? 'VD: Công ty TNHH Thương mại B' : 'e.g. Acme Studio LLC'}
          error={error}
        />
        <SelectField
          label={isVi ? 'Loại không gian' : 'Workspace Type'}
          value={type}
          onChange={(e) => setType(e.target.value as WorkspaceType)}
          options={[
            { value: 'personal', label: isVi ? 'Cá nhân (Personal)' : 'Personal' },
            { value: 'family', label: isVi ? 'Gia đình (Family)' : 'Family' },
            { value: 'freelancer', label: 'Freelancer' },
            { value: 'business', label: isVi ? 'Doanh nghiệp (Business)' : 'Business' },
          ]}
        />
        <SelectField
          label={isVi ? 'Đơn vị tiền tệ' : 'Currency'}
          value={currency}
          onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
          options={SUPPORTED_CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
        />
      </form>
    </Modal>
  );
};

export const CommandSearchModal: React.FC<{
  open: boolean;
  language: Language;
  numberFormat?: 'vi-VN' | 'en-US';
  workspace: WorkspaceData;
  onClose: () => void;
  onNavigate: (mod: ActiveModule) => void;
}> = ({ open, language, numberFormat = 'vi-VN', workspace, onClose, onNavigate }) => {
  const isVi = language === 'vi';
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    const accountMatches = workspace.accounts
      .filter((a) => !q || a.name.toLowerCase().includes(q) || a.institution.toLowerCase().includes(q))
      .slice(0, 4)
      .map((a) => ({
        id: a.id,
        title: a.name,
        subtitle: `${a.institution} · ${formatCurrency(a.currentBalance, a.currency, numberFormat)}`,
        target: 'accounts' as ActiveModule,
      }));

    const txMatches = workspace.transactions
      .filter((t) => !q || t.description.toLowerCase().includes(q) || t.counterparty.toLowerCase().includes(q) || t.referenceNumber.toLowerCase().includes(q))
      .slice(0, 4)
      .map((t) => ({
        id: t.id,
        title: t.description,
        subtitle: `${t.date} · ${formatCurrency(t.amount, t.currency, numberFormat)}`,
        target: 'transactions' as ActiveModule,
      }));

    const invMatches = workspace.invoices
      .filter((inv) => !q || inv.invoiceNumber.toLowerCase().includes(q) || inv.partyName.toLowerCase().includes(q))
      .slice(0, 3)
      .map((inv) => ({
        id: inv.id,
        title: `${inv.invoiceNumber} — ${inv.partyName}`,
        subtitle: `${inv.issueDate} · ${inv.direction === 'receivable' ? 'AR' : 'AP'}`,
        target: 'invoices' as ActiveModule,
      }));

    return [...accountMatches, ...txMatches, ...invMatches];
  }, [query, workspace, numberFormat]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={isVi ? 'Tìm kiếm nhanh toàn không gian' : 'Global Workspace Search'}
      size="md"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={isVi ? 'Nhập tên tài khoản, giao dịch, hóa đơn, đối tác...' : 'Search accounts, transactions, invoices, parties...'}
            aria-label={isVi ? 'Tìm kiếm toàn không gian' : 'Global search input'}
            className="w-full min-h-[42px] pl-9 pr-3 text-sm rounded-lg border border-neutral-300 dark:border-neutral-700 bg-white dark:bg-[#121212]"
          />
        </div>
        <div className="divide-y divide-neutral-100 dark:divide-neutral-800 max-h-72 overflow-y-auto">
          {results.length === 0 ? (
            <p className="py-6 text-center text-xs text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Không tìm thấy kết quả phù hợp.' : 'No matching records found.'}
            </p>
          ) : (
            results.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => {
                  onNavigate(r.target);
                  onClose();
                }}
                className="w-full py-2.5 px-2 text-left hover:bg-neutral-50 dark:hover:bg-neutral-800/50 rounded-lg flex items-center justify-between gap-3 cursor-pointer"
              >
                <span className="text-sm font-medium text-neutral-900 dark:text-white truncate">{r.title}</span>
                <span className="text-xs text-neutral-500 font-mono shrink-0">{r.subtitle}</span>
              </button>
            ))
          )}
        </div>
      </div>
    </Modal>
  );
};
