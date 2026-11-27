import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";

export default function HistoryChart({ predictions }) {
  if (predictions.length < 2) return null;

  const data = [...predictions]
    .reverse()
    .map((p) => ({
      timestamp: new Date(p.timestamp).toLocaleDateString(),
      confidence: Math.round(p.confidence * 100),
      prediction: p.prediction,
    }));

  return (
    <div className="rounded-xl bg-slate-800/50 border border-slate-700 p-6">
      <p className="text-xs font-semibold uppercase tracking-widest text-slate-400 mb-4">
        Confidence Trend
      </p>
      <ResponsiveContainer width="100%" height={220}>
        <LineChart data={data} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
          <CartesianGrid stroke="#1e293b" strokeDasharray="3 3" />
          <XAxis dataKey="timestamp" tick={{ fontSize: 11, fill: "#64748b" }} />
          <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: "#64748b" }} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#1e293b",
              border: "1px solid #334155",
              borderRadius: 8,
              fontSize: 12,
              color: "#e2e8f0",
            }}
            formatter={(value, name, props) => [`${value}%`, props.payload.prediction]}
          />
          <Line
            type="monotone"
            dataKey="confidence"
            stroke="#14b8a6"
            strokeWidth={2}
            dot={{ r: 3, fill: "#14b8a6" }}
            activeDot={{ r: 5 }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
