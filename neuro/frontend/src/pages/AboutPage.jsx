import React from "react";

export default function AboutPage() {
  return (
    <div className="max-w-5xl mx-auto py-8">
      <section className="bg-white rounded-lg p-8 shadow-sm">
        <h1 className="text-3xl font-bold mb-2">About Us</h1>
        <p className="text-slate-600 mb-4">We build fast, explainable neuroimaging tools for clinicians and researchers.</p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mt-6">
          <div className="p-4 bg-slate-50 rounded">Research-driven</div>
          <div className="p-4 bg-slate-50 rounded">HIPAA-ready</div>
          <div className="p-4 bg-slate-50 rounded">Open science friendly</div>
        </div>

        <div className="mt-8">
          <h3 className="font-semibold mb-3">Technology Stack</h3>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="p-3 bg-white rounded shadow-sm">React</div>
            <div className="p-3 bg-white rounded shadow-sm">FastAPI</div>
            <div className="p-3 bg-white rounded shadow-sm">Tailwind CSS</div>
            <div className="p-3 bg-white rounded shadow-sm">MongoDB</div>
          </div>
        </div>

        <div className="mt-8">
          <h3 className="font-semibold mb-3">Team</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="p-4 bg-white rounded shadow-sm">
              <div className="font-semibold">Dr. Alex Smith</div>
              <div className="text-xs text-slate-500">Neuroscience Lead</div>
            </div>
            <div className="p-4 bg-white rounded shadow-sm">
              <div className="font-semibold">Sam Patel</div>
              <div className="text-xs text-slate-500">ML Engineer</div>
            </div>
            <div className="p-4 bg-white rounded shadow-sm">
              <div className="font-semibold">Jamie Lee</div>
              <div className="text-xs text-slate-500">Frontend</div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
