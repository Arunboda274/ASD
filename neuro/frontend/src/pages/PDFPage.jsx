import React, { useState } from "react";

export default function PDFPage() {
  const [zoom, setZoom] = useState(1);

  return (
    <div className="max-w-6xl mx-auto py-8">
      <h1 className="text-2xl font-semibold mb-4">PDF Manager</h1>

      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
        <aside className="lg:col-span-1 bg-white rounded-lg p-4 shadow-sm">
          <h3 className="font-semibold mb-3">Tools</h3>
          <div className="space-y-2">
            <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-50">Download</button>
            <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-50">Merge</button>
            <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-50">Split</button>
            <button className="w-full text-left px-3 py-2 rounded-md hover:bg-slate-50">Annotate</button>
          </div>
        </aside>

        <section className="lg:col-span-3 bg-white rounded-lg p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <button onClick={() => setZoom((z) => Math.max(0.5, z - 0.1))} className="px-3 py-1 bg-slate-100 rounded">-</button>
              <div className="px-3 py-1 rounded">{Math.round(zoom * 100)}%</div>
              <button onClick={() => setZoom((z) => Math.min(3, z + 0.1))} className="px-3 py-1 bg-slate-100 rounded">+</button>
            </div>
            <div className="flex items-center gap-2">
              <button className="px-3 py-1 bg-indigo-600 text-white rounded">Download</button>
            </div>
          </div>

          <div className="border rounded-md overflow-hidden">
            <div className="h-[480px] bg-slate-50 flex items-center justify-center text-slate-400">
              <div style={{ transform: `scale(${zoom})` }} className="transform origin-center">
                <div className="w-[600px] h-[820px] bg-white shadow-inner border border-slate-200 flex items-center justify-center">PDF Preview</div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
