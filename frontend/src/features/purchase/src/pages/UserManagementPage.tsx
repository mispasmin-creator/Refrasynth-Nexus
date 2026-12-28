import { closeOnBackdropClick } from '../utils/modal';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { PaginatedTable } from '../components/PaginatedTable';
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  X,
} from 'lucide-react';
import { UserRecord, SyncStatus } from '../types';
import { apiClient } from '../services/api';

const ROLE_OPTIONS = ['User', 'Admin'] as const;

const AVAILABLE_PERMISSIONS = [
  'Dashboard',
  'Raise Indents',
  'View Indents',
  'Approve Indents',
  'Generate PO',
  'PO History',
  'Material Lifts',
  'Material Receipt',
  'Lab Test Entry',
  'Bilty Received',
  'Mismatch',
  'Accounts Verification',
  'Tally ERP Posting',
  'Fullkitting',
  'Purchase Return',
  'Return Approval',
  'Debit Note',
  'User Management',
];

const USER_PERMISSIONS = AVAILABLE_PERMISSIONS.filter((permission) => permission !== 'User Management');

function normalizedRole(role: unknown): UserForm['role'] {
  const value = String(role || '').trim().toLowerCase();
  return value === 'admin' || value === 'super admin' ? 'Admin' : 'User';
}

const PRESET_PAGE_ACCESS: Record<string, string[]> = {
  'All Pages': [...USER_PERMISSIONS],
  'Procurement Only': [
    'Dashboard', 'Raise Indents', 'View Indents', 'Approve Indents',
    'Generate PO', 'PO History', 'Material Lifts',
  ],
  'Plant & QC Only': [
    'Dashboard', 'View Indents', 'Material Lifts', 'Material Receipt',
    'Lab Test Entry', 'Bilty Received', 'Mismatch',
  ],
  'Accounts & Finance Only': [
    'Dashboard', 'View Indents', 'Accounts Verification', 'Tally ERP Posting', 'Debit Note',
  ],
  'View Only': ['Dashboard', 'View Indents', 'PO History'],
  'Custom Access': [],
};

const PAGE_ACCESS_OPTIONS = Object.keys(PRESET_PAGE_ACCESS);

type UserForm = {
  name: string;
  username: string;
  password: string;
  pageAccess: string;
  role: 'User' | 'Admin';
  permissions: string[];
  status: 'Active' | 'Inactive';
};

const EMPTY_FORM: UserForm = {
  name: '',
  username: '',
  password: '',
  // New accounts start read-only; an admin must grant more pages on purpose.
  pageAccess: 'View Only',
  role: 'User',
  permissions: [...PRESET_PAGE_ACCESS['View Only']],
  status: 'Active',
};

interface UserManagementPageProps {
  searchTerm?: string;
  syncStatus?: SyncStatus;
}

export const UserManagementPage: React.FC<UserManagementPageProps> = ({ searchTerm = '' }) => {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [formData, setFormData] = useState<UserForm>(EMPTY_FORM);
  const [formError, setFormError] = useState('');
  const [localSearch, setLocalSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState('All');
  const [statusFilter, setStatusFilter] = useState('All');
  const [notification, setNotification] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const loadUsers = useCallback(async (announce = false) => {
    setIsLoading(true);
    try {
      const records = await apiClient.getUsers();
      const normalizedRecords = (records || []).map((user) => ({ ...user, role: normalizedRole(user.role) }));
      setUsers(normalizedRecords);
      if (announce) {
        setNotification({
          type: 'success',
          message: `${normalizedRecords.length} users Supabase se refresh ho gaye.`,
        });
      }
    } catch (error: any) {
      setNotification({
        type: 'error',
        message: `Users load nahi hue: ${error.message || 'Unknown error'}`,
      });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    if (!notification) return;
    const timer = window.setTimeout(() => setNotification(null), 4500);
    return () => window.clearTimeout(timer);
  }, [notification]);

  const filteredUsers = useMemo(() => {
    const query = (localSearch || searchTerm).trim().toLowerCase();
    return users.filter((user) => {
      if (roleFilter !== 'All' && user.role !== roleFilter) return false;
      if (statusFilter !== 'All' && user.status !== statusFilter) return false;
      if (!query) return true;
      return [user.name, user.username, user.role, user.pageAccess]
        .some((value) => String(value || '').toLowerCase().includes(query));
    });
  }, [localSearch, roleFilter, searchTerm, statusFilter, users]);

  const stats = useMemo(() => ({
    total: users.length,
    active: users.filter((user) => user.status === 'Active').length,
    inactive: users.filter((user) => user.status === 'Inactive').length,
    fullAccess: users.filter((user) => normalizedRole(user.role) === 'Admin').length,
  }), [users]);

  const closeModal = () => {
    if (isSaving) return;
    setModalOpen(false);
    setEditingUser(null);
    setFormError('');
    setShowPassword(false);
  };

  const openCreateModal = () => {
    setEditingUser(null);
    setFormData({ ...EMPTY_FORM, permissions: [...PRESET_PAGE_ACCESS['View Only']] });
    setFormError('');
    setShowPassword(false);
    setModalOpen(true);
  };

  const openEditModal = (user: UserRecord) => {
    const role = normalizedRole(user.role);
    setEditingUser(user);
    setFormData({
      name: user.name || '',
      username: user.username || '',
      password: user.password?.startsWith('scrypt$') ? '' : (user.password || ''),
      pageAccess: role === 'Admin' ? 'All Pages' : (user.pageAccess || 'Custom Access'),
      role,
      permissions: role === 'Admin'
        ? [...AVAILABLE_PERMISSIONS]
        : (Array.isArray(user.permissions) ? user.permissions.filter((permission) => permission !== 'User Management') : []),
      status: user.status || 'Active',
    });
    setFormError('');
    setShowPassword(false);
    setModalOpen(true);
  };

  const handleRoleChange = (role: UserForm['role']) => {
    setFormData((current) => role === 'Admin'
      ? { ...current, role, pageAccess: 'All Pages', permissions: [...AVAILABLE_PERMISSIONS] }
      : { ...current, role, pageAccess: 'View Only', permissions: [...PRESET_PAGE_ACCESS['View Only']] });
  };

  const handlePageAccessChange = (pageAccess: string) => {
    setFormData((current) => ({
      ...current,
      pageAccess,
      permissions: pageAccess === 'Custom Access'
        ? current.permissions
        : [...(PRESET_PAGE_ACCESS[pageAccess] || [])],
    }));
  };

  const togglePermission = (permission: string) => {
    setFormData((current) => {
      const permissions = current.permissions.includes(permission)
        ? current.permissions.filter((item) => item !== permission)
        : [...current.permissions, permission];
      return { ...current, pageAccess: 'Custom Access', permissions };
    });
  };

  const validateForm = () => {
    if (!formData.name.trim()) return 'Full Name required hai.';
    if (!formData.username.trim()) return 'User Name required hai.';
    if (!/^[a-zA-Z0-9._-]+$/.test(formData.username.trim())) {
      return 'User Name mein sirf letters, numbers, dot, underscore aur hyphen use karein.';
    }
    const duplicate = users.some(
      (user) => user.id !== editingUser?.id
        && user.username.toLowerCase() === formData.username.trim().toLowerCase(),
    );
    if (duplicate) return 'Ye User Name pehle se use ho raha hai.';
    if (!editingUser && formData.password.length < 8) {
      return 'New user ka password minimum 8 characters ka hona chahiye.';
    }
    if (editingUser && formData.password && formData.password.length < 8) {
      return 'Naya password minimum 8 characters ka hona chahiye.';
    }
    if (!ROLE_OPTIONS.includes(formData.role)) return 'Role mein User ya Admin select karein.';
    if (formData.pageAccess === 'Custom Access' && formData.permissions.length === 0) {
      return 'Custom Access ke liye kam se kam ek page select karein.';
    }
    return '';
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const validationError = validateForm();
    if (validationError) {
      setFormError(validationError);
      return;
    }

    setIsSaving(true);
    setFormError('');
    try {
      const isAdmin = formData.role === 'Admin';
      const payload: UserRecord = {
        id: editingUser?.id || '',
        name: formData.name.trim(),
        username: formData.username.trim(),
        role: formData.role,
        pageAccess: isAdmin ? 'All Pages' : formData.pageAccess,
        permissions: isAdmin
          ? [...AVAILABLE_PERMISSIONS]
          : formData.permissions.filter((permission) => permission !== 'User Management'),
        status: formData.status,
        lastActive: editingUser?.lastActive || new Date().toISOString(),
        ...(formData.password ? { password: formData.password } : {}),
      };

      if (editingUser) {
        const response = await apiClient.updateUser(editingUser.id, payload);
        if (!response?.user) throw new Error('Updated user response missing hai');
        setUsers((current) => current.map((user) => (
          user.id === editingUser.id ? response.user : user
        )));
        setNotification({ type: 'success', message: `${formData.name.trim()} update ho gaya.` });
      } else {
        const response = await apiClient.createUser(payload);
        if (!response?.user) throw new Error('Created user response missing hai');
        setUsers((current) => [response.user, ...current]);
        setNotification({ type: 'success', message: `${formData.name.trim()} create ho gaya.` });
      }
      setModalOpen(false);
      setEditingUser(null);
      setShowPassword(false);
    } catch (error: any) {
      const message = String(error.message || 'Unknown error');
      setFormError(
        message.toLowerCase().includes('duplicate') || message.toLowerCase().includes('unique')
          ? 'Ye User Name pehle se use ho raha hai.'
          : `User save nahi hua: ${message}`,
      );
    } finally {
      setIsSaving(false);
    }
  };

  const toggleStatus = async (user: UserRecord) => {
    const status = user.status === 'Active' ? 'Inactive' : 'Active';
    try {
      const response = await apiClient.updateUser(user.id, { ...user, password: undefined, status });
      if (!response?.user) throw new Error('Updated user response missing hai');
      setUsers((current) => current.map((item) => item.id === user.id ? response.user : item));
      setNotification({ type: 'success', message: `${user.name} ab ${status} hai.` });
    } catch (error: any) {
      setNotification({ type: 'error', message: `Status update nahi hua: ${error.message}` });
    }
  };

  const deleteUser = async (user: UserRecord) => {
    if (!window.confirm(`"${user.name}" ko permanently delete karna hai?`)) return;
    try {
      await apiClient.deleteUser(user.id);
      setUsers((current) => current.filter((item) => item.id !== user.id));
      setNotification({ type: 'success', message: `${user.name} delete ho gaya.` });
    } catch (error: any) {
      setNotification({ type: 'error', message: `User delete nahi hua: ${error.message}` });
    }
  };

  return (
    <div className="space-y-5 p-4 sm:p-6">
      {notification && (
        <div
          role="status"
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-xs shadow-sm ${
            notification.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-rose-200 bg-rose-50 text-rose-800'
          }`}
        >
          <span className="flex items-center gap-2 font-semibold">
            {notification.type === 'success'
              ? <CheckCircle2 className="h-4 w-4 shrink-0" />
              : <AlertCircle className="h-4 w-4 shrink-0" />}
            {notification.message}
          </span>
          <button type="button" onClick={() => setNotification(null)} aria-label="Close notification">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div className="flex items-center gap-2.5">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600">
            <Users className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-xl font-bold text-slate-900">User Management</h1>
            <p className="mt-0.5 text-xs text-slate-500">Users, roles aur page access Supabase se manage karein</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            data-workspace-refresh onClick={() => loadUsers(true)}
            disabled={isLoading}
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            <UserPlus className="h-4 w-4" />
            Add User
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          { label: 'Total Users', value: stats.total, icon: Users, color: 'text-indigo-600 bg-indigo-50' },
          { label: 'Active', value: stats.active, icon: UserCheck, color: 'text-emerald-600 bg-emerald-50' },
          { label: 'Inactive', value: stats.inactive, icon: UserX, color: 'text-slate-500 bg-slate-100' },
          { label: 'Full Access', value: stats.fullAccess, icon: ShieldCheck, color: 'text-sky-600 bg-sky-50' },
        ].map((item) => (
          <div key={item.label} className="flex items-center justify-between rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{item.label}</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{item.value}</p>
            </div>
            <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${item.color}`}>
              <item.icon className="h-5 w-5" />
            </div>
          </div>
        ))}
      </div>

      <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xs">
        <div className="flex flex-col gap-3 border-b border-slate-200 p-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative w-full lg:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={localSearch}
              onChange={(event) => setLocalSearch(event.target.value)}
              placeholder="Name, username ya role search karein..."
              className="h-9 w-full rounded-lg border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs text-slate-700 outline-none transition focus:border-indigo-400 focus:bg-white focus:ring-2 focus:ring-indigo-100"
            />
          </div>
          <div className="flex gap-2">
            <select
              value={roleFilter}
              onChange={(event) => setRoleFilter(event.target.value)}
              aria-label="Filter by role"
              className="h-9 min-w-36 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-400"
            >
              <option value="All">All Roles</option>
              {ROLE_OPTIONS.map((role) => <option key={role} value={role}>{role}</option>)}
            </select>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              aria-label="Filter by status"
              className="h-9 min-w-32 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-slate-700 outline-none focus:border-indigo-400"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <PaginatedTable paginationKey={JSON.stringify([localSearch, searchTerm, roleFilter, statusFilter])} className="w-full min-w-[900px] text-left">
            <thead className="border-b border-slate-200 bg-slate-50">
              <tr className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="px-4 py-3">Full Name</th>
                <th className="px-4 py-3">User Name</th>
                <th className="px-4 py-3">Password</th>
                <th className="px-4 py-3">Page Access</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs text-slate-700">
              {isLoading ? (
                <tr><td colSpan={7} className="px-4 py-16 text-center text-slate-500">Users load ho rahe hain...</td></tr>
              ) : filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-16 text-center">
                    <Users className="mx-auto h-8 w-8 text-slate-300" />
                    <p className="mt-2 font-semibold text-slate-600">Koi user nahi mila</p>
                    <p className="mt-1 text-[11px] text-slate-400">Filter badlein ya naya user add karein.</p>
                  </td>
                </tr>
              ) : filteredUsers.map((user) => {
                const initials = user.name.split(/\s+/).map((part) => part[0]).join('').slice(0, 2).toUpperCase();
                return (
                  <tr key={user.id} className="transition hover:bg-slate-50/70">
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 font-bold text-indigo-700">
                          {initials || 'U'}
                        </div>
                        <span className="font-semibold text-slate-900">{user.name}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-indigo-700">{user.username}</td>
                    <td className="px-4 py-3.5 font-mono text-[11px] text-slate-700">
                      {user.password?.startsWith('scrypt$') ? (
                        <span className="inline-flex items-center gap-1.5 font-sans font-semibold text-amber-600">
                          <LockKeyhole className="h-3.5 w-3.5" /> Reset required
                        </span>
                      ) : (user.password || '—')}
                    </td>
                    <td className="px-4 py-3.5">
                      <span className={`inline-flex rounded-full border px-2.5 py-1 text-[10px] font-semibold ${
                        user.pageAccess === 'All Pages'
                          ? 'border-sky-200 bg-sky-50 text-sky-700'
                          : 'border-violet-200 bg-violet-50 text-violet-700'
                      }`}>
                        {user.pageAccess || 'Custom Access'}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-semibold text-slate-700">{normalizedRole(user.role)}</td>
                    <td className="px-4 py-3.5">
                      <button
                        type="button"
                        onClick={() => toggleStatus(user)}
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-bold transition ${
                          user.status === 'Active'
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            : 'border-slate-200 bg-slate-100 text-slate-500 hover:bg-slate-200'
                        }`}
                        title="Status change karein"
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${user.status === 'Active' ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        {user.status}
                      </button>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => openEditModal(user)} className="rounded-lg p-2 text-slate-400 transition hover:bg-indigo-50 hover:text-indigo-600" title="Edit user" aria-label={`Edit ${user.name}`}>
                          <Edit3 className="h-4 w-4" />
                        </button>
                        <button type="button" onClick={() => deleteUser(user)} className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600" title="Delete user" aria-label={`Delete ${user.name}`}>
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </PaginatedTable>
        </div>
      </section>

      {modalOpen && (
        <div onClick={(event) => closeOnBackdropClick(event, closeModal)} className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="user-form-title">
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div className="flex items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-600 text-white">
                  <KeyRound className="h-4 w-4" />
                </div>
                <div>
                  <h2 id="user-form-title" className="text-sm font-bold text-slate-900">{editingUser ? 'Edit User' : 'Add New User'}</h2>
                  <p className="text-[11px] text-slate-500">Details directly Supabase mein save hongi</p>
                </div>
              </div>
              <button type="button" onClick={closeModal} className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Close form">
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-5">
              {formError && (
                <div role="alert" className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-xs font-medium text-rose-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />{formError}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>Full Name *</span>
                  <input required value={formData.name} onChange={(event) => setFormData((current) => ({ ...current, name: event.target.value }))} placeholder="Deepak Kumar" autoComplete="name" className="h-10 w-full rounded-lg border border-slate-200 px-3 text-xs font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                </label>
                <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>User Name *</span>
                  <input required value={formData.username} onChange={(event) => setFormData((current) => ({ ...current, username: event.target.value }))} placeholder="deepak" autoComplete="username" className="h-10 w-full rounded-lg border border-slate-200 px-3 font-mono text-xs font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                </label>
                <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>{editingUser ? 'Password' : 'Password *'}</span>
                  <div className="relative">
                    <input type={showPassword ? 'text' : 'password'} required={!editingUser} value={formData.password} onChange={(event) => setFormData((current) => ({ ...current, password: event.target.value }))} placeholder={editingUser ? 'Current password ya naya password' : 'Minimum 8 characters'} autoComplete="new-password" className="h-10 w-full rounded-lg border border-slate-200 px-3 pr-10 font-mono text-xs font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100" />
                    <button type="button" onClick={() => setShowPassword((current) => !current)} className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700" aria-label={showPassword ? 'Hide password' : 'Show password'}>
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </label>
                <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>Role *</span>
                  <select required value={formData.role} onChange={(event) => handleRoleChange(event.target.value as UserForm['role'])} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100">
                    {ROLE_OPTIONS.map((role) => <option key={role} value={role}>{role}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>Page Access *</span>
                  <select disabled={formData.role === 'Admin'} value={formData.pageAccess} onChange={(event) => handlePageAccessChange(event.target.value)} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500">
                    {PAGE_ACCESS_OPTIONS.map((access) => <option key={access} value={access}>{access}</option>)}
                  </select>
                </label>
                <label className="space-y-1.5 text-xs font-semibold text-slate-700">
                  <span>Status *</span>
                  <select value={formData.status} onChange={(event) => setFormData((current) => ({ ...current, status: event.target.value as UserForm['status'] }))} className="h-10 w-full rounded-lg border border-slate-200 bg-white px-3 text-xs font-normal outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100">
                    <option value="Active">Active</option><option value="Inactive">Inactive</option>
                  </select>
                </label>
              </div>

              <div>
                <div className="mb-2 flex items-center justify-between">
                  <div><p className="text-xs font-semibold text-slate-700">Allowed Pages</p><p className="text-[11px] text-slate-500">{formData.role === 'Admin' ? 'Admin has full access' : `${formData.permissions.length} pages selected`}</p></div>
                  {formData.role === 'User' && <div className="flex gap-3 text-[11px] font-semibold">
                    <button type="button" onClick={() => setFormData((current) => ({ ...current, pageAccess: 'All Pages', permissions: [...USER_PERMISSIONS] }))} className="text-indigo-600 hover:text-indigo-800">Select All</button>
                    <button type="button" onClick={() => setFormData((current) => ({ ...current, pageAccess: 'Custom Access', permissions: [] }))} className="text-slate-500 hover:text-slate-800">Clear</button>
                  </div>}
                </div>
                <div className="grid grid-cols-2 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 sm:grid-cols-3">
                  {(formData.role === 'Admin' ? AVAILABLE_PERMISSIONS : USER_PERMISSIONS).map((permission) => (
                    <label key={permission} className={`flex items-center gap-2 rounded-lg px-2 py-1.5 text-[11px] text-slate-700 transition ${formData.role === 'Admin' ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:bg-white'}`}>
                      <input type="checkbox" disabled={formData.role === 'Admin'} checked={formData.permissions.includes(permission)} onChange={() => togglePermission(permission)} className="h-3.5 w-3.5 rounded border-slate-300 text-indigo-600 focus:ring-indigo-500 disabled:cursor-not-allowed" />
                      <span>{permission}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 border-t border-slate-100 pt-4">
                <button type="button" onClick={closeModal} disabled={isSaving} className="h-9 rounded-lg px-4 text-xs font-semibold text-slate-600 hover:bg-slate-100 disabled:opacity-50">Cancel</button>
                <button type="submit" disabled={isSaving} className="inline-flex h-9 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50">
                  {isSaving && <RefreshCw className="h-3.5 w-3.5 animate-spin" />}{editingUser ? 'Save Changes' : 'Create User'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
