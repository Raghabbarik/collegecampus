import { Link } from 'react-router-dom';
import { ExternalLink, Upload, Wrench } from 'lucide-react';

const SMOOTH_CONVERT_URL = 'https://smoothconvert.vercel.app/';

export function ConversionToolsPage() {
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-900">Conversion Tools</h2>
          <p className="mt-1 text-sm text-slate-600">
            Convert documents, images, Word, or PPT files to PDF with SmoothConvert before uploading to Campus Library.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 self-start">
          <a
            href={SMOOTH_CONVERT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ExternalLink className="h-4 w-4 text-blue-600" />
            <span>Open SmoothConvert in New Tab</span>
          </a>
          <Link
            to="/upload"
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-xs hover:bg-blue-700 transition-colors"
          >
            <Upload className="h-4 w-4" />
            <span>Go to Upload Documents</span>
          </Link>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 bg-white shadow-xs overflow-hidden">
        <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          <span className="inline-flex items-center gap-2 font-medium">
            <Wrench className="h-3.5 w-3.5 text-blue-600" />
            SmoothConvert Workspace ({SMOOTH_CONVERT_URL})
          </span>
          <a
            href={SMOOTH_CONVERT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="text-blue-600 hover:underline font-medium"
          >
            Launch Fullscreen ↗
          </a>
        </div>
        <iframe
          src={SMOOTH_CONVERT_URL}
          title="SmoothConvert File & PDF Conversion Tools"
          className="w-full h-[72vh] min-h-[540px] border-0 bg-white"
          allow="clipboard-read; clipboard-write"
        />
      </div>
    </div>
  );
}
