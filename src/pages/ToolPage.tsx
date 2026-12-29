import { Suspense, lazy, useEffect } from 'react';
import type { ComponentType, LazyExoticComponent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, ChevronRight, Cloud, LoaderCircle, Pin, ShieldCheck } from 'lucide-react';
import { TOOLS, getTool } from '../data/tools';
import { ToolGlyph } from '../components/ToolGlyph';
import { useToast } from '../context/ToastContext';
import { useFavorites } from '../hooks/useFavorites';
import { NotFoundPage } from './NotFoundPage';

const TOOL_COMPONENTS: Record<string, LazyExoticComponent<ComponentType>> = {
  'ebook-to-pdf': lazy(() => import('../tools/MobiToPdfTool')),
  'merge-pdf': lazy(() => import('../tools/MergePdfTool')),
  'image-converter': lazy(() => import('../tools/ImageConverterTool')),
  'password-generator': lazy(() => import('../tools/PasswordGeneratorTool')),
  'file-base64': lazy(() => import('../tools/FileBase64Tool')),
  'qr-studio': lazy(() => import('../tools/QrStudioTool')),
  'doodle-qr': lazy(() => import('../tools/DoodleQrTool')),
  'color-lab': lazy(() => import('../tools/ColorLabTool')),
  'color-wheel': lazy(() => import('../tools/ColorWheelTool')),
  'image-to-ascii': lazy(() => import('../tools/ImageToAsciiTool')),
  'text-to-ascii': lazy(() => import('../tools/TextToAsciiTool')),
  'code-to-image': lazy(() => import('../tools/CodeToImageTool')),
  'markdown-studio': lazy(() => import('../tools/MarkdownStudioTool')),
  'text-tidy': lazy(() => import('../tools/TextTidyTool')),
  'share-snippet': lazy(() => import('../tools/ShareSnippetTool')),
  'base64-url': lazy(() => import('../tools/Base64UrlTool')),
  'file-checksum': lazy(() => import('../tools/FileChecksumTool')),
  'passphrase-forge': lazy(() => import('../tools/PassphraseForgeTool')),
  'jwt-decoder': lazy(() => import('../tools/JwtDecoderTool')),
  'regex-tester': lazy(() => import('../tools/RegexTesterTool')),
  'yaml-json': lazy(() => import('../tools/YamlJsonTool')),
  'sql-formatter': lazy(() => import('../tools/SqlFormatterTool')),
  'cron-expression-generator': lazy(() => import('../tools/CronGeneratorTool')),
  'diff-checker': lazy(() => import('../tools/DiffCheckerTool')),
  'html-entity-encoder': lazy(() => import('../tools/HtmlEntityTool')),
  'unix-timestamp-converter': lazy(() => import('../tools/TimestampTool')),
  'hash-generator': lazy(() => import('../tools/HashGeneratorTool')),
  'color-converter': lazy(() => import('../tools/ColorConverterTool')),
  'color-camera': lazy(() => import('../tools/ColorCameraTool')),
  'json-to-typescript': lazy(() => import('../tools/JsonToTsTool')),
  'qr-code-reader': lazy(() => import('../tools/QrReaderTool')),
  'wifi-qr-generator': lazy(() => import('../tools/WifiQrTool')),
  'age-calculator': lazy(() => import('../tools/AgeCalculatorTool')),
  'percentage-calculator': lazy(() => import('../tools/PercentageCalculatorTool')),
  'loan-calculator': lazy(() => import('../tools/LoanCalculatorTool')),
  'date-calculator': lazy(() => import('../tools/DateCalculatorTool')),
  'currency-converter': lazy(() => import('../tools/CurrencyConverterTool')),
  'unit-converter': lazy(() => import('../tools/UnitConverterTool')),
  'invoice-generator': lazy(() => import('../tools/InvoiceGeneratorTool')),
  'ethiopian-tax-calculator': lazy(() => import('../tools/EthiopianTaxTool')),
  'pdf-compressor': lazy(() => import('../tools/PdfCompressorTool')),
  'pdf-to-word': lazy(() => import('../tools/PdfToWordTool')),
  'word-to-pdf': lazy(() => import('../tools/WordToPdfTool')),
  'pdf-password-protector': lazy(() => import('../tools/PdfPasswordTool')),
  'pdf-page-organizer': lazy(() => import('../tools/PdfPageOrganizerTool')),
  'pdf-form-filler': lazy(() => import('../tools/PdfFormFillerTool')),
};

function ToolLoading() {
  return (
    <div className="tool-loading" role="status">
      <LoaderCircle size={22} className="spin" aria-hidden="true" />
      <span>Opening the toolbox…</span>
    </div>
  );
}

export function ToolPage() {
  const { slug } = useParams<{ slug: string }>();
  const { notify } = useToast();
  const { isFavorite, toggleFavorite } = useFavorites();
  const tool = getTool(slug);
  const ToolComponent = slug ? TOOL_COMPONENTS[slug] : undefined;

  useEffect(() => {
    if (!tool) return;
    const previousTitle = document.title;
    document.title = `${tool.name} — Ahadu Tools`;
    const meta = document.querySelector('meta[name="description"]');
    const previousDescription = meta?.getAttribute('content') ?? null;
    meta?.setAttribute('content', tool.description);
    return () => {
      document.title = previousTitle;
      if (meta && previousDescription != null) meta.setAttribute('content', previousDescription);
    };
  }, [tool]);

  if (!tool || !ToolComponent) return <NotFoundPage />;

  const index = TOOLS.findIndex((item) => item.slug === tool.slug);
  const related = [TOOLS[(index + 1) % TOOLS.length], TOOLS[(index + 3) % TOOLS.length]].filter(
    (item) => item.slug !== tool.slug,
  );
  const pinned = isFavorite(tool.slug);

  return (
    <div className={`tool-page tool-page--${tool.color} tile-${tool.color}`}>
      <div className="tool-page-wash" aria-hidden="true" />
      <div className="container">
        <nav className="crumbs" aria-label="Breadcrumb">
          <Link to="/#tools" className="crumbs-link">
            <ArrowLeft size={15} aria-hidden="true" /> All tools
          </Link>
          <ChevronRight size={14} aria-hidden="true" />
          <span aria-current="page">{tool.category}</span>
        </nav>

        <header className="tool-hero">
          <div className="tool-hero-icon">
            <ToolGlyph slug={tool.slug} size={52} />
          </div>
          <div className="tool-hero-copy">
            <div className="tool-hero-tags">
              <span className="tag tag--dark">{tool.category}</span>
              <span className="tag">
                {tool.cloud ? <Cloud size={12} aria-hidden="true" /> : <ShieldCheck size={12} aria-hidden="true" />}
                {tool.badge}
              </span>
              <button
                type="button"
                className={`pin-button${pinned ? ' is-pinned' : ''}`}
                aria-pressed={pinned}
                aria-label={pinned ? `Unpin ${tool.name}` : `Pin ${tool.name}`}
                title={pinned ? 'Unpin from the top of the shelf' : 'Pin to the top of the shelf'}
                onClick={() => {
                  void toggleFavorite(tool.slug).then((nextPinned) => {
                    notify(nextPinned ? `${tool.name} pinned to the top of the shelf` : `${tool.name} unpinned`);
                  });
                }}
              >
                <Pin size={14} fill={pinned ? 'currentColor' : 'none'} aria-hidden="true" />
                {pinned ? 'Pinned' : 'Pin tool'}
              </button>
            </div>
            <h1>{tool.name}</h1>
            <p>{tool.description}</p>
          </div>
        </header>

        <div className="tool-layout">
          <section className="tool-workbench panel" aria-label={`${tool.name} workspace`}>
            <Suspense fallback={<ToolLoading />}>
              <ToolComponent />
            </Suspense>
          </section>

          <aside className="tool-aside">
            <div className="aside-card panel">
              <h2>Good to know</h2>
              <ul className="aside-list">
                {tool.goodToKnow.map((item) => (
                  <li key={item}>
                    <span className="aside-bullet" aria-hidden="true" />
                    <p>{item}</p>
                  </li>
                ))}
              </ul>
            </div>

            <div className={`aside-privacy${tool.cloud ? ' aside-privacy--cloud' : ''}`}>
              {tool.cloud ? <Cloud size={20} aria-hidden="true" /> : <ShieldCheck size={20} aria-hidden="true" />}
              <div>
                <strong>{tool.cloud ? 'This tool uses the cloud' : 'Runs on your device'}</strong>
                <p>
                  {tool.cloud
                    ? 'Your text is sent to the ahadu-tools-api Cloudflare Worker and stored in Workers KV until it expires.'
                    : 'Nothing is uploaded. The work happens inside this browser tab using local browser APIs.'}
                </p>
              </div>
            </div>

            <div className="aside-next">
              <span className="aside-next-label">Next in the toolbox</span>
              <div className="aside-next-links">
                {related.map((item) => (
                  <Link key={item.slug} to={`/tools/${item.slug}`} className={`aside-next-link tile-${item.color}`}>
                    <span className="aside-next-icon">
                      <ToolGlyph slug={item.slug} size={22} />
                    </span>
                    <span>
                      <strong>{item.name}</strong>
                      <small>{item.category}</small>
                    </span>
                    <ArrowUpRight size={16} aria-hidden="true" />
                  </Link>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
