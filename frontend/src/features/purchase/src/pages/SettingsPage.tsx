import React, { useState } from 'react';
import { SyncStatus } from '../types';
import {
  FileSpreadsheet,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Server,
  Code2,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  Zap,
  ShieldCheck,
} from 'lucide-react';
import { formatDateStr } from '../utils/slaCalculator';
import { APPS_SCRIPT_CODE } from '../data/appsScriptCode';

interface SettingsPageProps {
  syncStatus?: SyncStatus;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({
  syncStatus,
  onRefresh,
  isRefreshing,
}) => {
  const [testResult, setTestResult] = useState<string | null>(null);
  const [isTesting, setIsTesting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [showCode, setShowCode] = useState(false);

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(APPS_SCRIPT_CODE);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch (err) {
      console.error('Failed to copy', err);
    }
  };

  const handleTestConnection = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const res = await fetch('/api/test-connection', { method: 'POST' });
      const data = await res.json();
      if (data.success) {
        setTestResult(data.message || 'Connected and verified Supabase successfully!');
      } else {
        setTestResult(
          data.message || 'Connection failed. Check the Supabase URL and server secret key.'
        );
      }
    } catch (err: any) {
      setTestResult(`Connection check failed: ${err.message}`);
    } finally {
      setIsTesting(false);
    }
  };

  const tabsInfo = [
    { name: 'INDENT', cols: '24 cols (A:X)', desc: 'Purchase requisition lifecycle' },
    { name: 'MGMT1', cols: '4 cols (A:D)', desc: 'Management purchase approval gate' },
    { name: 'PO', cols: '23 cols (A:W)', desc: 'Supplier purchase order contracts' },
    { name: 'DELIVERY', cols: '30 cols (A:AD)', desc: 'Material lifting & transport tracking' },
    { name: 'LAB TESTING', cols: '16 cols (A:P)', desc: 'Refractory chemical & physical assay' },
    { name: 'BILTY RECEIVED', cols: '2 cols (A:B)', desc: 'Transport bilty / LR confirmation' },
    { name: 'MATERIAL RECEIPT', cols: '9 cols (A:I)', desc: 'Weighbridge gross/tare/net scale' },
    { name: 'Accounts', cols: '28 cols', desc: 'Audit workflow with weight slip number and Drive copy' },
    { name: 'TALLY', cols: '18 cols (A:R)', desc: 'Final posted ERP ledger entries' },
    { name: 'Order Cancel', cols: '3 cols (A:C)', desc: 'PO short-close and cancellations' },
  ];

  return (
    <div className="h-full flex flex-col bg-slate-50 p-6 space-y-4 overflow-y-auto max-w-5xl">
      {/* Sticky Header Block */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-2xs shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-indigo-600 flex items-center justify-center text-white shadow-sm shadow-indigo-200">
            <FileSpreadsheet className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-lg font-bold text-slate-800 leading-tight">
                Supabase Database Configuration
              </h1>
              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-mono font-bold bg-slate-100 text-slate-700 border border-slate-200">
                Persistent Sync
              </span>
            </div>
            <p className="text-xs text-slate-500 font-medium">
              Refrasynth Purchase FMS uses Supabase Postgres as its persistent source of truth
            </p>
          </div>
        </div>
      </div>

      {/* Connection Status Banner */}
      <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-2xs space-y-4 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div
              className={`w-3.5 h-3.5 rounded-full ring-4 ${
                syncStatus?.connected
                  ? 'bg-emerald-500 ring-emerald-100'
                  : 'bg-amber-500 ring-amber-100'
              }`}
            />
            <div>
              <div className="font-bold text-sm text-slate-800">
                {syncStatus?.connected
                  ? 'Active Supabase Database Connected'
                  : 'Operating in High-Fidelity Mock Seed Storage'}
              </div>
              <div className="text-xs text-slate-500">
                {syncStatus?.connected
                  ? 'All sidebar reads, writes and document uploads are routed through Supabase.'
                  : 'Add the Supabase URL and server secret key to enable database access.'}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleTestConnection}
              disabled={isTesting}
              className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs rounded-lg shadow-2xs px-3.5 py-2 cursor-pointer transition-colors"
            >
              <Server className="w-3.5 h-3.5 text-indigo-600" />
              <span>{isTesting ? 'Testing...' : 'Test Connection'}</span>
            </button>
            <button
              data-workspace-refresh onClick={onRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm shadow-indigo-200 px-3.5 py-2 cursor-pointer transition-colors disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>Refresh Database</span>
            </button>
          </div>
        </div>

        {testResult && (
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs text-slate-700 flex items-center gap-2 font-mono">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{testResult}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Connection Mode</div>
            <div className="font-mono font-semibold text-slate-800 mt-1 truncate">
              {syncStatus?.connected ? 'Live Supabase' : 'Legacy Fallback'}
            </div>
          </div>
          <div>
            <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Last Sync</div>
            <div className="font-mono text-slate-800 mt-1">
              {syncStatus?.lastSyncedAt
                ? formatDateStr(syncStatus.lastSyncedAt)
                : 'Just now'}
            </div>
          </div>
          <div>
            <div className="text-slate-400 text-xs font-semibold uppercase tracking-wider">Database</div>
            <div className="font-mono text-slate-800 mt-1">
              Rows 1–5 Meta/Header • Data starts at Row 6
            </div>
          </div>
        </div>
      </div>

      {false ? (
        <>
      {/* Legacy integration setup is retained in code but hidden from the Supabase UI. */}
      <div className="bg-white border-2 border-indigo-200 p-5 rounded-xl shadow-2xs space-y-4 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-indigo-50 text-indigo-600 rounded-xl shadow-xs">
              <Zap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-800">
                  Universal Google Apps Script (Zero-Redeploy • Auto-Adapts to New Tabs & Columns)
                </h3>
                <span className="px-2 py-0.5 bg-indigo-50 text-indigo-700 font-mono text-[10px] font-bold rounded-full border border-indigo-200">
                  v2.0 DYNAMIC
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Deploy this script <strong>only once</strong>. Any new tabs or columns added to your Google Sheet are detected automatically without redeploying.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleCopyCode}
              className="inline-flex items-center gap-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold text-xs rounded-lg shadow-sm shadow-indigo-200 px-4 py-2 cursor-pointer transition-colors"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-emerald-300" />
                  <span>Code Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Apps Script Code</span>
                </>
              )}
            </button>
            <button
              onClick={() => setShowCode(!showCode)}
              className="inline-flex items-center gap-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 font-semibold text-xs rounded-lg shadow-2xs px-3.5 py-2 cursor-pointer transition-colors"
            >
              <Code2 className="w-4 h-4 text-slate-500" />
              <span>{showCode ? 'Hide Code' : 'View Code'}</span>
              {showCode ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>

        {/* Step by step guide */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
              <span>Step-by-Step Setup Guide (Hindi)</span>
            </div>
            <ol className="list-decimal list-inside space-y-1 text-slate-600 leading-relaxed text-xs">
              <li>Apne Google Sheet ko kholein jisme <code>INDENT</code>, <code>PO</code>, <code>DELIVERY</code> aadi tabs hain.</li>
              <li>Top menu me <strong>Extensions &gt; Apps Script</strong> par click karein.</li>
              <li>Waha jo bhi purana code dikhe, usko delete karke upar ka <strong>"Copy Apps Script Code"</strong> paste kar dein.</li>
              <li>Top right me blue button <strong>Deploy &gt; New deployment</strong> dabayein.</li>
              <li>Gear icon se <strong>Web app</strong> select karein.</li>
              <li><strong>Execute as:</strong> "Me" rakhein aur <strong>Who has access:</strong> me <strong>"Anyone"</strong> select karein.</li>
              <li><strong>Deploy</strong> dabayein, Google account se permissions <strong>Allow</strong> karein.</li>
              <li>Mili hui <strong>Web app URL</strong> copy kar lein aur <code>GOOGLE_APPS_SCRIPT_URL</code> me daal dein!</li>
            </ol>
          </div>

          <div className="space-y-2 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="flex items-center justify-between">
              <div className="font-bold text-slate-800 text-xs">
                Active Google Web App Endpoint
              </div>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Connected
              </span>
            </div>
            <p className="text-slate-500">
              Connected to <strong>Purchase Fms Refrasynth React</strong>:
            </p>
            <div className="p-2.5 bg-white border border-emerald-200 rounded-lg font-mono text-[11px] text-slate-800 break-all select-all shadow-2xs">
              https://script.google.com/macros/s/AKfycbyb9JHauLelQPQJHLVNAzLzuEQck3gaCqV0vrVsTGm8k9bZjqXP4-YAFTKj5JnQmmlhCQ/exec
            </div>
            <div className="pt-1">
              <span className="text-xs text-slate-500 block font-medium">Automatic sync capabilities:</span>
              <ul className="list-disc list-inside text-xs text-indigo-700 font-medium mt-1 space-y-0.5">
                <li>Real-time read for all tabs (Fms, MGMT1, PO, DELIVERY, etc.)</li>
                <li>Dynamic append for Indents, POs, Lifts, and Testing</li>
                <li>Instant status cell updates &amp; approval synchronization</li>
              </ul>
            </div>
          </div>
        </div>

        {/* Expandable Code Box */}
        {showCode && (
          <div className="pt-2 space-y-2">
            <div className="flex items-center justify-between text-xs font-mono text-slate-500">
              <span>google-apps-script/Code.gs</span>
              <button
                onClick={handleCopyCode}
                className="text-indigo-600 hover:text-indigo-700 flex items-center gap-1 font-sans font-semibold cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{copied ? 'Copied!' : 'Copy to Clipboard'}</span>
              </button>
            </div>
            <pre className="p-4 bg-slate-900 text-slate-100 rounded-xl font-mono text-xs max-h-80 overflow-y-auto leading-relaxed whitespace-pre select-all border border-slate-800">
              {APPS_SCRIPT_CODE}
            </pre>
          </div>
        )}
      </div>

      {/* Target Tabs Matrix */}
      <div className="bg-white border border-slate-200 p-5 rounded-xl shadow-2xs space-y-3 shrink-0">
        <h3 className="text-sm font-bold text-slate-800">
          10 Synchronized Google Sheet Tabs
        </h3>
        <p className="text-xs text-slate-500">
          Each tab corresponds to an operational phase with exact column mappings matching plant practices
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
          {tabsInfo.map((tab) => (
            <div
              key={tab.name}
              className="p-3 bg-slate-50 border border-slate-200 rounded-xl flex items-center justify-between text-xs hover:bg-slate-100/70 transition-colors"
            >
              <div>
                <span className="font-mono font-bold text-slate-800">{tab.name}</span>
                <span className="text-[11px] text-slate-500 block">{tab.desc}</span>
              </div>
              <span className="font-mono text-[10px] px-2 py-0.5 bg-white border border-slate-200 rounded-lg text-slate-600">
                {tab.cols}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Environment Setup Guide */}
      <div className="bg-white border border-slate-200 p-5 rounded-xl text-xs space-y-3 shadow-2xs shrink-0">
        <div className="flex items-center gap-2 text-slate-800 font-bold text-sm">
          <ShieldCheck className="w-4 h-4 text-indigo-600" />
          <span>Setting Up Google Cloud Service Account (Alternative)</span>
        </div>
        <p className="text-slate-500">
          To connect directly via Google Cloud Service Account, configure these environment variables:
        </p>

        <div className="space-y-1 font-mono text-xs bg-slate-50 p-3.5 rounded-xl border border-slate-200 text-slate-800">
          <div><code>GOOGLE_SHEET_ID</code>=your_spreadsheet_id_from_url</div>
          <div><code>GOOGLE_SERVICE_ACCOUNT_EMAIL</code>=refrasynth-fms@your-project.iam.gserviceaccount.com</div>
          <div><code>GOOGLE_PRIVATE_KEY</code>="-----BEGIN PRIVATE KEY-----\n..."</div>
        </div>

        <p className="text-slate-500 text-xs">
          Make sure to share your Google Sheet with the Service Account email address with <strong>Editor</strong> permissions.
        </p>
      </div>
        </>
      ) : null}
    </div>
  );
};
