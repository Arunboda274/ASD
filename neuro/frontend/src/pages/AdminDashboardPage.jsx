import { useEffect, useState, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import {
  getAdminAnalytics,
  listDoctors,
  countDoctors,
  verifyDoctor,
  updateDoctorStatus,
  deleteDoctor,
  getDoctorStats,
} from "../api/admin";
import {
  BarChart, Bar, PieChart, Pie, Cell, LineChart, Line,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend,
} from "recharts";

// ─── Small helpers ─────────────────────────────────────────────────────────────
function StatCard({ label, value, color = "slate", icon }) {
  const c = {
    teal: "border-teal-500/30 bg-teal-500/10 text-teal-400",
    amber: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    red: "border-red-500/30 bg-red-500/10 text-red-400",
    green: "border-green-500/30 bg-green-500/10 text-green-400",
    slate: "border-slate-500/30 bg-slate-500/10 text-slate-400",
    blue: "border-blue-500/30 bg-blue-500/10 text-blue-400",
  };
  return (
    <div className={`rounded-2xl border p-4 ${c[color]}`}>
      <div className="text-xs font-semibold uppercase tracking-widest opacity-70 mb-2">{label}</div>
      <div className="text-3xl font-bold text-white">{value ?? "—"}</div>
    </div>
  );
}

function StatusBadge({ status }) {
  const map = {
    pending: "bg-amber-500/20 text-amber-400 border-amber-500/30",
    verified: "bg-green-500/20 text-green-400 border-green-500/30",
    rejected: "bg-red-500/20 text-red-400 border-red-500/30",
  };
  return (
    <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-semibold ${map[status] || map.pending}`}>
      {status}
    </span>
  );
}

function ConfirmModal({ title, message, onConfirm, onCancel, confirmLabel = "Confirm", danger = false, children }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="w-full max-w-md rounded-2xl border border-slate-700 bg-slate-800 p-6 shadow-2xl">
        <h3 className="text-lg font-bold text-white mb-2">{title}</h3>
        <p className="text-sm text-slate-400 mb-4">{message}</p>
        {children}
        <div className="flex gap-3 mt-4">
          <button onClick={onCancel}
            className="flex-1 rounded-xl border border-slate-600 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-slate-700 transition">
            Cancel
          </button>
          <button onClick={onConfirm}
            className={`flex-1 rounded-xl px-4 py-2.5 text-sm font-semibold text-white transition ${danger ? "bg-red-600 hover:bg-red-500" : "bg-teal-600 hover:bg-teal-500"}`}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export default function AdminDashboardPage({ initialTab = "overview" }) {
  const navigate = useNavigate();
  const [tab, setTab] = useState(initialTab);
  const [analytics, setAnalytics] = useState(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);

  // Doctor management state
  const [doctors, setDoctors] = useState([]);
  const [doctorsLoading, setDoctorsLoading] = useState(false);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 15;
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [filterActive, setFilterActive] = useState("");
  const [searchInput, setSearchInput] = useState("");

  // Modal state
  const [verifyModal, setVerifyModal] = useState(null); // { doctorId, action, name }
  const [rejectReason, setRejectReason] = useState("");
  const [deleteModal, setDeleteModal] = useState(null); // { doctorId, name }
  const [actionLoading, setActionLoading] = useState(false);
  const [actionMsg, setActionMsg] = useState("");

  // Doctor detail drawer
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [doctorStats, setDoctorStats] = useState(null);

  // Load analytics
  useEffect(() => {
    getAdminAnalytics()
      .then(setAnalytics)
      .catch(() => {})
      .finally(() => setAnalyticsLoading(false));
  }, []);

  // Load doctors
  const loadDoctors = useCallback(async (newPage = 0, newSearch = search, newStatus = filterStatus, newActive = filterActive) => {
    setDoctorsLoading(true);
    try {
      const [data, countData] = await Promise.all([
        listDoctors({ skip: newPage * PAGE_SIZE, limit: PAGE_SIZE, search: newSearch, verification_status: newStatus, is_active: newActive }),
        countDoctors({ search: newSearch, verification_status: newStatus, is_active: newActive }),
      ]);
      setDoctors(data);
      setTotalCount(countData.count);
      setPage(newPage);
    } catch (e) {
      console.error(e);
    } finally {
      setDoctorsLoading(false);
    }
  }, [search, filterStatus, filterActive]);

  useEffect(() => {
    if (tab === "doctors") loadDoctors(0);
  }, [tab]);

  const handleSearch = (e) => {
    e.preventDefault();
    setSearch(searchInput);
    loadDoctors(0, searchInput, filterStatus, filterActive);
  };

  const handleFilterChange = (key, value) => {
    if (key === "status") {
      setFilterStatus(value);
      loadDoctors(0, search, value, filterActive);
    } else {
      setFilterActive(value);
      loadDoctors(0, search, filterStatus, value);
    }
  };

  // Verify action
  const handleVerify = async () => {
    if (!verifyModal) return;
    setActionLoading(true);
    try {
      await verifyDoctor(verifyModal.doctorId, { action: verifyModal.action, rejection_reason: rejectReason || undefined });
      setActionMsg(`Doctor ${verifyModal.action === "approve" ? "approved" : "rejected"} successfully.`);
      setVerifyModal(null);
      setRejectReason("");
      loadDoctors(page);
      getAdminAnalytics().then(setAnalytics).catch(() => {});
    } catch (err) {
      setActionMsg(err.response?.data?.detail || "Action failed.");
    } finally {
      setActionLoading(false);
    }
  };

  // Toggle active
  const handleToggleActive = async (doctorId, currentActive) => {
    setActionLoading(true);
    try {
      await updateDoctorStatus(doctorId, !currentActive);
      setActionMsg(`Doctor ${!currentActive ? "activated" : "deactivated"}.`);
      loadDoctors(page);
    } catch (err) {
      setActionMsg(err.response?.data?.detail || "Action failed.");
    } finally {
      setActionLoading(false);
    }
  };

  // Delete doctor
  const handleDelete = async () => {
    if (!deleteModal) return;
    setActionLoading(true);
    try {
      await deleteDoctor(deleteModal.doctorId);
      setActionMsg("Doctor account deleted.");
      setDeleteModal(null);
      loadDoctors(page);
      getAdminAnalytics().then(setAnalytics).catch(() => {});
    } catch (err) {
      setActionMsg(err.response?.data?.detail || "Delete failed.");
    } finally {
      setActionLoading(false);
    }
  };

  // Open doctor detail
  const openDoctorDetail = async (doctor) => {
    setSelectedDoctor(doctor);
    setDoctorStats(null);
    try {
      const stats = await getDoctorStats(doctor.id);
      setDoctorStats(stats);
    } catch {}
  };

  const tabs = [
    { id: "overview", label: "Overview" },
    { id: "doctors", label: "Doctors" },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">Admin Dashboard</h1>
        <p className="text-slate-400 text-sm mt-1">Manage doctors and monitor platform analytics.</p>
      </div>

      {/* Action message */}
      {actionMsg && (
        <div className="rounded-xl border border-green-500/30 bg-green-500/10 px-4 py-3 text-sm text-green-400 flex items-center justify-between">
          {actionMsg}
          <button onClick={() => setActionMsg("")} className="text-green-600 hover:text-green-400 ml-4">✕</button>
        </div>
      )}

      {/* Tabs */}
      <div className="flex gap-1 rounded-xl border border-slate-700/60 bg-slate-800/40 p-1 w-fit">
        {tabs.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`rounded-lg px-5 py-2 text-sm font-medium transition ${tab === t.id ? "bg-teal-600 text-white shadow" : "text-slate-400 hover:text-slate-200"}`}>
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Overview Tab ── */}
      {tab === "overview" && (
        <div className="space-y-6">
          {analyticsLoading ? (
            <div className="text-slate-400 text-sm">Loading analytics…</div>
          ) : analytics ? (
            <>
              {/* Summary cards */}
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatCard label="Total Doctors" value={analytics.total_doctors} color="teal" />
                <StatCard label="Verified" value={analytics.verified_doctors} color="green" />
                <StatCard label="Pending" value={analytics.pending_doctors} color="amber" />
                <StatCard label="Rejected" value={analytics.rejected_doctors} color="red" />
              </div>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <StatCard label="Active Doctors" value={analytics.active_doctors} color="blue" />
                <StatCard label="Inactive" value={analytics.inactive_doctors} color="slate" />
                <StatCard label="Total Predictions" value={analytics.total_predictions} color="teal" />
                <StatCard label="Total Scans" value={analytics.total_scans} color="slate" />
              </div>

              {/* ASD vs Control */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 rounded-2xl border border-slate-700/60 bg-slate-800/40 p-5">
                  <h2 className="text-sm font-semibold text-slate-300 mb-4">Prediction Trend (Last 30 Days)</h2>
                  {analytics.prediction_trend?.length > 0 ? (
                    <ResponsiveContainer width="100%" height={200}>
                      <LineChart data={analytics.prediction_trend}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                        <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => v.slice(5)} />
                        <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                        <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                        <Line type="monotone" dataKey="asd" stroke="#ef4444" strokeWidth={2} dot={false} name="ASD" />
                        <Line type="monotone" dataKey="control" stroke="#10b981" strokeWidth={2} dot={false} name="Control" />
                        <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
                      </LineChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-48 flex items-center justify-center text-slate-500 text-sm">No prediction data yet.</div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-5">
                  <h2 className="text-sm font-semibold text-slate-300 mb-4">ASD vs Control Distribution</h2>
                  {analytics.total_predictions > 0 ? (
                    <ResponsiveContainer width="100%" height={200}>
                      <PieChart>
                        <Pie
                          data={[
                            { name: "ASD", value: analytics.asd_predictions, color: "#ef4444" },
                            { name: "Control", value: analytics.control_predictions, color: "#10b981" },
                          ]}
                          cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={3} dataKey="value"
                        >
                          {[{ color: "#ef4444" }, { color: "#10b981" }].map((entry, i) => (
                            <Cell key={i} fill={entry.color} />
                          ))}
                        </Pie>
                        <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                        <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
                      </PieChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="h-48 flex items-center justify-center text-slate-500 text-sm">No predictions yet.</div>
                  )}
                </div>
              </div>

              {/* Doctor registration trend */}
              <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-5">
                <h2 className="text-sm font-semibold text-slate-300 mb-4">Doctor Registrations (Last 30 Days)</h2>
                {analytics.registration_trend?.length > 0 ? (
                  <ResponsiveContainer width="100%" height={160}>
                    <BarChart data={analytics.registration_trend} barSize={16}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                      <XAxis dataKey="date" tick={{ fill: "#94a3b8", fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={(v) => v.slice(5)} />
                      <YAxis tick={{ fill: "#94a3b8", fontSize: 10 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                      <Bar dataKey="count" fill="#0d9488" name="Registrations" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div className="h-32 flex items-center justify-center text-slate-500 text-sm">No registrations in the last 30 days.</div>
                )}
              </div>

              {/* Quick action: view pending */}
              {analytics.pending_doctors > 0 && (
                <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 p-5 flex items-center justify-between gap-4">
                  <div>
                    <p className="text-amber-300 font-semibold text-sm">
                      {analytics.pending_doctors} doctor{analytics.pending_doctors > 1 ? "s" : ""} awaiting verification
                    </p>
                    <p className="text-amber-400/70 text-xs mt-1">Review and approve or reject registrations.</p>
                  </div>
                  <button onClick={() => { setTab("doctors"); setFilterStatus("pending"); loadDoctors(0, "", "pending", ""); }}
                    className="flex-shrink-0 rounded-xl bg-amber-500 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-400 transition">
                    Review Now
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="text-slate-400 text-sm">Could not load analytics.</div>
          )}
        </div>
      )}

      {/* ── Doctors Tab ── */}
      {tab === "doctors" && (
        <div className="space-y-4">
          {/* Filters */}
          <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-4 flex flex-wrap gap-3 items-end">
            <form onSubmit={handleSearch} className="flex gap-2 flex-1 min-w-56">
              <input
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search by name, email, hospital…"
                className="flex-1 rounded-xl border border-slate-600 bg-slate-900/50 px-4 py-2.5 text-sm text-white placeholder-slate-500 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/50 transition"
              />
              <button type="submit" className="rounded-xl bg-teal-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-teal-500 transition">
                Search
              </button>
            </form>
            <select value={filterStatus} onChange={(e) => handleFilterChange("status", e.target.value)}
              className="rounded-xl border border-slate-600 bg-slate-900/50 px-3 py-2.5 text-sm text-white outline-none focus:border-teal-500 transition">
              <option value="">All Statuses</option>
              <option value="pending">Pending</option>
              <option value="verified">Verified</option>
              <option value="rejected">Rejected</option>
            </select>
            <select value={filterActive} onChange={(e) => handleFilterChange("active", e.target.value)}
              className="rounded-xl border border-slate-600 bg-slate-900/50 px-3 py-2.5 text-sm text-white outline-none focus:border-teal-500 transition">
              <option value="">All Active Status</option>
              <option value="true">Active</option>
              <option value="false">Inactive</option>
            </select>
            {(search || filterStatus || filterActive) && (
              <button onClick={() => { setSearch(""); setSearchInput(""); setFilterStatus(""); setFilterActive(""); loadDoctors(0, "", "", ""); }}
                className="text-xs text-slate-400 hover:text-slate-200 transition">
                Clear filters
              </button>
            )}
          </div>

          {/* Results summary */}
          <div className="text-xs text-slate-500 px-1">
            {doctorsLoading ? "Loading…" : `${totalCount} doctor${totalCount !== 1 ? "s" : ""} found`}
          </div>

          {/* Table */}
          <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-slate-700/60 text-xs text-slate-500 uppercase tracking-wide">
                    <th className="px-4 py-3 text-left">Doctor</th>
                    <th className="px-4 py-3 text-left">Hospital</th>
                    <th className="px-4 py-3 text-left">Specialization</th>
                    <th className="px-4 py-3 text-left">MRN</th>
                    <th className="px-4 py-3 text-left">Status</th>
                    <th className="px-4 py-3 text-left">Active</th>
                    <th className="px-4 py-3 text-left">Registered</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {doctorsLoading ? (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500 text-sm">Loading…</td></tr>
                  ) : doctors.length === 0 ? (
                    <tr><td colSpan={8} className="px-4 py-8 text-center text-slate-500 text-sm">No doctors found.</td></tr>
                  ) : doctors.map((doc, i) => (
                    <tr key={doc.id} className={`border-b border-slate-700/40 hover:bg-slate-700/20 transition ${i % 2 === 0 ? "" : "bg-slate-800/20"}`}>
                      <td className="px-4 py-3">
                        <button onClick={() => openDoctorDetail(doc)} className="text-left hover:text-teal-400 transition">
                          <div className="font-medium text-white">{doc.name}</div>
                          <div className="text-xs text-slate-500">{doc.email}</div>
                        </button>
                      </td>
                      <td className="px-4 py-3 text-slate-300 text-xs">{doc.hospital_name || "—"}</td>
                      <td className="px-4 py-3 text-slate-300 text-xs">{doc.specialization || "—"}</td>
                      <td className="px-4 py-3 font-mono text-slate-400 text-xs">{doc.medical_registration_number || "—"}</td>
                      <td className="px-4 py-3"><StatusBadge status={doc.verification_status} /></td>
                      <td className="px-4 py-3">
                        <button onClick={() => handleToggleActive(doc.id, doc.is_active)} disabled={actionLoading}
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold border transition ${doc.is_active ? "border-green-500/30 bg-green-500/15 text-green-400 hover:bg-red-500/15 hover:text-red-400" : "border-red-500/30 bg-red-500/15 text-red-400 hover:bg-green-500/15 hover:text-green-400"}`}>
                          {doc.is_active ? "Active" : "Inactive"}
                        </button>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-500">
                        {doc.created_at ? new Date(doc.created_at).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-4 py-3 text-right">
                        <div className="flex items-center gap-1 justify-end">
                          {doc.verification_status === "pending" && (
                            <>
                              <button onClick={() => setVerifyModal({ doctorId: doc.id, action: "approve", name: doc.name })}
                                className="rounded-lg bg-green-600/20 border border-green-500/30 px-2.5 py-1 text-xs font-semibold text-green-400 hover:bg-green-600/40 transition">
                                Approve
                              </button>
                              <button onClick={() => setVerifyModal({ doctorId: doc.id, action: "reject", name: doc.name })}
                                className="rounded-lg bg-red-600/20 border border-red-500/30 px-2.5 py-1 text-xs font-semibold text-red-400 hover:bg-red-600/40 transition">
                                Reject
                              </button>
                            </>
                          )}
                          {doc.verification_status === "rejected" && (
                            <button onClick={() => setVerifyModal({ doctorId: doc.id, action: "approve", name: doc.name })}
                              className="rounded-lg bg-green-600/20 border border-green-500/30 px-2.5 py-1 text-xs font-semibold text-green-400 hover:bg-green-600/40 transition">
                              Approve
                            </button>
                          )}
                          <button onClick={() => setDeleteModal({ doctorId: doc.id, name: doc.name })}
                            className="rounded-lg bg-red-600/20 border border-red-500/30 px-2.5 py-1 text-xs font-semibold text-red-400 hover:bg-red-600/40 transition">
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination */}
          {totalCount > PAGE_SIZE && (
            <div className="flex items-center justify-between pt-2">
              <span className="text-xs text-slate-500">
                Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount}
              </span>
              <div className="flex gap-2">
                <button disabled={page === 0} onClick={() => loadDoctors(page - 1)}
                  className="rounded-xl border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700 disabled:opacity-40 transition">
                  ← Previous
                </button>
                <button disabled={(page + 1) * PAGE_SIZE >= totalCount} onClick={() => loadDoctors(page + 1)}
                  className="rounded-xl border border-slate-600 px-4 py-2 text-sm text-slate-300 hover:bg-slate-700 disabled:opacity-40 transition">
                  Next →
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ── Verify Modal ── */}
      {verifyModal && (
        <ConfirmModal
          title={verifyModal.action === "approve" ? "Approve Doctor Registration" : "Reject Doctor Registration"}
          message={`${verifyModal.action === "approve" ? "Approve" : "Reject"} registration for ${verifyModal.name}?`}
          onConfirm={handleVerify}
          onCancel={() => { setVerifyModal(null); setRejectReason(""); }}
          confirmLabel={verifyModal.action === "approve" ? "Approve" : "Reject"}
          danger={verifyModal.action === "reject"}
        >
          {verifyModal.action === "reject" && (
            <div className="mt-3">
              <label className="block text-sm font-medium text-slate-300 mb-1.5">Rejection Reason (optional)</label>
              <textarea
                value={rejectReason}
                onChange={(e) => setRejectReason(e.target.value)}
                rows={3}
                className="w-full rounded-xl border border-slate-600 bg-slate-900/50 px-4 py-3 text-sm text-white placeholder-slate-500 outline-none focus:border-teal-500 focus:ring-1 focus:ring-teal-500/50 transition resize-none"
                placeholder="e.g. Invalid medical registration number…"
              />
            </div>
          )}
        </ConfirmModal>
      )}

      {/* ── Delete Modal ── */}
      {deleteModal && (
        <ConfirmModal
          title="Delete Doctor Account"
          message={`Permanently delete the account for ${deleteModal.name}? This will also delete all their predictions and reports. This cannot be undone.`}
          onConfirm={handleDelete}
          onCancel={() => setDeleteModal(null)}
          confirmLabel="Delete Permanently"
          danger
        />
      )}

      {/* ── Doctor Detail Drawer ── */}
      {selectedDoctor && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setSelectedDoctor(null)} />
          <div className="relative w-full max-w-sm bg-slate-900 border-l border-slate-700 h-full overflow-y-auto p-6">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-lg font-bold text-white">Doctor Profile</h3>
              <button onClick={() => setSelectedDoctor(null)} className="text-slate-400 hover:text-white transition">✕</button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center gap-3">
                <div className="h-12 w-12 rounded-full bg-gradient-to-br from-teal-600 to-teal-800 flex items-center justify-center text-lg font-bold text-white border border-teal-500/40 flex-shrink-0">
                  {(selectedDoctor.name || "?").split(" ").filter(Boolean).slice(0, 2).map(p => p[0]?.toUpperCase()).join("")}
                </div>
                <div>
                  <div className="font-semibold text-white">{selectedDoctor.name}</div>
                  <div className="text-xs text-slate-400">{selectedDoctor.email}</div>
                </div>
              </div>

              <StatusBadge status={selectedDoctor.verification_status} />

              {[
                ["Phone", selectedDoctor.phone],
                ["Specialization", selectedDoctor.specialization],
                ["Years Experience", selectedDoctor.years_of_experience],
                ["Medical Reg. No.", selectedDoctor.medical_registration_number],
                ["Hospital", selectedDoctor.hospital_name],
                ["Address", selectedDoctor.hospital_address],
                ["City", selectedDoctor.city],
                ["State", selectedDoctor.state],
                ["Country", selectedDoctor.country],
                ["Registered", selectedDoctor.created_at ? new Date(selectedDoctor.created_at).toLocaleDateString() : "—"],
              ].map(([label, value]) => (
                <div key={label} className="border-b border-slate-700/60 pb-2">
                  <div className="text-xs text-slate-500 uppercase tracking-wider mb-0.5">{label}</div>
                  <div className="text-sm text-slate-200">{value || "—"}</div>
                </div>
              ))}

              {/* Stats */}
              {doctorStats ? (
                <div className="rounded-xl border border-slate-700 bg-slate-800/60 p-4 space-y-2">
                  <h4 className="text-xs font-semibold text-slate-400 uppercase tracking-wider">Activity</h4>
                  {[
                    ["Total Predictions", doctorStats.total_predictions],
                    ["ASD Detected", doctorStats.asd_predictions],
                    ["Control / TD", doctorStats.control_predictions],
                    ["Predictions (7d)", doctorStats.recent_predictions_7d],
                  ].map(([label, value]) => (
                    <div key={label} className="flex justify-between text-sm">
                      <span className="text-slate-400">{label}</span>
                      <span className="text-white font-semibold">{value}</span>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="text-xs text-slate-500">Loading activity…</div>
              )}

              {/* Quick actions */}
              <div className="space-y-2 pt-2">
                {selectedDoctor.verification_status === "pending" && (
                  <button onClick={() => { setSelectedDoctor(null); setVerifyModal({ doctorId: selectedDoctor.id, action: "approve", name: selectedDoctor.name }); }}
                    className="w-full rounded-xl bg-green-600/20 border border-green-500/30 px-4 py-2.5 text-sm font-semibold text-green-400 hover:bg-green-600/40 transition">
                    Approve Registration
                  </button>
                )}
                {selectedDoctor.verification_status === "pending" && (
                  <button onClick={() => { setSelectedDoctor(null); setVerifyModal({ doctorId: selectedDoctor.id, action: "reject", name: selectedDoctor.name }); }}
                    className="w-full rounded-xl bg-red-600/20 border border-red-500/30 px-4 py-2.5 text-sm font-semibold text-red-400 hover:bg-red-600/40 transition">
                    Reject Registration
                  </button>
                )}
                <button onClick={() => handleToggleActive(selectedDoctor.id, selectedDoctor.is_active)}
                  className={`w-full rounded-xl border px-4 py-2.5 text-sm font-semibold transition ${selectedDoctor.is_active ? "border-red-500/30 bg-red-600/10 text-red-400 hover:bg-red-600/20" : "border-green-500/30 bg-green-600/10 text-green-400 hover:bg-green-600/20"}`}>
                  {selectedDoctor.is_active ? "Deactivate Account" : "Activate Account"}
                </button>
                <button onClick={() => { setSelectedDoctor(null); setDeleteModal({ doctorId: selectedDoctor.id, name: selectedDoctor.name }); }}
                  className="w-full rounded-xl bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-500 transition">
                  Delete Account
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
