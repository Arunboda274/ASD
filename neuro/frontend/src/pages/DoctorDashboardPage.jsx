import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { getHistory } from "../api/fmri";
import { generateReport, downloadReport } from "../api/reports";
import { useAuth } from "../context/AuthContext";
import {
  BarChart, Bar, PieChart, Pie, Cell,
  XAxis, YAxis, Tooltip, CartesianGrid, ResponsiveContainer, Legend,
} from "recharts";

function StatCard({ label, value, sub, color = "teal" }) {
  const colorMap = {
    teal: "border-teal-500/30 bg-teal-500/10 text-teal-400",
    amber: "border-amber-500/30 bg-amber-500/10 text-amber-400",
    red: "border-red-500/30 bg-red-500/10 text-red-400",
    slate: "border-slate-500/30 bg-slate-500/10 text-slate-400",
  };
  return (
    <div className={`rounded-2xl border p-5 ${colorMap[color]}`}>
      <div className="text-xs font-semibold uppercase tracking-widest opacity-70 mb-2">{label}</div>
      <div className="text-3xl font-bold text-white">{value}</div>
      {sub && <div className="text-xs mt-1 opacity-60">{sub}</div>}
    </div>
  );
}

export default function DoctorDashboardPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [history, setHistory] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getHistory({ limit: 100 }).then(setHistory).catch(() => {}).finally(() => setLoading(false));
  }, []);

  const totalScans = history.length;
  const asdCount = history.filter((h) => h.prediction === "ASD").length;
  const controlCount = totalScans - asdCount;

  // Last 7 days chart
  const weeklyData = (() => {
    const days = Array.from({ length: 7 }, (_, i) => {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - (6 - i));
      return { day: d.toLocaleDateString([], { weekday: "short" }), dateKey: d.toISOString().slice(0, 10), asd: 0, control: 0 };
    });
    history.forEach((item) => {
      const key = new Date(item.timestamp).toISOString().slice(0, 10);
      const match = days.find((d) => d.dateKey === key);
      if (match) { item.prediction === "ASD" ? match.asd++ : match.control++; }
    });
    return days;
  })();

  const pieData = [
    { name: "ASD", value: asdCount, color: "#ef4444" },
    { name: "Control / TD", value: controlCount, color: "#10b981" },
  ];

  const recentHistory = history.slice(0, 5);

  const verificationStatus = user?.verification_status;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-white">
          Welcome back, {(user?.name || "Doctor").split(" ")[0]}
        </h1>
        <p className="text-slate-400 text-sm mt-1">
          {new Date().toLocaleDateString([], { weekday: "long", year: "numeric", month: "long", day: "numeric" })}
        </p>
      </div>

      {/* Verification banner */}
      {verificationStatus !== "verified" && (
        <div className={`rounded-2xl border p-5 ${
          verificationStatus === "rejected"
            ? "border-red-500/30 bg-red-500/10"
            : "border-amber-500/30 bg-amber-500/10"
        }`}>
          <div className="flex items-start gap-3">
            <svg className={`h-5 w-5 mt-0.5 flex-shrink-0 ${verificationStatus === "rejected" ? "text-red-400" : "text-amber-400"}`}
              viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 9v4M12 17h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0Z" />
            </svg>
            <div>
              <p className={`text-sm font-semibold ${verificationStatus === "rejected" ? "text-red-300" : "text-amber-300"}`}>
                {verificationStatus === "rejected" ? "Registration Rejected" : "Account Pending Verification"}
              </p>
              <p className={`text-xs mt-1 ${verificationStatus === "rejected" ? "text-red-400/80" : "text-amber-400/80"}`}>
                {verificationStatus === "rejected"
                  ? "Your registration has been rejected. Contact the administrator for details."
                  : "An administrator is reviewing your credentials. Scan uploads are enabled after approval."}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <StatCard label="Total Scans" value={loading ? "—" : totalScans} sub="all time" color="teal" />
        <StatCard label="ASD Detected" value={loading ? "—" : asdCount} sub={totalScans ? `${Math.round(asdCount/totalScans*100)}%` : "0%"} color="red" />
        <StatCard label="Control / TD" value={loading ? "—" : controlCount} sub={totalScans ? `${Math.round(controlCount/totalScans*100)}%` : "0%"} color="amber" />
        <StatCard label="Specialization" value={user?.specialization || "—"} color="slate" />
      </div>

      {/* Charts */}
      {totalScans > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Weekly bar chart */}
          <div className="lg:col-span-2 rounded-2xl border border-slate-700/60 bg-slate-800/40 p-5">
            <h2 className="text-sm font-semibold text-slate-300 mb-4">Scans – Last 7 Days</h2>
            <ResponsiveContainer width="100%" height={200}>
              <BarChart data={weeklyData} barSize={16}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="day" tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fill: "#94a3b8", fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="asd" fill="#ef4444" name="ASD" radius={[4, 4, 0, 0]} />
                <Bar dataKey="control" fill="#10b981" name="Control" radius={[4, 4, 0, 0]} />
                <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
              </BarChart>
            </ResponsiveContainer>
          </div>

          {/* Pie chart */}
          <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-5">
            <h2 className="text-sm font-semibold text-slate-300 mb-4">Prediction Distribution</h2>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie data={pieData} cx="50%" cy="50%" innerRadius={55} outerRadius={80} paddingAngle={3} dataKey="value">
                  {pieData.map((entry) => <Cell key={entry.name} fill={entry.color} />)}
                </Pie>
                <Tooltip contentStyle={{ background: "#1e293b", border: "1px solid #334155", borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Recent activity */}
      <div className="rounded-2xl border border-slate-700/60 bg-slate-800/40 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-700/60">
          <h2 className="text-sm font-semibold text-slate-300">Recent Predictions</h2>
          <button onClick={() => navigate("/history")} className="text-xs text-teal-400 hover:text-teal-300 transition">
            View all →
          </button>
        </div>
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading…</div>
        ) : recentHistory.length === 0 ? (
          <div className="p-8 text-center">
            <p className="text-slate-400 text-sm mb-3">No scans analyzed yet.</p>
            <button
              onClick={() => navigate("/upload")}
              className="rounded-xl bg-teal-600 px-4 py-2 text-sm font-medium text-white hover:bg-teal-500 transition"
            >
              Upload your first scan
            </button>
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-slate-700/60 text-xs text-slate-500 uppercase tracking-wide">
                <th className="px-5 py-3 text-left">Patient ID</th>
                <th className="px-5 py-3 text-left">Prediction</th>
                <th className="px-5 py-3 text-left">ASD Probability</th>
                <th className="px-5 py-3 text-left">Date</th>
                <th className="px-5 py-3"></th>
              </tr>
            </thead>
            <tbody>
              {recentHistory.map((p, i) => (
                <tr key={p.id} className={`border-b border-slate-700/40 hover:bg-slate-700/20 transition ${i % 2 === 0 ? "" : "bg-slate-800/20"}`}>
                  <td className="px-5 py-3 font-mono text-slate-200">{p.patient_id}</td>
                  <td className="px-5 py-3">
                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-xs font-semibold ${
                      p.prediction === "ASD" ? "bg-red-500/15 text-red-400" : "bg-green-500/15 text-green-400"
                    }`}>{p.prediction}</span>
                  </td>
                  <td className="px-5 py-3 font-mono text-slate-300">
                    {Math.round((p.asd_probability ?? (p.prediction === "ASD" ? p.confidence : 1 - p.confidence)) * 100)}%
                  </td>
                  <td className="px-5 py-3 text-slate-500 text-xs">{new Date(p.timestamp).toLocaleDateString()}</td>
                  <td className="px-5 py-3 text-right">
                    <button onClick={() => navigate(`/history/${p.id}`)}
                      className="text-xs text-teal-400 hover:text-teal-300 transition">View</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Quick actions */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {[
          { label: "Upload fMRI Scan", desc: "Analyze a new scan", path: "/upload", color: "teal", icon: "M12 16V4m0 0l-4 4m4-4l4 4M4 19h16" },
          { label: "View History", desc: "Browse past analyses", path: "/history", color: "slate", icon: "M3 12a9 9 0 1 0 3-6.7M3 4v5h5M12 7v5l3 2" },
          { label: "Settings", desc: "Update your profile", path: "/settings", color: "slate", icon: "M12 9v3m0 0v3m0-3h3m-3 0H9" },
        ].map((item) => (
          <button
            key={item.label}
            onClick={() => navigate(item.path)}
            className="rounded-2xl border border-slate-700/60 bg-slate-800/40 p-5 text-left hover:bg-slate-700/40 transition group"
          >
            <div className={`h-9 w-9 rounded-xl flex items-center justify-center mb-3 ${item.color === "teal" ? "bg-teal-600/20 border border-teal-500/30" : "bg-slate-600/20 border border-slate-500/30"}`}>
              <svg className={`h-4 w-4 ${item.color === "teal" ? "text-teal-400" : "text-slate-400"}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d={item.icon} />
              </svg>
            </div>
            <div className="text-sm font-semibold text-white group-hover:text-teal-300 transition">{item.label}</div>
            <div className="text-xs text-slate-500 mt-0.5">{item.desc}</div>
          </button>
        ))}
      </div>
    </div>
  );
}
