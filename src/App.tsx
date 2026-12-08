export default function App() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-8">
      <div className="max-w-lg w-full bg-slate-900 border border-slate-800 rounded-2xl p-8 space-y-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-emerald-400 to-teal-600 flex items-center justify-center font-extrabold text-slate-950 text-lg">
            Z
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight">ZAWIRA</h1>
            <p className="text-xs text-slate-400">Dual-Mode B2B Trade Escrow &amp; Settlement</p>
          </div>
        </div>
        <p className="text-sm text-slate-300">
          Phase 3 scaffold ready — Vite + React + TypeScript + Tailwind CSS v3 + viem + Arc Testnet ABIs wired.
        </p>
        <div className="font-mono-num text-xs bg-slate-950 border border-slate-800 rounded-lg p-3 text-emerald-400">
          Client Float Yield: $0.00 (Phase 1 VASP Ring-Fenced)
        </div>
      </div>
    </div>
  );
}
