import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileText,
  MessageSquareWarning,
  Search,
  ShieldAlert,
  Trash2,
  UserPlus,
  XCircle,
} from 'lucide-react';
import type {
  AuditLogEntry,
  Language,
  TeamMember,
  TeamRole,
  WorkspaceData,
} from '../../types/finance';
import { formatCurrency } from '../../utils/accounting';
import { Button, Card, ConfirmDialog, DropdownSelect, InputField, Modal, SelectField, StatusLabel } from '../ui/Primitives';
import { EmptyState } from '../ui/StateViews';

interface GovernanceViewProps {
  section: 'approvals' | 'team' | 'documents' | 'audit';
  workspace: WorkspaceData;
  auditLogs: AuditLogEntry[];
  language: Language;
  numberFormat: 'vi-VN' | 'en-US';
  onActApproval: (approvalId: string, decision: 'approved' | 'rejected' | 'changes_requested', comment: string) => void;
  onInviteMember: (member: Omit<TeamMember, 'id' | 'avatarInitials' | 'lastActiveAt'>) => void;
  onChangeRole: (memberId: string, role: TeamRole) => void;
  onActivateMember?: (memberId: string) => void;
  onRemoveMember?: (memberId: string) => void;
  onUploadSampleDoc: (name: string) => void;
  onExportAuditCsv: () => void;
}

const ROLE_PERMISSIONS: { role: TeamRole; labelVi: string; labelEn: string; caps: [boolean, boolean, boolean, boolean, boolean] }[] = [
  { role: 'owner', labelVi: 'Chủ sở hữu (Owner)', labelEn: 'Owner', caps: [true, true, true, true, true] },
  { role: 'admin', labelVi: 'Quản trị viên (Admin)', labelEn: 'Administrator', caps: [true, true, true, true, false] },
  { role: 'accountant', labelVi: 'Kế toán (Accountant)', labelEn: 'Accountant', caps: [true, true, false, false, false] },
  { role: 'approver', labelVi: 'Người phê duyệt (Approver)', labelEn: 'Approver', caps: [true, false, true, false, false] },
  { role: 'employee', labelVi: 'Nhân viên (Employee)', labelEn: 'Employee', caps: [true, false, false, false, false] },
  { role: 'auditor', labelVi: 'Kiểm toán viên (Auditor)', labelEn: 'Auditor', caps: [true, false, false, false, false] },
  { role: 'viewer', labelVi: 'Người xem (Viewer)', labelEn: 'Viewer', caps: [true, false, false, false, false] },
];

export const GovernanceView: React.FC<GovernanceViewProps> = ({
  section,
  workspace,
  auditLogs,
  language,
  numberFormat,
  onActApproval,
  onInviteMember,
  onChangeRole,
  onActivateMember,
  onRemoveMember,
  onUploadSampleDoc,
  onExportAuditCsv,
}) => {
  const isVi = language === 'vi';
  const [approvalNote, setApprovalNote] = useState('');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<TeamRole>('accountant');
  const [inviteDept, setInviteDept] = useState('Tài chính - Kế toán');
  const [inviteError, setInviteError] = useState('');
  const [roleConfirm, setRoleConfirm] = useState<{ memberId: string; memberName: string; newRole: TeamRole } | null>(null);
  const [removeConfirm, setRemoveConfirm] = useState<TeamMember | null>(null);
  const [auditSearch, setAuditSearch] = useState('');
  const [selectedAudit, setSelectedAudit] = useState<AuditLogEntry | null>(null);
  const [docName, setDocName] = useState('');
  const [docError, setDocError] = useState('');

  const filteredAudit = useMemo(() => {
    if (!auditSearch.trim()) return auditLogs;
    const q = auditSearch.toLowerCase();
    return auditLogs.filter(
      (a) =>
        a.actor.toLowerCase().includes(q) ||
        a.action.toLowerCase().includes(q) ||
        a.resource.toLowerCase().includes(q) ||
        a.details.toLowerCase().includes(q)
    );
  }, [auditLogs, auditSearch]);

  const handleInvite = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteName.trim() || !inviteEmail.trim() || !inviteEmail.includes('@')) {
      setInviteError(isVi ? 'Vui lòng nhập họ tên và địa chỉ email hợp lệ.' : 'Valid full name and email are required.');
      return;
    }
    setInviteError('');
    onInviteMember({
      name: inviteName.trim(),
      email: inviteEmail.trim(),
      title: inviteRole === 'accountant' ? 'Kế toán viên' : 'Thành viên nhóm',
      role: inviteRole,
      department: inviteDept,
      status: 'pending',
    });
    setInviteOpen(false);
    setInviteName('');
    setInviteEmail('');
  };

  if (section === 'approvals') {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900 dark:text-white">
            {isVi ? 'Quy trình Phê duyệt Chi tiêu & Ngân sách' : 'Approval Workflows'}
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {isVi
              ? 'Kiểm soát phê duyệt đa cấp trước khi giải ngân hoặc ghi sổ kế toán'
              : 'Multi-step approval routing with audit trail before disbursement'}
          </p>
        </div>

        {/* Approval Rules & Escalation Policy Summary */}
        <Card className="bg-neutral-50/70 dark:bg-[#121212]">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-3">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-neutral-900 dark:text-white" />
              <h2 className="text-xs font-semibold text-neutral-900 dark:text-white">
                {isVi ? 'Chính sách Hạn mức & Phê duyệt Đa cấp' : 'Approval Rules & Escalation Matrix'}
              </h2>
            </div>
            <span className="text-[11px] text-neutral-500 dark:text-neutral-400">
              {isVi ? 'Áp dụng cho chứng từ chi & đề xuất mua sắm' : 'Applies to expenses & purchase requests'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212]">
              <p className="font-mono font-semibold text-neutral-900 dark:text-white">&lt; 10.000.000 ₫</p>
              <p className="text-neutral-500 dark:text-neutral-400 mt-0.5">
                {isVi ? '1 cấp: Trưởng bộ phận / Quản lý trực tiếp' : '1-step: Department Manager'}
              </p>
            </div>
            <div className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212]">
              <p className="font-mono font-semibold text-neutral-900 dark:text-white">10M – 50.000.000 ₫</p>
              <p className="text-neutral-500 dark:text-neutral-400 mt-0.5">
                {isVi ? '2 cấp: Kế toán trưởng + Trưởng bộ phận' : '2-step: Dept Manager + Finance Lead'}
              </p>
            </div>
            <div className="p-2.5 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-white dark:bg-[#121212]">
              <p className="font-mono font-semibold text-neutral-900 dark:text-white">&gt; 50.000.000 ₫</p>
              <p className="text-neutral-500 dark:text-neutral-400 mt-0.5">
                {isVi ? '3 cấp: Bắt buộc Giám đốc / Chủ sở hữu' : '3-step: Requires CFO / Owner'}
              </p>
            </div>
          </div>
        </Card>

        {workspace.approvals.length === 0 ? (
          <EmptyState
            title={isVi ? 'Không có yêu cầu phê duyệt nào' : 'No approval requests'}
            description={
              isVi
                ? 'Chuyển sang không gian Doanh nghiệp để xem quy trình duyệt chi đa cấp.'
                : 'Switch to the Business workspace to review multi-step expense approvals.'
            }
          />
        ) : (
          <div className="space-y-4">
            {workspace.approvals.map((apr) => (
              <Card key={apr.id} className="space-y-4">
                <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-500 dark:text-neutral-400">
                      <span className="font-mono font-semibold text-neutral-800 dark:text-neutral-200">{apr.referenceCode}</span>
                      <span>·</span>
                      <span>{apr.requesterName} ({apr.requesterDepartment})</span>
                      <span>·</span>
                      <span>{apr.submittedAt}</span>
                    </div>
                    <h2 className="text-base font-semibold text-neutral-900 dark:text-white">{apr.title}</h2>
                    <p className="text-xs text-neutral-600 dark:text-neutral-300">{apr.purpose}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {isVi ? 'Tài khoản chi:' : 'Account:'} {apr.accountName} · {apr.category}
                      {apr.attachmentName ? ` · 📎 ${apr.attachmentName}` : ''}
                    </p>
                  </div>

                  <div className="lg:text-right shrink-0 space-y-1">
                    <p className="text-xl font-semibold font-mono tabular-nums text-neutral-900 dark:text-white">
                      {formatCurrency(apr.amount, workspace.currency, numberFormat)}
                    </p>
                    <div className="flex lg:justify-end">
                      <StatusLabel
                        tone={
                          apr.status === 'approved'
                            ? 'success'
                            : apr.status === 'rejected'
                            ? 'danger'
                            : 'warning'
                        }
                        label={
                          apr.status === 'approved'
                            ? isVi
                              ? 'Đã phê duyệt'
                              : 'Approved'
                            : apr.status === 'rejected'
                            ? isVi
                              ? 'Đã từ chối'
                              : 'Rejected'
                            : apr.status === 'changes_requested'
                            ? isVi
                              ? 'Yêu cầu bổ sung'
                              : 'Changes Requested'
                            : isVi
                            ? 'Chờ phê duyệt'
                            : 'Pending Approval'
                        }
                      />
                    </div>
                  </div>
                </div>

                {/* Multi-step Timeline */}
                <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 space-y-2">
                  <p className="text-xs font-semibold text-neutral-700 dark:text-neutral-300">
                    {isVi ? 'Tiến trình phê duyệt đa cấp' : 'Approval Timeline'}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {apr.steps.map((st) => (
                      <div key={st.stepNumber} className="p-3 rounded-lg border border-neutral-200 dark:border-neutral-800 bg-neutral-50/70 dark:bg-[#121212] text-xs">
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-neutral-900 dark:text-white">
                            {isVi ? `Bước ${st.stepNumber}:` : `Step ${st.stepNumber}:`} {st.approverName}
                          </span>
                          <StatusLabel
                            tone={
                              st.status === 'approved'
                                ? 'success'
                                : st.status === 'rejected'
                                ? 'danger'
                                : 'warning'
                            }
                            label={
                              st.status === 'approved'
                                ? isVi
                                  ? 'Đã duyệt'
                                  : 'Approved'
                                : st.status === 'rejected'
                                ? isVi
                                  ? 'Từ chối'
                                  : 'Rejected'
                                : isVi
                                ? 'Đang chờ'
                                : 'Pending'
                            }
                          />
                        </div>
                        {st.comment && <p className="text-neutral-500 dark:text-neutral-400 mt-1">{st.comment}</p>}
                      </div>
                    ))}
                  </div>
                </div>

                {apr.status === 'pending' && (
                  <div className="pt-3 border-t border-neutral-100 dark:border-neutral-800 flex flex-col sm:flex-row sm:items-center gap-3">
                    <input
                      type="text"
                      value={approvalNote}
                      onChange={(e) => setApprovalNote(e.target.value)}
                      placeholder={isVi ? 'Ghi chú phê duyệt hoặc lý do từ chối...' : 'Optional approval note...'}
                      aria-label={isVi ? 'Ghi chú phê duyệt' : 'Approval note'}
                      className="flex-1 h-9 px-3 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212]"
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        variant="success"
                        size="sm"
                        icon={<CheckCircle2 className="w-3.5 h-3.5" />}
                        onClick={() => {
                          onActApproval(apr.id, 'approved', approvalNote || 'Phê duyệt chi');
                          setApprovalNote('');
                        }}
                      >
                        {isVi ? 'Phê duyệt' : 'Approve'}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        icon={<MessageSquareWarning className="w-3.5 h-3.5" />}
                        onClick={() => {
                          onActApproval(apr.id, 'changes_requested', approvalNote || 'Cần bổ sung chứng từ');
                          setApprovalNote('');
                        }}
                      >
                        {isVi ? 'Yêu cầu sửa' : 'Request Changes'}
                      </Button>
                      <Button
                        variant="danger"
                        size="sm"
                        icon={<XCircle className="w-3.5 h-3.5" />}
                        onClick={() => {
                          onActApproval(apr.id, 'rejected', approvalNote || 'Không phê duyệt');
                          setApprovalNote('');
                        }}
                      >
                        {isVi ? 'Từ chối' : 'Reject'}
                      </Button>
                    </div>
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (section === 'team') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-neutral-900 dark:text-white">
              {isVi ? 'Quản lý Nhân sự & Phân quyền (RBAC)' : 'Team & Role-Based Permissions'}
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {isVi
                ? 'Phân tách rõ quyền hạn của Chủ sở hữu, Quản trị, Kế toán, Người duyệt và Kiểm toán viên'
                : 'Granular access control across Owner, Admin, Accountant, Approver, Employee, Auditor, and Viewer'}
            </p>
          </div>
          <Button
            variant="primary"
            size="sm"
            icon={<UserPlus className="w-4 h-4" />}
            onClick={() => {
              setInviteError('');
              setInviteOpen(true);
            }}
          >
            {isVi ? 'Mời thành viên' : 'Invite Member'}
          </Button>
        </div>

        <Card padding="none" className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-500">
                  <th className="py-3 px-4">{isVi ? 'Thành viên' : 'Member'}</th>
                  <th className="py-3 px-4">{isVi ? 'Phòng ban & Chức danh' : 'Department & Title'}</th>
                  <th className="py-3 px-4">{isVi ? 'Vai trò phân quyền' : 'Role'}</th>
                  <th className="py-3 px-4">{isVi ? 'Trạng thái' : 'Status'}</th>
                  <th className="py-3 px-4">{isVi ? 'Hoạt động gần nhất' : 'Last Active'}</th>
                  <th className="py-3 px-4 text-right">{isVi ? 'Quản trị' : 'Actions'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {workspace.team.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-full bg-neutral-950 text-white dark:bg-white dark:text-black flex items-center justify-center text-xs font-semibold shrink-0">
                          {m.avatarInitials}
                        </div>
                        <div>
                          <p className="font-medium text-neutral-900 dark:text-white">{m.name}</p>
                          <p className="text-neutral-500 dark:text-neutral-400">{m.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4 text-neutral-700 dark:text-neutral-300">
                      {m.title} · {m.department}
                    </td>
                    <td className="py-3 px-4">
                      <DropdownSelect
                        size="sm"
                        value={m.role}
                        ariaLabel={`Change role for ${m.name}`}
                        onChange={(val) =>
                          setRoleConfirm({
                            memberId: m.id,
                            memberName: m.name,
                            newRole: val as TeamRole,
                          })
                        }
                        options={ROLE_PERMISSIONS.map((rp) => ({
                          value: rp.role,
                          label: isVi ? rp.labelVi : rp.labelEn,
                        }))}
                      />
                    </td>
                    <td className="py-3 px-4">
                      <StatusLabel
                        tone={m.status === 'active' ? 'success' : 'warning'}
                        label={m.status === 'active' ? (isVi ? 'Đang hoạt động' : 'Active') : isVi ? 'Chờ xác nhận' : 'Pending Invite'}
                      />
                    </td>
                    <td className="py-3 px-4 font-mono text-neutral-500">{m.lastActiveAt}</td>
                    <td className="py-3 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        {m.status === 'pending' && onActivateMember && (
                          <Button variant="outline" size="sm" onClick={() => onActivateMember(m.id)}>
                            {isVi ? 'Kích hoạt' : 'Activate'}
                          </Button>
                        )}
                        {m.role !== 'owner' && onRemoveMember && (
                          <button
                            type="button"
                            aria-label={isVi ? `Xóa ${m.name}` : `Remove ${m.name}`}
                            onClick={() => setRemoveConfirm(m)}
                            className="p-1.5 text-neutral-400 hover:text-[#DC2626] cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* RBAC Permission Matrix */}
        <Card padding="none" className="overflow-hidden">
          <div className="px-5 py-3.5 border-b border-neutral-200 dark:border-neutral-800">
            <h2 className="text-sm font-semibold text-neutral-900 dark:text-white">
              {isVi ? 'Ma trận Phân quyền Chi tiết (Permission Matrix)' : 'Role Permission Matrix'}
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-500">
                  <th className="py-2.5 px-4">{isVi ? 'Vai trò' : 'Role'}</th>
                  <th className="py-2.5 px-4 text-center">{isVi ? 'Xem báo cáo' : 'View Reports'}</th>
                  <th className="py-2.5 px-4 text-center">{isVi ? 'Ghi sổ kế toán' : 'Post Journals'}</th>
                  <th className="py-2.5 px-4 text-center">{isVi ? 'Phê duyệt chi' : 'Approve Spend'}</th>
                  <th className="py-2.5 px-4 text-center">{isVi ? 'Quản lý nhân sự' : 'Manage Team'}</th>
                  <th className="py-2.5 px-4 text-center">{isVi ? 'Xóa không gian' : 'Delete Workspace'}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
                {ROLE_PERMISSIONS.map((rp) => (
                  <tr key={rp.role}>
                    <td className="py-2.5 px-4 font-medium text-neutral-900 dark:text-white">
                      {isVi ? rp.labelVi : rp.labelEn}
                    </td>
                    {rp.caps.map((ok, i) => (
                      <td key={i} className="py-2.5 px-4 text-center">
                        {ok ? (
                          <span className="text-[#16A34A] dark:text-emerald-400 font-semibold">✓</span>
                        ) : (
                          <span className="text-neutral-300 dark:text-neutral-700">—</span>
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        {/* Invite Modal */}
        <Modal
          open={inviteOpen}
          onClose={() => setInviteOpen(false)}
          title={isVi ? 'Mời thành viên vào Không gian làm việc' : 'Invite Team Member'}
          size="sm"
          footer={
            <>
              <Button variant="outline" onClick={() => setInviteOpen(false)}>{isVi ? 'Hủy' : 'Cancel'}</Button>
              <Button variant="primary" type="submit" form="invite-form">{isVi ? 'Gửi lời mời' : 'Send Invite'}</Button>
            </>
          }
        >
          <form id="invite-form" onSubmit={handleInvite} className="space-y-4">
            <InputField
              label={isVi ? 'Họ và tên *' : 'Full Name *'}
              value={inviteName}
              onChange={(e) => {
                setInviteName(e.target.value);
                if (inviteError) setInviteError('');
              }}
              error={inviteError}
            />
            <InputField
              label="Email *"
              type="email"
              value={inviteEmail}
              onChange={(e) => {
                setInviteEmail(e.target.value);
                if (inviteError) setInviteError('');
              }}
              placeholder="ten@congty.vn"
            />
            <SelectField
              label={isVi ? 'Vai trò' : 'Assigned Role'}
              value={inviteRole}
              onChange={(e) => setInviteRole(e.target.value as TeamRole)}
              options={ROLE_PERMISSIONS.map((r) => ({ value: r.role, label: isVi ? r.labelVi : r.labelEn }))}
            />
            <InputField label={isVi ? 'Phòng ban' : 'Department'} value={inviteDept} onChange={(e) => setInviteDept(e.target.value)} />
          </form>
        </Modal>

        <ConfirmDialog
          open={Boolean(roleConfirm)}
          onClose={() => setRoleConfirm(null)}
          onConfirm={() => {
            if (roleConfirm) onChangeRole(roleConfirm.memberId, roleConfirm.newRole);
          }}
          title={isVi ? 'Xác nhận thay đổi quyền hạn nhạy cảm' : 'Confirm Permission Change'}
          description={
            roleConfirm
              ? isVi
                ? `Bạn có chắc muốn đổi vai trò của ${roleConfirm.memberName} sang "${roleConfirm.newRole}"? Thao tác này sẽ được ghi vào Nhật ký kiểm toán.`
                : `Confirm updating ${roleConfirm.memberName}'s role to ${roleConfirm.newRole}? This action is logged.`
              : ''
          }
          confirmLabel={isVi ? 'Xác nhận đổi quyền' : 'Update Role'}
        />

        <ConfirmDialog
          open={Boolean(removeConfirm)}
          onClose={() => setRemoveConfirm(null)}
          onConfirm={() => {
            if (removeConfirm && onRemoveMember) onRemoveMember(removeConfirm.id);
          }}
          title={isVi ? 'Xác nhận thu hồi quyền truy cập nhân sự' : 'Remove Team Member'}
          description={
            removeConfirm
              ? isVi
                ? `Thu hồi toàn bộ quyền truy cập của ${removeConfirm.name} (${removeConfirm.email}) khỏi không gian này?`
                : `Revoke workspace access for ${removeConfirm.name} (${removeConfirm.email})?`
              : ''
          }
          confirmLabel={isVi ? 'Thu hồi & Xóa' : 'Remove Member'}
          destructive
        />
      </div>
    );
  }

  if (section === 'documents') {
    return (
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold text-neutral-900 dark:text-white">
              {isVi ? 'Kho Chứng từ & Tài liệu Kế toán' : 'Financial Documents Vault'}
            </h1>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
              {isVi ? 'Lưu trữ hóa đơn gốc, hợp đồng, sao kê và báo cáo thuế' : 'Store receipts, invoices, bank statements, and tax filings'}
            </p>
          </div>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="text"
                value={docName}
                onChange={(e) => {
                  setDocName(e.target.value);
                  if (docError) setDocError('');
                }}
                aria-label={isVi ? 'Tên chứng từ mới' : 'Document filename'}
                placeholder={isVi ? 'Tên chứng từ mới...' : 'Document filename...'}
                className="h-9 px-3 text-xs rounded-xl border border-neutral-200 dark:border-neutral-700 bg-white dark:bg-[#121212]"
              />
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  if (!docName.trim()) {
                    setDocError(isVi ? 'Vui lòng nhập tên tệp chứng từ trước khi tải lên.' : 'Please enter a filename before uploading.');
                    return;
                  }
                  setDocError('');
                  onUploadSampleDoc(docName.trim());
                  setDocName('');
                }}
              >
                {isVi ? 'Lưu chứng từ' : 'Add Document'}
              </Button>
            </div>
            {docError && (
              <p className="text-xs text-[#DC2626]" role="alert">
                {docError}
              </p>
            )}
          </div>
        </div>

        <Card padding="none" className="overflow-hidden">
          <div className="divide-y divide-neutral-100 dark:divide-neutral-800">
            {workspace.documents.map((doc) => (
              <div key={doc.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="flex items-center gap-3 min-w-0">
                  <FileText className="w-5 h-5 text-neutral-900 dark:text-white shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-neutral-900 dark:text-white truncate">{doc.name}</p>
                    <p className="text-xs text-neutral-500 dark:text-neutral-400">
                      {doc.uploadedAt} · {doc.uploadedBy} · {doc.sizeLabel}
                      {doc.linkedRef ? ` · Ref: ${doc.linkedRef}` : ''}
                    </p>
                  </div>
                </div>
                <StatusLabel tone="success" label={isVi ? 'Đã lưu trữ' : 'Archived'} />
              </div>
            ))}
          </div>
        </Card>
      </div>
    );
  }

  // Audit Logs (Read-Only)
  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-neutral-900 dark:text-white">
            {isVi ? 'Nhật ký Kiểm toán Hệ thống (Audit Log — Chỉ đọc)' : 'Enterprise Audit Logs (Read-Only)'}
          </h1>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mt-0.5">
            {isVi
              ? 'Ghi nhận bất biến mọi thao tác ghi sổ, khóa kỳ, phê duyệt và bảo mật'
              : 'Immutable record of posting, period closing, approvals, and security events'}
          </p>
        </div>
        <Button variant="outline" size="sm" icon={<Download className="w-4 h-4" />} onClick={onExportAuditCsv}>
          {isVi ? 'Xuất Nhật ký CSV' : 'Export Audit CSV'}
        </Button>
      </div>

      <Card padding="sm">
        <div className="relative max-w-md">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={auditSearch}
            onChange={(e) => setAuditSearch(e.target.value)}
            placeholder={isVi ? 'Lọc theo người thực hiện, hành động, mã tham chiếu...' : 'Filter by actor, action, resource...'}
            aria-label={isVi ? 'Lọc nhật ký kiểm toán' : 'Filter audit logs'}
            className="w-full h-9 pl-9 pr-3 text-xs sm:text-sm rounded-xl border border-neutral-200 dark:border-neutral-700 bg-neutral-50 dark:bg-[#121212]"
          />
        </div>
      </Card>

      <Card padding="none" className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-neutral-200 dark:border-neutral-800 bg-neutral-50 dark:bg-[#121212] text-neutral-500">
                <th className="py-3 px-4">{isVi ? 'Thời gian' : 'Timestamp'}</th>
                <th className="py-3 px-4">{isVi ? 'Người thực hiện' : 'Actor'}</th>
                <th className="py-3 px-4">{isVi ? 'Hành động' : 'Action'}</th>
                <th className="py-3 px-4">{isVi ? 'Tài nguyên & Chi tiết' : 'Resource & Details'}</th>
                <th className="py-3 px-4">{isVi ? 'Kết quả' : 'Result'}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-neutral-100 dark:divide-neutral-800">
              {filteredAudit.map((a) => (
                <tr
                  key={a.id}
                  onClick={() => setSelectedAudit(a)}
                  className="hover:bg-neutral-50/70 dark:hover:bg-neutral-800/40 cursor-pointer"
                >
                  <td className="py-3 px-4 font-mono whitespace-nowrap text-neutral-500">{a.timestamp}</td>
                  <td className="py-3 px-4 font-medium text-neutral-900 dark:text-white whitespace-nowrap">{a.actor}</td>
                  <td className="py-3 px-4 font-mono text-neutral-700 dark:text-neutral-300">{a.action}</td>
                  <td className="py-3 px-4">
                    <p className="font-medium text-neutral-900 dark:text-neutral-100">{a.resource}</p>
                    <p className="text-neutral-500 dark:text-neutral-400">{a.details}</p>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap">
                    <StatusLabel
                      tone={a.result === 'success' ? 'success' : a.result === 'blocked' ? 'danger' : 'warning'}
                      label={a.result === 'success' ? (isVi ? 'Thành công' : 'Success') : a.result === 'blocked' ? (isVi ? 'Bị chặn' : 'Blocked') : 'Warning'}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal
        open={Boolean(selectedAudit)}
        onClose={() => setSelectedAudit(null)}
        title={isVi ? 'Chi tiết Sự kiện Kiểm toán' : 'Audit Event Details'}
        size="sm"
        footer={<Button variant="primary" onClick={() => setSelectedAudit(null)}>{isVi ? 'Đóng' : 'Close'}</Button>}
      >
        {selectedAudit && (
          <div className="space-y-2.5 text-xs">
            <div className="flex justify-between py-1.5 border-b border-neutral-100 dark:border-neutral-800">
              <span className="text-neutral-500">{isVi ? 'Mã tham chiếu' : 'Reference'}</span>
              <span className="font-mono font-semibold text-neutral-900 dark:text-white">{selectedAudit.reference}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-neutral-100 dark:border-neutral-800">
              <span className="text-neutral-500">{isVi ? 'Thời gian' : 'Timestamp'}</span>
              <span className="font-mono">{selectedAudit.timestamp}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-neutral-100 dark:border-neutral-800">
              <span className="text-neutral-500">{isVi ? 'Người thực hiện' : 'Actor'}</span>
              <span className="font-medium">{selectedAudit.actor}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-neutral-100 dark:border-neutral-800">
              <span className="text-neutral-500">{isVi ? 'Không gian' : 'Workspace'}</span>
              <span className="font-medium">{selectedAudit.workspaceName}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-neutral-100 dark:border-neutral-800">
              <span className="text-neutral-500">{isVi ? 'Hành động' : 'Action'}</span>
              <span className="font-mono">{selectedAudit.action}</span>
            </div>
            <div className="flex justify-between py-1.5 border-b border-neutral-100 dark:border-neutral-800">
              <span className="text-neutral-500">{isVi ? 'Đối tượng' : 'Resource'}</span>
              <span className="font-medium">{selectedAudit.resource}</span>
            </div>
            <div className="pt-1">
              <p className="text-neutral-500 mb-1">{isVi ? 'Nội dung chi tiết' : 'Event Details'}</p>
              <p className="p-2.5 rounded-lg bg-neutral-50 dark:bg-[#121212] border border-neutral-200 dark:border-neutral-800 text-neutral-800 dark:text-neutral-200">
                {selectedAudit.details}
              </p>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};
