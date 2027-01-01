import {useEffect, useState, type FormEvent} from 'react';
import {
  CheckCircle2,
  Megaphone,
  MessageSquare,
  RotateCcw,
  ShieldAlert,
  Trash2,
  UserCog,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {db, handleFirestoreError, OperationType} from '../../lib/firebase';
import {useAuth} from '../../context/AuthContext';
import {DEFAULT_COMMS_TEMPLATES, formatDateValue} from '../../lib/constants';
import type {
  AdminRecord,
  Announcement,
  CommsTemplates,
  UserAccount,
} from '../../types/zmc';

interface StaffProps {
  admins: AdminRecord[];
  users: UserAccount[];
  onReload: () => Promise<void>;
}

export function AdminStaffSection({admins, users, onReload}: StaffProps) {
  const {firebaseUser, profile} = useAuth();
  const [selectedUid, setSelectedUid] = useState('');
  const [newRole, setNewRole] = useState<AdminRecord['adminRole']>('recruitment_admin');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');

  const handleAssign = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile || !selectedUid) return;
    const targetUser = users.find((u) => u.uid === selectedUid);
    if (!targetUser) return;

    setSaving(true);
    setMsg('');
    try {
      await setDoc(doc(db, 'admins', targetUser.uid), {
        uid: targetUser.uid,
        email: targetUser.email,
        adminRole: newRole,
        createdAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Assigned admin role',
        settingKey: targetUser.email,
        oldValue: 'member',
        newValue: newRole,
        createdAt: serverTimestamp(),
      });
      setSelectedUid('');
      setMsg(`Assigned ${newRole.replace('_', ' ')} to ${targetUser.email}.`);
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `admins/${selectedUid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleRevoke = async (admin: AdminRecord) => {
    if (!firebaseUser || !profile) return;
    if (admin.uid === firebaseUser.uid) {
      setMsg('You cannot revoke your own Super Admin access while signed in.');
      return;
    }
    setSaving(true);
    setMsg('');
    try {
      await deleteDoc(doc(db, 'admins', admin.uid));
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Revoked admin role',
        settingKey: admin.email,
        oldValue: admin.adminRole,
        newValue: 'revoked',
        createdAt: serverTimestamp(),
      });
      setMsg(`Revoked admin access for ${admin.email}.`);
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `admins/${admin.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateRole = async (admin: AdminRecord, role: AdminRecord['adminRole']) => {
    if (!firebaseUser || !profile) return;
    setSaving(true);
    setMsg('');
    try {
      await setDoc(doc(db, 'admins', admin.uid), {
        uid: admin.uid,
        email: admin.email,
        adminRole: role,
        createdAt: admin.createdAt || serverTimestamp(),
      });
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Updated admin role',
        settingKey: admin.email,
        oldValue: admin.adminRole,
        newValue: role,
        createdAt: serverTimestamp(),
      });
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `admins/${admin.uid}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
          <UserCog className="h-5 w-5 text-zmc-orange" />
          Admin Roles &amp; Staff Access
        </h2>
        <p className="text-sm text-zmc-ink-muted">
          Assign least-privilege roles. All role changes are recorded in the immutable audit log.
        </p>
      </div>

      <form
        onSubmit={handleAssign}
        className="rounded-xl border border-zmc-line bg-zmc-surface p-5 space-y-4"
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <select
            required
            value={selectedUid}
            onChange={(e) => setSelectedUid(e.target.value)}
            className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm sm:col-span-2"
          >
            <option value="">Select a registered user account...</option>
            {users.map((u) => (
              <option key={u.uid} value={u.uid}>
                {u.displayName} ({u.email})
              </option>
            ))}
          </select>
          <select
            value={newRole}
            onChange={(e) => setNewRole(e.target.value as AdminRecord['adminRole'])}
            className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
          >
            <option value="recruitment_admin">Recruitment Admin</option>
            <option value="finance_admin">Finance Admin</option>
            <option value="super_admin">Super Admin</option>
          </select>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={saving || !selectedUid}
            className="rounded-lg bg-zmc-orange px-4 py-2 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
          >
            Assign Admin Role
          </button>
          {msg && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zmc-green">
              <CheckCircle2 className="h-4 w-4" />
              {msg}
            </span>
          )}
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-zmc-line bg-zmc-surface">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-zmc-line bg-zmc-canvas text-xs text-zmc-ink-muted">
            <tr>
              <th className="px-4 py-3">Administrator Email</th>
              <th className="px-4 py-3">Assigned Role</th>
              <th className="px-4 py-3">Added</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-zmc-line">
            {admins.length === 0 ? (
              <tr>
                <td colSpan={4} className="px-4 py-6 text-center text-sm text-zmc-ink-muted">
                  No additional staff roles assigned yet.
                </td>
              </tr>
            ) : (
              admins.map((a) => (
                <tr key={a.uid}>
                  <td className="px-4 py-3 font-medium text-zmc-ink">
                    {a.email}
                    {a.uid === firebaseUser?.uid && (
                      <span className="ml-2 text-[11px] font-semibold text-zmc-green">(You)</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <select
                      disabled={saving || a.uid === firebaseUser?.uid}
                      value={a.adminRole}
                      onChange={(ev) =>
                        void handleUpdateRole(a, ev.target.value as AdminRecord['adminRole'])
                      }
                      className="rounded border border-zmc-line bg-zmc-surface px-2 py-1 text-xs"
                    >
                      <option value="recruitment_admin">Recruitment Admin</option>
                      <option value="finance_admin">Finance Admin</option>
                      <option value="super_admin">Super Admin</option>
                    </select>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs text-zmc-ink-muted">
                    {formatDateValue(a.createdAt)}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      disabled={saving || a.uid === firebaseUser?.uid}
                      onClick={() => void handleRevoke(a)}
                      className="rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-50 disabled:opacity-40 cursor-pointer"
                    >
                      Revoke
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div className="rounded-xl border border-zmc-line bg-zmc-canvas p-4 text-xs text-zmc-ink-secondary flex items-start gap-2.5">
        <ShieldAlert className="h-4 w-4 text-zmc-orange shrink-0 mt-0.5" />
        <p>
          <strong>Role permissions:</strong> Recruitment Admins manage employees, verification,
          jobs, applications, home services, reviews, follow-ups, and notices. Finance Admins manage
          ledger payments, receipts, refunds, and placements. Super Admins control pricing, audit
          history, and staff roles.
        </p>
      </div>
    </div>
  );
}

interface CommsProps {
  templates: CommsTemplates;
  announcements: Announcement[];
  onReload: () => Promise<void>;
}

export function AdminCommsSection({templates, announcements, onReload}: CommsProps) {
  const {firebaseUser, profile} = useAuth();
  const [form, setForm] = useState<CommsTemplates>(templates);
  const [savingTpl, setSavingTpl] = useState(false);
  const [savedTplMsg, setSavedTplMsg] = useState('');

  // Announcement creation form
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [audience, setAudience] = useState<Announcement['audience']>('All users');
  const [tone, setTone] = useState<Announcement['tone']>('info');
  const [savingAnn, setSavingAnn] = useState(false);

  useEffect(() => {
    setForm(templates);
  }, [templates]);

  const handleSaveTemplates = async (e: FormEvent) => {
    e.preventDefault();
    if (!firebaseUser || !profile) return;
    setSavingTpl(true);
    setSavedTplMsg('');
    try {
      await setDoc(doc(db, 'settings', 'comms'), {
        employerRenewal: form.employerRenewal.slice(0, 1000),
        employeeRenewal: form.employeeRenewal.slice(0, 1000),
        placementBalance: form.placementBalance.slice(0, 1000),
        interviewInvite: form.interviewInvite.slice(0, 1000),
        followUpCheckIn: form.followUpCheckIn.slice(0, 1000),
        updatedBy: profile.email,
        updatedAt: serverTimestamp(),
      });
      await addDoc(collection(db, 'auditLogs'), {
        changedByUid: firebaseUser.uid,
        changedByEmail: profile.email,
        action: 'Updated WhatsApp message templates',
        settingKey: 'settings/comms',
        oldValue: 'previous',
        newValue: 'saved',
        createdAt: serverTimestamp(),
      });
      setSavedTplMsg('Templates saved and active across Overdue & Renewal alerts.');
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'settings/comms');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleCreateAnnouncement = async (e: FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !message.trim() || !profile) return;
    setSavingAnn(true);
    try {
      await addDoc(collection(db, 'announcements'), {
        title: title.trim().slice(0, 120),
        message: message.trim().slice(0, 600),
        audience,
        tone,
        active: true,
        createdBy: profile.email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTitle('');
      setMessage('');
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'announcements');
    } finally {
      setSavingAnn(false);
    }
  };

  const handleToggleAnnouncement = async (ann: Announcement) => {
    try {
      await updateDoc(doc(db, 'announcements', ann.id), {
        active: !ann.active,
        updatedAt: serverTimestamp(),
      });
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `announcements/${ann.id}`);
    }
  };

  const handleDeleteAnnouncement = async (annId: string) => {
    try {
      await deleteDoc(doc(db, 'announcements', annId));
      await onReload();
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `announcements/${annId}`);
    }
  };

  const templateFields: {key: keyof typeof DEFAULT_COMMS_TEMPLATES; label: string; vars: string}[] = [
    {key: 'employerRenewal', label: 'Employer Subscription Renewal ($20)', vars: '{{name}}, {{date}}'},
    {key: 'employeeRenewal', label: 'Employee Featured Renewal ($5)', vars: '{{name}}, {{date}}'},
    {key: 'placementBalance', label: 'Placement Fee Balance Reminder', vars: '{{name}}, {{code}}, {{amount}}'},
    {key: 'interviewInvite', label: 'Shortlist / Interview Invitation', vars: '{{name}}, {{role}}'},
    {key: 'followUpCheckIn', label: 'Post-Placement Follow-Up Check-In', vars: '{{name}}, {{code}}'},
  ];

  return (
    <div className="space-y-8">
      {/* Broadcast / Notice Manager */}
      <div className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-5">
        <div>
          <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
            <Megaphone className="h-5 w-5 text-zmc-orange" />
            Homepage Broadcast &amp; Notice Manager
          </h2>
          <p className="text-sm text-zmc-ink-muted">
            Active notices appear at the top of the public homepage for announcements, holiday
            hours, or agency updates.
          </p>
        </div>

        <form onSubmit={handleCreateAnnouncement} className="space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              required
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Notice title (e.g. Festive Hours)"
              className="rounded-lg border border-zmc-line px-3 py-2 text-sm sm:col-span-1"
            />
            <select
              value={audience}
              onChange={(e) => setAudience(e.target.value as Announcement['audience'])}
              className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
            >
              <option>All users</option>
              <option>Employers</option>
              <option>Job seekers</option>
              <option>Service providers</option>
            </select>
            <select
              value={tone}
              onChange={(e) => setTone(e.target.value as Announcement['tone'])}
              className="rounded-lg border border-zmc-line bg-zmc-surface px-3 py-2 text-sm"
            >
              <option value="info">Standard (Dark Banner)</option>
              <option value="success">Positive (Green Banner)</option>
              <option value="warning">Urgent / Alert (Orange Banner)</option>
            </select>
          </div>
          <textarea
            required
            rows={2}
            maxLength={600}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write the notice message shown to visitors..."
            className="w-full rounded-lg border border-zmc-line p-2.5 text-sm"
          />
          <button
            type="submit"
            disabled={savingAnn}
            className="rounded-lg bg-zmc-orange px-4 py-2 text-sm font-semibold text-white hover:bg-zmc-orange-hover disabled:opacity-60 cursor-pointer"
          >
            {savingAnn ? 'Publishing...' : 'Publish Homepage Notice'}
          </button>
        </form>

        <div className="divide-y divide-zmc-line rounded-lg border border-zmc-line">
          {announcements.length === 0 ? (
            <div className="p-5 text-center text-sm text-zmc-ink-muted">
              No homepage notices created yet.
            </div>
          ) : (
            announcements.map((a) => (
              <div key={a.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="space-y-1 max-w-xl">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-zmc-ink">{a.title}</span>
                    <span className="text-zmc-ink-muted">· {a.audience}</span>
                    <span
                      className={`font-semibold ${
                        a.active ? 'text-zmc-green' : 'text-zmc-ink-muted'
                      }`}
                    >
                      {a.active ? 'Live' : 'Paused'}
                    </span>
                  </div>
                  <p className="text-xs text-zmc-ink-secondary">{a.message}</p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleAnnouncement(a)}
                    className="rounded-md border border-zmc-line px-2.5 py-1 text-xs font-semibold hover:border-zmc-orange cursor-pointer"
                  >
                    {a.active ? 'Pause' : 'Activate'}
                  </button>
                  <button
                    type="button"
                    aria-label="Delete notice"
                    onClick={() => void handleDeleteAnnouncement(a.id)}
                    className="rounded-md border border-red-200 p-1.5 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {/* WhatsApp & Renewal Templates */}
      <form
        onSubmit={handleSaveTemplates}
        className="rounded-xl border border-zmc-line bg-zmc-surface p-6 space-y-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl font-bold text-zmc-ink flex items-center gap-2">
              <MessageSquare className="h-5 w-5 text-zmc-green" />
              WhatsApp &amp; Renewal Message Templates
            </h2>
            <p className="text-sm text-zmc-ink-muted">
              Used automatically by one-click WhatsApp reminders in Overdue &amp; Renewal Alerts.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setForm({...DEFAULT_COMMS_TEMPLATES})}
            className="inline-flex items-center gap-1.5 rounded-lg border border-zmc-line px-3 py-1.5 text-xs font-semibold text-zmc-ink-secondary hover:bg-zmc-canvas cursor-pointer"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </button>
        </div>

        <div className="space-y-4">
          {templateFields.map((f) => (
            <div key={f.key}>
              <div className="flex items-center justify-between text-xs">
                <label className="font-semibold text-zmc-ink">{f.label}</label>
                <span className="font-mono text-zmc-ink-muted">Placeholders: {f.vars}</span>
              </div>
              <textarea
                rows={2}
                maxLength={1000}
                value={form[f.key]}
                onChange={(e) => setForm((prev) => ({...prev, [f.key]: e.target.value}))}
                className="mt-1 w-full rounded-lg border border-zmc-line p-2.5 text-sm"
              />
            </div>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={savingTpl}
            className="rounded-lg bg-zmc-green px-5 py-2.5 text-sm font-semibold text-white hover:bg-zmc-green-hover disabled:opacity-60 cursor-pointer"
          >
            {savingTpl ? 'Saving...' : 'Save Message Templates'}
          </button>
          {savedTplMsg && (
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-zmc-green">
              <CheckCircle2 className="h-4 w-4" />
              {savedTplMsg}
            </span>
          )}
        </div>
      </form>
    </div>
  );
}
