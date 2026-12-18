import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Fingerprint,
  KeyRound,
  Laptop,
  LogOut,
  ScanFace,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { apiClient } from '../lib/apiClient.ts';
import type { AuditLogEntry, SafeUser } from '../server/vaultStore.ts';
import type { Translations } from '../i18n.ts';

interface DashboardViewProps {
  user: SafeUser;
  token: string;
  t: Translations;
  onLogout: () => void;
}

export function DashboardView({ user: initialUser, token, t, onLogout }: DashboardViewProps) {
  const [user, setUser] = useState<SafeUser>(initialUser);
  const [logs, setLogs] = useState<AuditLogEntry[]>([]);
  const [loading, setLoading] = useState(true);

  // Authenticated Change PIN state
  const [currentPin, setCurrentPin] = useState('');
  const [cnic, setCnic] = useState('');
  const [newPin, setNewPin] = useState('');
  const [confirmNewPin, setConfirmNewPin] = useState('');
  const [pinMsg, setPinMsg] = useState<string | null>(null);
  const [pinErr, setPinErr] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await apiClient.getDashboard(token);
        if (active) {
          setUser(res.user);
          setLogs(res.auditLogs);
        }
      } catch {
        // Keep initial user
      } finally {
        if (active) setLoading(false);
      }
    }
    load();
    return () => {
      active = false;
    };
  }, [token]);

  async function handleChangePin(e: FormEvent) {
    e.preventDefault();
    setPinErr(null);
    setPinMsg(null);
    try {
      const res = await apiClient.changePinAuthenticated(token, {
        currentPin,
        cnic,
        newPin,
        confirmNewPin,
      });
      setPinMsg(res.message);
      setCurrentPin('');
      setCnic('');
      setNewPin('');
      setConfirmNewPin('');
      const refreshed = await apiClient.getDashboard(token);
      setLogs(refreshed.auditLogs);
    } catch (err) {
      setPinErr(err instanceof Error ? err.message : 'Unable to update PIN.');
    }
  }

  function formatCnic(v: string): string {
    const d = v.replace(/\D/g, '').slice(0, 13);
    if (d.length <= 5) return d;
    if (d.length <= 12) return `${d.slice(0, 5)}-${d.slice(5)}`;
    return `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}`;
  }

  const slots = [
    { label: 'Face Liveness', active: user.enrolledSlots.face, icon: ScanFace },
    { label: 'Right 4 Fingers', active: user.enrolledSlots.rightFour, icon: Fingerprint },
    { label: 'Left 4 Fingers', active: user.enrolledSlots.leftFour, icon: Fingerprint },
    { label: 'Right Thumb', active: user.enrolledSlots.rightThumb, icon: Fingerprint },
    { label: 'Left Thumb', active: user.enrolledSlots.leftThumb, icon: Fingerprint },
    { label: 'PC 5-Finger Hand', active: user.enrolledSlots.fullHand, icon: Laptop },
  ];

  return (
    <div className="max-w-6xl mx-auto space-y-6">
      {/* Header Summary Card */}
      <div className="bg-white border border-[#E2E9ED] rounded-2xl p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-xs font-semibold text-[#1E9E6A]">
            <ShieldCheck className="w-4 h-4" />
            <span>Biometric + 6-Digit PIN Session Active</span>
          </div>
          <h2 className="text-2xl font-bold text-[#0B2E3A]">
            {t.dashboardTitle}: {user.username}
          </h2>
          <p className="text-sm text-[#5B7280] font-mono-num">
            {user.phone} · CNIC {user.maskedCnic} {user.email ? `· ${user.email}` : ''}
          </p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-2 px-5 h-11 rounded-xl border border-[#E2E9ED] text-sm font-semibold text-[#0B2E3A] hover:bg-[#F5F8FA] transition-colors whitespace-nowrap"
        >
          <LogOut className="w-4 h-4" />
          <span>{t.logout}</span>
        </button>
      </div>

      {/* Enrolled Biometric Slots */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
        {slots.map((slot) => {
          const Icon = slot.icon;
          return (
            <div
              key={slot.label}
              className="bg-white border border-[#E2E9ED] rounded-2xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between">
                <Icon className={`w-5 h-5 ${slot.active ? 'text-[#0E5A6E]' : 'text-[#8FA1AB]'}`} />
                <span
                  className={`text-xs font-semibold ${
                    slot.active ? 'text-[#1E9E6A]' : 'text-[#8FA1AB]'
                  }`}
                >
                  {slot.active ? 'Enrolled' : 'Not Set'}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#0B2E3A]">{slot.label}</p>
            </div>
          );
        })}
      </div>

      {/* Two-column Devices + PIN Management */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Linked Devices */}
        <div className="bg-white border border-[#E2E9ED] rounded-2xl p-6 space-y-4">
          <h3 className="text-base font-bold text-[#0B2E3A]">Linked Platforms & Terminals</h3>
          <div className="divide-y divide-[#E2E9ED]">
            {user.linkedDevices.map((dev) => (
              <div key={dev.id} className="py-3 flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  {dev.platform === 'android' ? (
                    <Smartphone className="w-5 h-5 text-[#0E5A6E]" />
                  ) : (
                    <Laptop className="w-5 h-5 text-[#0E5A6E]" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-[#0B2E3A]">{dev.name}</p>
                    <p className="text-xs text-[#5B7280] uppercase">{dev.platform}</p>
                  </div>
                </div>
                <span className="font-mono-num text-xs text-[#5B7280]">
                  {new Date(dev.lastActiveAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Change PIN (Requires CNIC) */}
        <form onSubmit={handleChangePin} className="bg-white border border-[#E2E9ED] rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <KeyRound className="w-5 h-5 text-[#0E5A6E]" />
            <h3 className="text-base font-bold text-[#0B2E3A]">Change 6-Digit PIN (CNIC Verified)</h3>
          </div>

          {pinErr && (
            <p className="text-xs font-medium text-[#D93F3F] bg-[#FDF0F0] p-3 rounded-xl border border-[#D93F3F]/30">
              {pinErr}
            </p>
          )}
          {pinMsg && (
            <p className="text-xs font-medium text-[#1E9E6A] bg-[#E8F8F0] p-3 rounded-xl border border-[#1E9E6A]/30">
              {pinMsg}
            </p>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={currentPin}
              onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Current 6-digit PIN"
              aria-label="Current 6-digit PIN"
              className="h-11 px-3.5 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] text-sm font-mono-num"
            />
            <input
              type="text"
              required
              value={cnic}
              onChange={(e) => setCnic(formatCnic(e.target.value))}
              placeholder="Registered CNIC"
              aria-label="Registered CNIC"
              className="h-11 px-3.5 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] text-sm font-mono-num"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="New 6-digit PIN"
              aria-label="New 6-digit PIN"
              className="h-11 px-3.5 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] text-sm font-mono-num"
            />
            <input
              type="password"
              inputMode="numeric"
              maxLength={6}
              required
              value={confirmNewPin}
              onChange={(e) => setConfirmNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
              placeholder="Confirm New PIN"
              aria-label="Confirm New PIN"
              className="h-11 px-3.5 rounded-xl border border-[#E2E9ED] bg-[#F5F8FA] text-sm font-mono-num"
            />
          </div>

          <button
            type="submit"
            className="px-5 h-11 rounded-xl bg-[#0E5A6E] hover:bg-[#0B4757] text-white text-xs font-semibold transition-colors"
          >
            Update Security PIN
          </button>
        </form>
      </div>

      {/* Security Audit Log Table */}
      <div className="bg-white border border-[#E2E9ED] rounded-2xl p-6 space-y-4">
        <h3 className="text-base font-bold text-[#0B2E3A]">Security & Biometric Audit Trail</h3>
        {loading ? (
          <div className="h-24 rounded-xl bg-[#F5F8FA] animate-pulse" />
        ) : logs.length === 0 ? (
          <p className="text-sm text-[#5B7280]">No security events recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-[#E2E9ED] text-[#5B7280]">
                  <th className="py-2.5 pr-4 font-semibold">Event</th>
                  <th className="py-2.5 pr-4 font-semibold">Detail</th>
                  <th className="py-2.5 pr-4 font-semibold">Platform</th>
                  <th className="py-2.5 pr-4 font-semibold">Status</th>
                  <th className="py-2.5 font-semibold text-right">Time</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E9ED]">
                {logs.map((entry) => (
                  <tr key={entry.id} className="hover:bg-[#F5F8FA]">
                    <td className="py-2.5 pr-4 font-mono-num font-semibold text-[#0B2E3A]">{entry.event}</td>
                    <td className="py-2.5 pr-4 text-[#5B7280]">{entry.detail}</td>
                    <td className="py-2.5 pr-4 uppercase text-[#5B7280]">{entry.platform}</td>
                    <td className="py-2.5 pr-4">
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          entry.status === 'success'
                            ? 'text-[#1E9E6A]'
                            : entry.status === 'warning'
                              ? 'text-[#D98E04]'
                              : 'text-[#D93F3F]'
                        }`}
                      >
                        {entry.status === 'success' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <ShieldAlert className="w-3.5 h-3.5" />
                        )}
                        <span>{entry.status.toUpperCase()}</span>
                      </span>
                    </td>
                    <td className="py-2.5 text-right font-mono-num text-[#5B7280] whitespace-nowrap">
                      {new Date(entry.timestamp).toLocaleTimeString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
