import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { changePassword, deleteAccount } from "../api/auth";
import { useAuth } from "../context/AuthContext";

const SPECIALIZATIONS = [
  "Neurologist", "Neurosurgeon", "Psychiatrist", "Pediatric Neurologist",
  "Radiologist", "Neuroradiologist", "Child Psychiatrist", "Clinical Psychologist",
  "Developmental Pediatrician", "Research Scientist", "Other",
];

function Section({ title, description, children }) {
  return (
    <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-6 shadow-lg">
      <div className="mb-5">
        <h2 className="text-lg font-semibold text-white">{title}</h2>
        {description && <p className="text-sm text-slate-400 mt-1">{description}</p>}
      </div>
      {children}
    </div>
  );
}

function FormInput({ label, hint, type = "text", ...props }) {
  return (
    <div>
      <label className="block text-sm font-medium text-slate-300 mb-1.5">{label}</label>
      <input
        type={type}
        className="w-full rounded-xl border border-slate-600 bg-slate-900/50 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/50 transition"
        {...props}
      />
      {hint && <p className="text-xs text-slate-500 mt-1">{hint}</p>}
    </div>
  );
}

function StatusBadge({ status }) {
  const styles = {
    pending: "bg-amber-500/20 text-amber-400 border-amber-500/30",
    verified: "bg-green-500/20 text-green-400 border-green-500/30",
    rejected: "bg-red-500/20 text-red-400 border-red-500/30",
  };
  const labels = { pending: "Pending Review", verified: "Verified", rejected: "Rejected" };
  return (
    <span className={`inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold ${styles[status] || styles.pending}`}>
      {labels[status] || status}
    </span>
  );
}

export default function SettingsPage() {
  const { user, updateProfile, refreshUser, logout } = useAuth();
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("profile");

  // Profile form
  const [profile, setProfile] = useState({
    name: "", phone: "", hospital_name: "", hospital_address: "",
    city: "", state: "", country: "", specialization: "Neurologist", years_of_experience: 0,
  });
  const [profileLoading, setProfileLoading] = useState(false);
  const [profileMsg, setProfileMsg] = useState("");
  const [profileError, setProfileError] = useState("");

  // Password form
  const [passwords, setPasswords] = useState({ current: "", newPw: "", confirm: "" });
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMsg, setPwMsg] = useState("");
  const [pwError, setPwError] = useState("");
  const [showPws, setShowPws] = useState({ current: false, new: false, confirm: false });

  // Delete account
  const [deletePassword, setDeletePassword] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

  // Populate form from user
  useEffect(() => {
    if (user) {
      setProfile({
        name: user.name || "",
        phone: user.phone || "",
        hospital_name: user.hospital_name || "",
        hospital_address: user.hospital_address || "",
        city: user.city || "",
        state: user.state || "",
        country: user.country || "",
        specialization: user.specialization || "Neurologist",
        years_of_experience: user.years_of_experience || 0,
      });
    }
  }, [user]);

  const handleProfileSave = async (e) => {
    e.preventDefault();
    setProfileMsg("");
    setProfileError("");
    setProfileLoading(true);
    try {
      await updateProfile(profile);
      setProfileMsg("Profile updated successfully.");
    } catch (err) {
      setProfileError(err.response?.data?.detail || "Failed to update profile.");
    } finally {
      setProfileLoading(false);
    }
  };

  const handlePasswordChange = async (e) => {
    e.preventDefault();
    setPwMsg("");
    setPwError("");
    if (passwords.newPw !== passwords.confirm) return setPwError("New passwords do not match.");
    if (passwords.newPw.length < 8) return setPwError("New password must be at least 8 characters.");
    setPwLoading(true);
    try {
      await changePassword({ current_password: passwords.current, new_password: passwords.newPw });
      setPwMsg("Password changed successfully.");
      setPasswords({ current: "", newPw: "", confirm: "" });
    } catch (err) {
      setPwError(err.response?.data?.detail || "Failed to change password.");
    } finally {
      setPwLoading(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    setDeleteError("");
    setDeleteLoading(true);
    try {
      await deleteAccount({ password: deletePassword });
      logout();
      navigate("/login");
    } catch (err) {
      setDeleteError(err.response?.data?.detail || "Failed to delete account.");
    } finally {
      setDeleteLoading(false);
    }
  };

  const tabs = [
    { id: "profile", label: "Profile" },
    { id: "security", label: "Security" },
    { id: "account", label: "Account" },
  ];

  const initials = (profile.name || user?.name || "DR")
    .split(" ").filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase() || "").join("") || "DR";

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold text-white">Settings</h1>
        <p className="text-slate-400 text-sm mt-1">Manage your profile, security, and account preferences.</p>
      </div>

      {/* Verification Status Banner */}
      {user?.verification_status !== "verified" && (
        <div className={`rounded-xl border p-4 ${
          user?.verification_status === "rejected"
            ? "border-red-500/30 bg-red-500/10"
            : "border-amber-500/30 bg-amber-500/10"
        }`}>
          <div className="flex items-start gap-3">
            <svg className={`h-5 w-5 mt-0.5 ${user?.verification_status === "rejected" ? "text-red-400" : "text-amber-400"}`}
              viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0Z" />
            </svg>
            <div>
              <p className={`text-sm font-semibold ${user?.verification_status === "rejected" ? "text-red-300" : "text-amber-300"}`}>
                {user?.verification_status === "rejected" ? "Registration Rejected" : "Account Pending Verification"}
              </p>
              <p className={`text-xs mt-1 ${user?.verification_status === "rejected" ? "text-red-400/80" : "text-amber-400/80"}`}>
                {user?.verification_status === "rejected"
                  ? "Your registration has been rejected. Please contact the administrator for more information."
                  : "An administrator is reviewing your credentials. You'll be able to upload scans once approved."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 rounded-xl border border-slate-700/60 bg-slate-800/40 p-1">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`flex-1 rounded-lg px-4 py-2.5 text-sm font-medium transition ${
              activeTab === tab.id
                ? "bg-teal-600 text-white shadow"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Profile Tab */}
      {activeTab === "profile" && (
        <Section title="Profile Information" description="Update your professional information. All changes are saved to the database.">
          {/* Avatar and status */}
          <div className="flex items-center gap-4 mb-6 pb-6 border-b border-slate-700/60">
            <div className="h-16 w-16 rounded-full bg-gradient-to-br from-teal-600 to-teal-800 flex items-center justify-center text-xl font-bold text-white border-2 border-teal-500/40">
              {initials}
            </div>
            <div>
              <div className="text-white font-semibold">{user?.name || "Doctor"}</div>
              <div className="text-slate-400 text-sm">{user?.email}</div>
              <div className="mt-1.5">
                <StatusBadge status={user?.verification_status} />
              </div>
            </div>
          </div>

          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormInput label="Full Name" value={profile.name}
                onChange={(e) => setProfile(p => ({ ...p, name: e.target.value }))} placeholder="Dr. Jane Smith" />
              <FormInput label="Phone Number" type="tel" value={profile.phone}
                onChange={(e) => setProfile(p => ({ ...p, phone: e.target.value }))} placeholder="+1 234 567 8900" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">Specialization</label>
                <select
                  value={profile.specialization}
                  onChange={(e) => setProfile(p => ({ ...p, specialization: e.target.value }))}
                  className="w-full rounded-xl border border-slate-600 bg-slate-900/50 px-4 py-3 text-sm text-white outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/50 transition"
                >
                  {SPECIALIZATIONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
              <FormInput label="Years of Experience" type="number" min="0" max="60"
                value={profile.years_of_experience}
                onChange={(e) => setProfile(p => ({ ...p, years_of_experience: parseInt(e.target.value, 10) || 0 }))} />
            </div>
            <FormInput label="Hospital / Clinic Name" value={profile.hospital_name}
              onChange={(e) => setProfile(p => ({ ...p, hospital_name: e.target.value }))} placeholder="City General Hospital" />
            <FormInput label="Hospital Address" value={profile.hospital_address}
              onChange={(e) => setProfile(p => ({ ...p, hospital_address: e.target.value }))} placeholder="123 Medical Center Dr." />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormInput label="City" value={profile.city}
                onChange={(e) => setProfile(p => ({ ...p, city: e.target.value }))} placeholder="New York" />
              <FormInput label="State" value={profile.state}
                onChange={(e) => setProfile(p => ({ ...p, state: e.target.value }))} placeholder="NY" />
              <FormInput label="Country" value={profile.country}
                onChange={(e) => setProfile(p => ({ ...p, country: e.target.value }))} placeholder="USA" />
            </div>

            {profileMsg && <div className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-400">{profileMsg}</div>}
            {profileError && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">{profileError}</div>}

            <div className="flex justify-end pt-2">
              <button type="submit" disabled={profileLoading}
                className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-60 transition">
                {profileLoading ? "Saving…" : "Save Changes"}
              </button>
            </div>
          </form>

          {/* Read-only fields */}
          <div className="mt-6 pt-6 border-t border-slate-700/60 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wider mb-1">Email</label>
              <div className="text-sm text-slate-300">{user?.email}</div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-500 uppercase tracking-wider mb-1">Medical Registration No.</label>
              <div className="text-sm text-slate-300">{user?.medical_registration_number || "—"}</div>
            </div>
          </div>
        </Section>
      )}

      {/* Security Tab */}
      {activeTab === "security" && (
        <Section title="Change Password" description="Update your password. You'll need your current password to confirm.">
          <form onSubmit={handlePasswordChange} className="space-y-4">
            {["current", "new", "confirm"].map((key) => (
              <div key={key}>
                <label className="block text-sm font-medium text-slate-300 mb-1.5">
                  {key === "current" ? "Current Password" : key === "new" ? "New Password" : "Confirm New Password"}
                </label>
                <div className="relative">
                  <input
                    type={showPws[key] ? "text" : "password"}
                    required
                    value={passwords[key === "new" ? "newPw" : key]}
                    onChange={(e) => setPasswords(p => ({ ...p, [key === "new" ? "newPw" : key]: e.target.value }))}
                    className="w-full rounded-xl border border-slate-600 bg-slate-900/50 px-4 py-3 pr-20 text-sm text-white placeholder-slate-500 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/50 transition"
                    placeholder="••••••••"
                  />
                  <button type="button" onClick={() => setShowPws(p => ({ ...p, [key]: !p[key] }))}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-500 hover:text-slate-300 transition">
                    {showPws[key] ? "Hide" : "Show"}
                  </button>
                </div>
              </div>
            ))}

            {pwMsg && <div className="rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-400">{pwMsg}</div>}
            {pwError && <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">{pwError}</div>}

            <div className="flex justify-end">
              <button type="submit" disabled={pwLoading}
                className="rounded-xl bg-teal-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 disabled:opacity-60 transition">
                {pwLoading ? "Changing…" : "Change Password"}
              </button>
            </div>
          </form>
        </Section>
      )}

      {/* Account Tab */}
      {activeTab === "account" && (
        <div className="space-y-6">
          <Section title="Account Information">
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-y-4 gap-x-6">
              {[
                ["Account Role", user?.role === "admin" ? "Administrator" : "Doctor"],
                ["Verification Status", <StatusBadge key="s" status={user?.verification_status} />],
                ["Account Status", user?.is_active ? <span key="a" className="text-green-400 text-sm font-medium">Active</span> : <span key="i" className="text-red-400 text-sm font-medium">Inactive</span>],
                ["Member Since", user?.created_at ? new Date(user.created_at).toLocaleDateString([], { year: "numeric", month: "long", day: "numeric" }) : "—"],
              ].map(([label, value]) => (
                <div key={label}>
                  <dt className="text-xs font-medium text-slate-500 uppercase tracking-wider mb-1">{label}</dt>
                  <dd className="text-sm text-slate-300">{value}</dd>
                </div>
              ))}
            </dl>
          </Section>

          <div className="rounded-2xl border border-red-500/30 bg-red-500/5 p-6 shadow-lg">
            <h2 className="text-lg font-semibold text-red-400 mb-1">Danger Zone</h2>
            <p className="text-sm text-slate-400 mb-5">
              Permanently delete your account, all predictions, reports, and associated files.
              This action cannot be undone.
            </p>

            {!showDeleteConfirm ? (
              <button
                onClick={() => setShowDeleteConfirm(true)}
                className="rounded-xl border border-red-500/40 bg-red-500/10 px-5 py-2.5 text-sm font-semibold text-red-400 hover:bg-red-500/20 transition"
              >
                Delete My Account
              </button>
            ) : (
              <form onSubmit={handleDeleteAccount} className="space-y-4">
                <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
                  <strong>Warning:</strong> This will permanently delete your account and all associated data.
                  This cannot be undone.
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-300 mb-1.5">
                    Enter your password to confirm
                  </label>
                  <input
                    type="password"
                    required
                    value={deletePassword}
                    onChange={(e) => setDeletePassword(e.target.value)}
                    className="w-full rounded-xl border border-red-500/40 bg-slate-900/50 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-red-500 focus:ring-1 focus:ring-red-500/50 transition"
                    placeholder="Your current password"
                  />
                </div>
                {deleteError && (
                  <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">{deleteError}</div>
                )}
                <div className="flex gap-3">
                  <button type="button" onClick={() => { setShowDeleteConfirm(false); setDeletePassword(""); setDeleteError(""); }}
                    className="flex-1 rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-700 transition">
                    Cancel
                  </button>
                  <button type="submit" disabled={deleteLoading}
                    className="flex-1 rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 disabled:opacity-60 transition">
                    {deleteLoading ? "Deleting…" : "Permanently Delete Account"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
