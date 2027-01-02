import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Database,
  Download,
  Megaphone,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import type { Language } from '../../types/finance';
import {
  RAW_SCHEMA_SQL,
  checkDatabaseHealth,
  createCloudAnnouncement,
  deleteCloudAnnouncement,
  fetchAdminOverviewData,
  isSupabaseConfigured,
  supabaseConfigStatus,
  updateProfileByAdmin,
  type CloudAnnouncementRow,
  type CloudAuditRow,
  type CloudProfileRow,
  type TableHealthStatus,
} from '../../lib/supabase';
import { formatCsvWithBom } from '../../utils/accounting';
import { Button, Card, InputField, SegmentedTabs, SelectField } from '../ui/Primitives';

interface AdminConsoleViewProps {
  language: Language;
  currentUserId: string;
  currentUserEmail: string;
  currentUserName: string;
  localAccountsCount: number;
  localAuditLogs: { id: string; timestamp: string; actorName: string; action: string; details: string }[];
  onSyncFromDatabase: () => Promise<void>;
  onAnnouncementsUpdated: (list: CloudAnnouncementRow[]) => void;
  onNotify: (message: string, tone?: 'success' | 'info' | 'error') => void;
  onBackToSettings?: () => void;
}

export const AdminConsoleView: React.FC<AdminConsoleViewProps> = ({
  language,
  currentUserId,
  currentUserEmail,
  currentUserName,
  localAccountsCount,
  localAuditLogs,
  onSyncFromDatabase,
  onAnnouncementsUpdated,
  onNotify,
  onBackToSettings,
}) => {
  const isVi = language === 'vi';
  const [activeTab, setActiveTab] = useState<'database' | 'users' | 'announcements' | 'audit'>('database');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [tables, setTables] = useState<TableHealthStatus[]>([]);
  const [profiles, setProfiles] = useState<CloudProfileRow[]>([]);
  const [auditLogs, setAuditLogs] = useState<CloudAuditRow[]>([]);
  const [announcements, setAnnouncements] = useState<CloudAnnouncementRow[]>([]);
  const [txCount, setTxCount] = useState(0);
  const [searchUser, setSearchUser] = useState('');
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annTone, setAnnTone] = useState<'info' | 'success' | 'warning'>('info');
  const [adminError, setAdminError] = useState('');

  const loadAll = useCallback(async () => {
    setLoading(true);
    setAdminError('');
    try {
      const health = await checkDatabaseHealth();
      setTables(health);
      if (isSupabaseConfigured) {
        const overview = await fetchAdminOverviewData();
        setProfiles(overview.profiles);
        setAuditLogs(overview.auditLogs);
        setAnnouncements(overview.announcements);
        setTxCount(overview.transactionCount);
        onAnnouncementsUpdated(overview.announcements);
        if (overview.error) {
          setAdminError(overview.error);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [onAnnouncementsUpdated]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const filteredProfiles = useMemo(() => {
    const q = searchUser.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) => p.email.toLowerCase().includes(q) || p.full_name.toLowerCase().includes(q)
    );
  }, [profiles, searchUser]);

  const handleCopySql = async () => {
    try {
      await navigator.clipboard.writeText(RAW_SCHEMA_SQL);
      onNotify(
        isVi
          ? 'Đã sao chép toàn bộ schema.sql! Dán vào Supabase → SQL Editor → Run.'
          : 'Copied schema.sql to clipboard!',
        'success'
      );
    } catch {
      onNotify(isVi ? 'Không thể sao chép tự động, vui lòng mở file supabase/schema.sql.' : 'Could not copy automatically.', 'error');
    }
  };

  const handleToggleRole = async (profile: CloudProfileRow) => {
    const nextRole = profile.role === 'admin' ? 'user' : 'admin';
    const res = await updateProfileByAdmin(profile.user_id, { role: nextRole });
    if (!res.ok) {
      onNotify(res.error || (isVi ? 'Không thể cập nhật quyền.' : 'Could not update role.'), 'error');
      return;
    }
    setProfiles((prev) =>
      prev.map((p) => (p.user_id === profile.user_id ? { ...p, role: nextRole } : p))
    );
    onNotify(
      isVi ? `Đã đổi quyền ${profile.email} thành ${nextRole.toUpperCase()}.` : 'Role updated.',
      'success'
    );
  };

  const handleToggleActive = async (profile: CloudProfileRow) => {
    if (profile.user_id === currentUserId) {
      onNotify(isVi ? 'Không thể tự khóa tài khoản Admin đang đăng nhập.' : 'Cannot disable yourself.', 'error');
      return;
    }
    const nextActive = !profile.is_active;
    const res = await updateProfileByAdmin(profile.user_id, { is_active: nextActive });
    if (!res.ok) {
      onNotify(res.error || (isVi ? 'Không thể cập nhật trạng thái.' : 'Update failed.'), 'error');
      return;
    }
    setProfiles((prev) =>
      prev.map((p) => (p.user_id === profile.user_id ? { ...p, is_active: nextActive } : p))
    );
    onNotify(
      isVi
        ? `${nextActive ? 'Đã mở khóa' : 'Đã tạm khóa'} tài khoản ${profile.email}.`
        : 'Account status updated.',
      'success'
    );
  };

  const handlePublishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) {
      onNotify(isVi ? 'Vui lòng nhập đầy đủ tiêu đề và nội dung.' : 'Title and message required.', 'error');
      return;
    }
    if (!isSupabaseConfigured) {
      onNotify(isVi ? 'Cần kết nối Supabase để phát thông báo toàn hệ thống.' : 'Supabase required.', 'info');
      return;
    }
    const res = await createCloudAnnouncement(annTitle, annMessage, annTone, currentUserId);
    if (!res.ok || !res.data) {
      onNotify(res.error || (isVi ? 'Không thể đăng thông báo.' : 'Publish failed.'), 'error');
      return;
    }
    const next = [res.data, ...announcements];
    setAnnouncements(next);
    onAnnouncementsUpdated(next);
    setAnnTitle('');
    setAnnMessage('');
    onNotify(isVi ? 'Đã gửi thông báo đến toàn bộ người dùng.' : 'Announcement published.', 'success');
  };

  const handleDeleteAnnouncement = async (id: string) => {
    const res = await deleteCloudAnnouncement(id);
    if (!res.ok) {
      onNotify(res.error || (isVi ? 'Không thể xóa thông báo.' : 'Delete failed.'), 'error');
      return;
    }
    const next = announcements.filter((a) => a.id !== id);
    setAnnouncements(next);
    onAnnouncementsUpdated(next);
    onNotify(isVi ? 'Đã xóa thông báo.' : 'Deleted.', 'info');
  };

  const healthyTables = tables.filter((t) => t.exists).length;

  return (
    <div className="space-y-5">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="space-y-1">
          {onBackToSettings && (
            <button
              type="button"
              onClick={onBackToSettings}
              className="inline-flex items-center gap-1 text-xs font-medium text-[var(--app-accent)] hover:underline cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              {isVi ? 'Cài đặt' : 'Settings'}
            </button>
          )}
          <h1 className="text-xl font-semibold tracking-tight text-neutral-950 dark:text-white">
            {isVi ? 'Trung tâm Quản trị (Admin)' : 'Admin Console'}
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {isVi
              ? `Quản trị bởi ${currentUserName} (${currentUserEmail}) · Kiểm tra bảng DB, phân quyền và thông báo.`
              : `Managed by ${currentUserName} (${currentUserEmail})`}
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            size="sm"
            loading={loading}
            icon={<RefreshCw className="w-3.5 h-3.5" />}
            onClick={() => void loadAll()}
          >
            {isVi ? 'Kiểm tra lại' : 'Refresh'}
          </Button>
          <Button
            variant="primary"
            size="sm"
            icon={<Copy className="w-3.5 h-3.5" />}
            onClick={() => void handleCopySql()}
          >
            {isVi ? 'Sao chép SQL' : 'Copy SQL'}
          </Button>
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card padding="sm">
          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
            <Database className="w-3.5 h-3.5" />
            {isVi ? 'Bảng Supabase hoạt động' : 'Active DB Tables'}
          </p>
          <p className="text-2xl font-semibold tabular-nums text-neutral-950 dark:text-white mt-1.5">
            {healthyTables}/{tables.length || 6}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5" />
            {isVi ? 'Người dùng' : 'Users'}
          </p>
          <p className="text-2xl font-semibold tabular-nums text-neutral-950 dark:text-white mt-1.5">
            {isSupabaseConfigured ? profiles.length : localAccountsCount}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5" />
            {isVi ? 'Giao dịch trên DB' : 'DB Transactions'}
          </p>
          <p className="text-2xl font-semibold tabular-nums text-neutral-950 dark:text-white mt-1.5">
            {txCount}
          </p>
        </Card>
        <Card padding="sm">
          <p className="text-[11px] font-medium text-neutral-500 dark:text-neutral-400 flex items-center gap-1.5">
            <Megaphone className="w-3.5 h-3.5" />
            {isVi ? 'Thông báo đang mở' : 'Announcements'}
          </p>
          <p className="text-2xl font-semibold tabular-nums text-neutral-950 dark:text-white mt-1.5">
            {announcements.length}
          </p>
        </Card>
      </div>

      {/* Tabs */}
      <SegmentedTabs
        activeId={activeTab}
        onChange={(id) => setActiveTab(id as typeof activeTab)}
        tabs={[
          { id: 'database', label: isVi ? 'Database & Đồng bộ' : 'Database & Sync', count: healthyTables },
          { id: 'users', label: isVi ? 'Người dùng' : 'Users', count: isSupabaseConfigured ? profiles.length : localAccountsCount },
          { id: 'announcements', label: isVi ? 'Thông báo' : 'Announcements', count: announcements.length },
          { id: 'audit', label: isVi ? 'Nhật ký bảo mật' : 'Audit Logs' },
        ]}
      />

      {adminError && (
        <div className="p-3.5 rounded-xl border border-amber-300/70 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/30 text-xs text-amber-800 dark:text-amber-200 leading-relaxed">
          {adminError}
        </div>
      )}

      {/* TAB 1: DATABASE HEALTH */}
      {activeTab === 'database' && (
        <div className="space-y-3">
          <div
            className={`rounded-xl px-4 py-3 text-xs leading-relaxed border flex flex-col sm:flex-row sm:items-center justify-between gap-2 ${
              supabaseConfigStatus.configured
                ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-200/80 dark:border-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                : 'bg-amber-50/80 dark:bg-amber-950/25 border-amber-200/80 dark:border-amber-900/60 text-amber-900 dark:text-amber-200'
            }`}
          >
            <div>
              <p className="font-semibold">
                {supabaseConfigStatus.configured
                  ? isVi
                    ? `Đã kết nối Supabase: ${supabaseConfigStatus.host}`
                    : `Connected to Supabase: ${supabaseConfigStatus.host}`
                  : isVi
                  ? 'Chế độ cục bộ (chưa kết nối Supabase)'
                  : 'Browser-only mode (Supabase not connected)'}
              </p>
              <p className="mt-0.5 opacity-90">
                {isVi ? supabaseConfigStatus.messageVi : supabaseConfigStatus.messageEn}
              </p>
            </div>
            <span className="font-mono text-[11px] shrink-0 opacity-80">
              {supabaseConfigStatus.mode.toUpperCase()} · {supabaseConfigStatus.reason}
            </span>
          </div>

        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
                {isVi ? 'Trạng thái bảng Supabase' : 'Supabase Table Health'}
              </h2>
              <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
                {isVi
                  ? 'Nếu vừa làm sạch DB và tạo bảng mới chưa hiện, bấm "Sao chép SQL" → chạy trong SQL Editor → bấm "Đồng bộ từ DB".'
                  : 'Re-run schema.sql in SQL Editor if any table is missing, then sync.'}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              loading={syncing}
              icon={<RefreshCw className="w-3.5 h-3.5" />}
              onClick={async () => {
                setSyncing(true);
                await onSyncFromDatabase();
                await loadAll();
                setSyncing(false);
              }}
            >
              {isVi ? 'Đồng bộ từ DB' : 'Sync from DB'}
            </Button>
          </div>
          <div className="overflow-x-auto ios-scroll">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--app-bg)] dark:bg-[#050505] border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-5 font-medium">{isVi ? 'Tên bảng' : 'Table Name'}</th>
                  <th className="py-3 px-4 font-medium">{isVi ? 'Trạng thái' : 'Status'}</th>
                  <th className="py-3 px-4 font-medium text-right">{isVi ? 'Số dòng' : 'Rows'}</th>
                  <th className="py-3 px-5 font-medium">{isVi ? 'Ghi chú' : 'Note'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200/70 dark:divide-neutral-800/80">
                {tables.map((t) => (
                  <tr key={t.name} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40">
                    <td className="py-3 px-5 font-mono font-medium text-neutral-950 dark:text-neutral-100">
                      public.{t.name}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {t.exists ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400 font-medium">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          {isVi ? 'Sẵn sàng' : 'Ready'}
                        </span>
                      ) : !supabaseConfigStatus.configured ? (
                        <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400 font-medium">
                          <Database className="w-3.5 h-3.5" />
                          {isVi ? 'Chưa kết nối' : 'Not connected'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-red-600 dark:text-red-400 font-medium">
                          <XCircle className="w-3.5 h-3.5" />
                          {isVi ? 'Chưa có / Cần SQL' : 'Missing'}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-neutral-700 dark:text-neutral-300">
                      {t.count}
                    </td>
                    <td className="py-3 px-5 text-neutral-500 dark:text-neutral-400 max-w-xs truncate">
                      {!supabaseConfigStatus.configured
                        ? isVi
                          ? 'Cần cấu hình biến môi trường khi build'
                          : 'Configure env vars at build time'
                        : t.error || (isVi ? 'Đang bảo vệ bằng phân quyền dòng (RLS)' : 'Protected by RLS')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
        </div>
      )}

      {/* TAB 2: USERS */}
      {activeTab === 'users' && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              {isVi ? 'Danh sách tài khoản & Phân quyền' : 'Users & Roles'}
            </h2>
            <div className="w-full sm:w-64">
              <InputField
                label={isVi ? 'Tìm theo email hoặc tên' : 'Search user'}
                value={searchUser}
                onChange={(e) => setSearchUser(e.target.value)}
                placeholder="name@gmail.com"
              />
            </div>
          </div>

          {!isSupabaseConfigured ? (
            <div className="p-6 text-xs text-neutral-500 dark:text-neutral-400">
              {isVi
                ? `Đang chạy chế độ trình duyệt (${localAccountsCount} tài khoản cục bộ). Kết nối Supabase để quản lý nhiều người dùng tập trung và phân quyền Admin/User.`
                : 'Connect Supabase to manage multi-user accounts and roles.'}
            </div>
          ) : (
            <div className="overflow-x-auto ios-scroll">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[var(--app-bg)] dark:bg-[#050505] border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                    <th className="py-3 px-5 font-medium">{isVi ? 'Người dùng' : 'User'}</th>
                    <th className="py-3 px-4 font-medium">{isVi ? 'Quyền' : 'Role'}</th>
                    <th className="py-3 px-4 font-medium">{isVi ? 'Trạng thái' : 'Status'}</th>
                    <th className="py-3 px-5 font-medium text-right">{isVi ? 'Thao tác' : 'Actions'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-neutral-200/70 dark:divide-neutral-800/80">
                  {filteredProfiles.map((p) => (
                    <tr key={p.user_id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40">
                      <td className="py-3 px-5">
                        <p className="font-semibold text-neutral-950 dark:text-white">{p.full_name}</p>
                        <p className="text-[11px] text-neutral-500 dark:text-neutral-400">{p.email}</p>
                      </td>
                      <td className="py-3 px-4 font-medium uppercase text-neutral-700 dark:text-neutral-300">
                        {p.role}
                      </td>
                      <td className="py-3 px-4">
                        <span
                          className={`font-medium ${
                            p.is_active
                              ? 'text-emerald-700 dark:text-emerald-400'
                              : 'text-red-600 dark:text-red-400'
                          }`}
                        >
                          {p.is_active ? (isVi ? 'Hoạt động' : 'Active') : isVi ? 'Tạm khóa' : 'Locked'}
                        </span>
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap space-x-2">
                        <Button variant="outline" size="sm" onClick={() => void handleToggleRole(p)}>
                          {p.role === 'admin' ? (isVi ? 'Hạ User' : 'Make User') : isVi ? 'Lên Admin' : 'Make Admin'}
                        </Button>
                        <Button
                          variant={p.is_active ? 'ghost' : 'outline'}
                          size="sm"
                          onClick={() => void handleToggleActive(p)}
                        >
                          {p.is_active ? (isVi ? 'Khóa' : 'Lock') : isVi ? 'Mở khóa' : 'Unlock'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {filteredProfiles.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-6 px-5 text-center text-neutral-500">
                        {isVi ? 'Chưa có người dùng phù hợp.' : 'No matching users.'}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      )}

      {/* TAB 3: ANNOUNCEMENTS */}
      {activeTab === 'announcements' && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
          <Card className="lg:col-span-2">
            <form onSubmit={handlePublishAnnouncement} className="space-y-4">
              <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
                {isVi ? 'Gửi thông báo mới' : 'New Announcement'}
              </h2>
              <InputField
                label={isVi ? 'Tiêu đề *' : 'Title *'}
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder={isVi ? 'VD: Bảo trì nâng cấp bảo mật tối nay' : 'System update'}
              />
              <div className="space-y-1.5">
                <label className="block text-xs font-medium text-neutral-700 dark:text-neutral-300">
                  {isVi ? 'Nội dung *' : 'Message *'}
                </label>
                <textarea
                  value={annMessage}
                  onChange={(e) => setAnnMessage(e.target.value)}
                  rows={4}
                  placeholder={isVi ? 'Nội dung hiển thị ở biểu tượng chuông của mọi người dùng...' : 'Broadcast message...'}
                  className="w-full p-3 rounded-xl border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212] text-[16px] sm:text-sm text-neutral-950 dark:text-neutral-100 focus:outline-none focus:ring-2 focus:ring-neutral-900 dark:focus:ring-white/60"
                />
              </div>
              <SelectField
                label={isVi ? 'Mức độ' : 'Tone'}
                value={annTone}
                onChange={(e) => setAnnTone(e.target.value as 'info' | 'success' | 'warning')}
                options={[
                  { value: 'info', label: isVi ? 'Thông tin chung' : 'Info' },
                  { value: 'success', label: isVi ? 'Cập nhật mới' : 'Success' },
                  { value: 'warning', label: isVi ? 'Cảnh báo / Bảo trì' : 'Warning' },
                ]}
              />
              <Button variant="primary" type="submit" className="w-full">
                {isVi ? 'Đăng thông báo' : 'Publish'}
              </Button>
            </form>
          </Card>

          <Card className="lg:col-span-3 space-y-3">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              {isVi ? 'Thông báo đã phát' : 'Published Announcements'}
            </h2>
            {announcements.length === 0 ? (
              <p className="text-xs text-neutral-500 py-6 text-center">
                {isVi ? 'Chưa có thông báo nào.' : 'No announcements yet.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {announcements.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-xl border border-neutral-200/80 dark:border-neutral-800 flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-neutral-950 dark:text-white">
                        {a.title}
                      </p>
                      <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-1 leading-relaxed">
                        {a.message}
                      </p>
                      <p className="text-[11px] font-mono text-neutral-400 mt-1.5">
                        {new Date(a.created_at).toLocaleString('vi-VN')}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void handleDeleteAnnouncement(a.id)}
                      aria-label={isVi ? 'Xóa thông báo' : 'Delete'}
                      className="p-2 rounded-lg text-neutral-400 hover:text-red-600 hover:bg-neutral-100 dark:hover:bg-neutral-900 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      )}

      {/* TAB 4: AUDIT LOGS */}
      {activeTab === 'audit' && (
        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-4 border-b border-neutral-200 dark:border-neutral-800 flex items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-neutral-950 dark:text-white">
              {isVi ? 'Nhật ký bảo mật hệ thống' : 'System Security Audit'}
            </h2>
            <Button
              variant="outline"
              size="sm"
              icon={<Download className="w-3.5 h-3.5" />}
              onClick={() => {
                const rows = isSupabaseConfigured
                  ? auditLogs.map((l) => [l.created_at, l.action, l.details, l.user_agent])
                  : localAuditLogs.map((l) => [l.timestamp, l.action, l.details, l.actorName]);
                const csv = formatCsvWithBom([['Time', 'Action', 'Details', 'Device/Actor'], ...rows]);
                const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.href = url;
                link.download = 'admin-security-audit.csv';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
                URL.revokeObjectURL(url);
              }}
            >
              {isVi ? 'Xuất CSV' : 'Export CSV'}
            </Button>
          </div>
          <div className="overflow-x-auto ios-scroll">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-[var(--app-bg)] dark:bg-[#050505] border-b border-neutral-200 dark:border-neutral-800 text-neutral-500 dark:text-neutral-400">
                  <th className="py-3 px-5 font-medium">{isVi ? 'Thời gian' : 'Time'}</th>
                  <th className="py-3 px-4 font-medium">{isVi ? 'Hành động' : 'Action'}</th>
                  <th className="py-3 px-5 font-medium">{isVi ? 'Chi tiết' : 'Details'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200/70 dark:divide-neutral-800/80">
                {(isSupabaseConfigured ? auditLogs : localAuditLogs.slice(0, 50)).map((entry) => {
                  const ts = 'created_at' in entry ? entry.created_at : entry.timestamp;
                  const parsedDate = new Date(ts);
                  const displayTs = Number.isNaN(parsedDate.getTime())
                    ? ts
                    : parsedDate.toLocaleString('vi-VN');
                  return (
                    <tr key={entry.id} className="hover:bg-neutral-50/70 dark:hover:bg-neutral-900/40">
                      <td className="py-3 px-5 font-mono text-neutral-500 whitespace-nowrap">
                        {displayTs}
                      </td>
                      <td className="py-3 px-4 font-semibold text-neutral-950 dark:text-white whitespace-nowrap">
                        {entry.action}
                      </td>
                      <td className="py-3 px-5 text-neutral-600 dark:text-neutral-300">
                        {entry.details}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
};
