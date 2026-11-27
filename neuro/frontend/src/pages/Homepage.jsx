import React from "react";
import { Link } from "react-router-dom";

export default function Homepage() {
  return (
    <div className="max-w-7xl mx-auto py-12">
      <section className="bg-gradient-to-r from-indigo-600 to-pink-500 text-white rounded-2xl p-12 shadow-lg">
        <div className="max-w-4xl">
          <h1 className="text-4xl font-extrabold mb-4">Fast, private fMRI insights — powered by ML</h1>
          <p className="mb-6 text-lg opacity-90">Upload scans, run explainable AI models, and generate clinician-ready reports in minutes.</p>
          <div className="flex gap-3">
            <Link to="/uploads" className="px-5 py-3 bg-white/90 text-indigo-700 rounded-md font-semibold">Start Upload</Link>
            <Link to="/pdf" className="px-5 py-3 border border-white/30 rounded-md">Open PDF Manager</Link>
          </div>
        </div>
      </section>

      <section className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-6 bg-white rounded-lg shadow-sm">
          <h3 className="font-semibold mb-2">Explainable Models</h3>
          <p className="text-sm text-slate-600">Grad-CAM overlays and confidence metrics for every prediction.</p>
        </div>
        <div className="p-6 bg-white rounded-lg shadow-sm">
          <h3 className="font-semibold mb-2">Secure Storage</h3>
          <p className="text-sm text-slate-600">Encrypted storage and role-based access control.</p>
        </div>
        <div className="p-6 bg-white rounded-lg shadow-sm">
          <h3 className="font-semibold mb-2">Clinical Reports</h3>
          <p className="text-sm text-slate-600">One-click PDF reports with annotations and export options.</p>
        </div>
      </section>

      <section className="mt-10">
        <h2 className="text-2xl font-semibold mb-4">Recent Activity</h2>
        <div className="bg-white rounded-lg shadow-sm p-4">
          <ul className="space-y-3 text-sm text-slate-700">
            <li>Prediction #438 — <span className="text-slate-500">High confidence</span></li>
            <li>Uploaded scan: patient_2031.nii — <span className="text-slate-500">2m ago</span></li>
            <li>Report generated: report_438.pdf — <span className="text-slate-500">10m ago</span></li>
          </ul>
        </div>
      </section>
    </div>
  );
}
