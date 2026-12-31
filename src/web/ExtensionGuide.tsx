import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { picoSvg, type Pose } from '../../extension/src/pico-art';
import { leafPath, leafViewBox } from '../shared/brand';
import { AI_DAILY_DEFAULT } from '../shared/ai';
import { PAPER_PROFILE_V1 as paper } from '../worker/domain';
import { categories } from '../shared/products';
import { ElectronicsGuide } from './ElectronicsGuide';
import './extension-guide.css';

const zh = new URLSearchParams(location.search).get('lang') === 'zh';
const t = (en: string, cn: string) => zh ? cn : en;

function Pico({ pose }: { pose: Pose }) {
  // Only the extension's bundled vector artwork goes here.
  return <span aria-hidden="true" className="mascot" dangerouslySetInnerHTML={{ __html: picoSvg(pose) }} />;
}

function Brand() {
  return <a className="brand" href={zh ? '/?lang=zh' : '/'}><span className="brand-mark" />EcoPick</a>;
}

function LanguagePicker() {
  const [open, setOpen] = useState(false);
  const picker = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const label = t('Choose language', '选择语言');

  useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!picker.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, [open]);

  function close() {
    setOpen(false);
    trigger.current?.focus();
  }

  function choose(chinese: boolean) {
    close();
    if (zh === chinese) return;
    const url = new URL(location.href);
    if (chinese) url.searchParams.set('lang', 'zh');
    else url.searchParams.delete('lang');
    location.assign(url);
  }

  return <div className="language-picker" ref={picker} onKeyDown={event => {
    if (open && event.key === 'Escape') close();
  }}>
    <button className="language" ref={trigger} aria-label={label} title={label}
      aria-controls="languages" aria-expanded={open} onClick={() => setOpen(!open)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
        <circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.1" ry="9.5"/><path d="M2.5 12h19"/>
      </svg>
    </button>
    <div className="languages" id="languages" role="group" aria-label={label} inert={!open}>
      <button lang="en" aria-pressed={!zh} onClick={() => choose(false)}>English</button>
      <button lang="zh-CN" aria-pressed={zh} onClick={() => choose(true)}>简体中文</button>
    </div>
  </div>;
}

// Keep the native disclosure open until its last frame so closing can slide too.
function slideDetails(event: MouseEvent<HTMLElement>) {
  const summary = (event.target as Element).closest('summary');
  const details = summary?.parentElement;
  if (!summary || !(details instanceof HTMLDetailsElement) ||
      window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  event.preventDefault();
  const opening = !details.open || details.dataset.slide === 'closing';
  const start = details.getBoundingClientRect().height;
  // A second click reverses from the currently visible height.
  details.getAnimations().find(animation => animation.id === 'slide')?.cancel();
  details.dataset.slide = opening ? 'opening' : 'closing';
  details.open = true;
  const end = (opening ? details : summary).getBoundingClientRect().height;
  const slide = details.animate(
    [{ height: start + 'px' }, { height: end + 'px' }],
    { id: 'slide', duration: 260, easing: 'cubic-bezier(.25,.8,.25,1)', fill: 'forwards' },
  );
  slide.onfinish = () => {
    details.open = opening;
    slide.cancel();
    delete details.dataset.slide;
  };
}

function Walkthrough() {
  return <section id="guide" className="wrap block">
    <h2>{t('Using the ', '如何使用')}<em>{t('side panel', '侧边栏')}</em></h2>
    <ol className="steps">
      <li>
        <div className="icon-row" aria-hidden="true">
          <span className="leaf-tab"><svg viewBox={leafViewBox}><path fill="#cef498" d={leafPath}/></svg></span>
        </div>
        <h3>{t('Click the leaf', '点击绿叶')}</h3>
        <p>{t('In desktop Chrome, open an Amazon.com product page in English. Click the leaf to preview your selection. Drag the six dots to move it. A red dot means there’s new information.',
          '在桌面版 Chrome 中打开 Amazon 美国站英文商品页。点击绿叶预览当前规格，悬停后拖动六个点可移动绿叶。红点表示有新分析可看。')}</p>
      </li>
      <li>
        <div className="icon-row" aria-hidden="true">
          <span className="preview-button">View details
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M4 12h16m-7-7 7 7-7 7"/>
            </svg>
          </span>
        </div>
        <h3>{t('Open the side panel', '打开侧边栏')}</h3>
        <p>{t('Choose “View details” or click EcoPick in the Chrome toolbar. Check the model, then select a radar label or expand a score to see its sources. Changing variants refreshes the panel.',
          '选择「View details」或点击 Chrome 工具栏里的 EcoPick。核对型号，点击雷达图标签或展开评分，查看依据和来源。切换规格后，侧栏会自动更新。')}</p>
      </li>
      <li>
        <div className="icon-row" aria-hidden="true">
          <span className="bookmark"><svg viewBox="0 0 24 24"><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5Z" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round"/></svg></span>
        </div>
        <h3>{t('Save it for later', '保存到本机')}</h3>
        <p>{t('Choose “Save on device” to keep the product in this browser. Use the bookmark at the top of the panel to search, export or remove saved products.',
          '选择「Save on device」将商品保存在当前浏览器。点击侧栏顶部的书签，可搜索、导出或移除已保存的商品。')}</p>
      </li>
    </ol>
  </section>;
}

function AiGuide() {
  return <section className="wrap block split" id="ai">
    <div className="copy">
      <h2>{t('How ', '')}<em>{t('AI', 'AI')}</em>{t(' helps', ' 能帮你做什么')}</h2>
      <p>{t('If a listing falls outside the catalog, Pico can suggest a category, flag missing details and help you compare similar products. AI suggestions are unverified. They never count toward a score or evidence coverage.',
        '即使商品不在目录中，Pico 也可以建议品类、解释规格、指出缺失信息，帮你比较同类商品。AI 建议未经核实，不计入分数或证据覆盖率。')}</p>
      <details>
        <summary>{t('When does AI run?', '什么时候调用 AI？')}</summary>
        <p>{t('Auto-analysis is on by default. With the panel open, EcoPick waits two seconds and rechecks the selected option. A matching source, a complete rating or conflicting specs can stop the request.',
          '自动分析默认开启。侧栏打开时，符合条件的商品会在两秒后重新核对规格。如果已匹配到资料、已有完整评级或规格冲突，就会跳过自动分析。')}</p>
      </details>
      <details>
        <summary>{t('How do I turn it off?', '怎样关闭自动分析？')}</summary>
        <p>{t('In the side panel, switch off Settings → Auto-analyze with AI. Chrome remembers your choice. You can still choose “Analyze with AI” for one product.',
          '在侧栏的 Settings 中关闭「Auto-analyze with AI」。浏览器会记住设置。需要时仍可点击「Analyze with AI」单次确认分析。')}</p>
      </details>
      <details>
        <summary>{t('What counts toward the daily limit?', '每天的额度怎么算？')}</summary>
        <p>{t(`By default, each installation gets ${AI_DAILY_DEFAULT} new AI requests per day, shared across automatic and manual use. A shared service limit may apply sooner. Failed model calls count. Cached suggestions and skipped matches are free. The limit resets at 00:00 UTC.`,
          `每次安装默认每天可发起 ${AI_DAILY_DEFAULT} 次新请求，手动和自动共用。全站额度可能提前用完。模型调用失败也占用额度，复用缓存或匹配到资料后跳过调用不扣额度。每天 UTC 00:00 重置。`)}</p>
      </details>
    </div>
    <aside className="suggestions">
      <Pico pose="search" />
      <h3>{t('Pico · AI analysis', 'Pico · AI 分析')}</h3>
      <small>{t('Example · Unverified', '示例 · 待核实')}</small>
      <p>{t('These headphones list 40 hours of playback. Noise cancellation can shorten that time.', '这款耳机标称续航 40 小时，开启降噪后续航可能缩短。')}</p>
      <details open>
        <summary>{t('What to check', '需要核实什么')}</summary>
        <p>{t('Does the manual say whether the battery can be replaced when it wears out?', '说明书里有没有写，电池老化后能否更换？')}</p>
      </details>
      <details>
        <summary>{t('Compare options', '怎样比较')}</summary>
        <p>{t('Compare playback time at the same volume and noise cancellation setting.', '在相同音量和降噪设置下比较续航。')}</p>
      </details>
    </aside>
  </section>;
}

function Privacy() {
  return <section className="block wrap split" id="privacy">
    <h2>{t('Your ', '你的数据')}<em>{t('privacy', '与隐私')}</em></h2>
    <div>
      <details>
        <summary>{t('What leaves my browser?', '哪些信息会离开浏览器？')}</summary>
        <p>{t('This guide runs without product lookups or AI requests. The extension checks reviewed products by Amazon product ID. Paper checks may include size, weight, brightness and sheet count.',
          '浏览这份指南不会查询商品或调用 AI。扩展通过亚马逊商品编号查询已审核资料，纸品查询可能附带尺寸、纸重、亮度和张数。')}</p>
        <p>{t('Saved products and the text used to detect claims stay in your browser. Thumbnails load from Amazon without a referrer. EcoPick doesn’t receive the page URL, image URL, account details or order history.',
          '本机保存的商品和识别声明用的文本留在浏览器。缩略图直接从 Amazon 加载，不附带来源页。EcoPick 不接收页面链接、图片网址、账户信息或订单记录。')}</p>
      </details>
      <details>
        <summary>{t('What does the AI provider see?', 'AI 服务商能看到什么？')}</summary>
        <p>{t('For AI analysis, EcoPick receives the product ID, category, brand, model, barcode and specs, plus a daily random ID to count requests. For a recognized product, Pinaic receives category, brand, model and standardized specs. When the category or model is missing, EcoPick and Pinaic use a short product title (up to 140 characters) and the last Amazon category (up to 64). Pinaic doesn’t receive the product ID or daily ID.',
          '分析时，EcoPick 会收到商品编号、品类、品牌、型号、条码、规格和每日随机生成的计数标识。已识别的商品会向 Pinaic 提供品类、品牌、型号和标准规格。品类或型号信息不全时，EcoPick 与 Pinaic 使用简短商品标题（最多 140 个字符）和 Amazon 最末级分类（最多 64 个字符）进行通用分析。Pinaic 不会收到商品编号和计数标识。')}</p>
        <p>{t('EcoPick caches suggestions for seven days. Reviewers can see them for matching submissions during that time.',
          'EcoPick 将建议缓存七天，期间审核员可在匹配的待审记录中查看建议。')}</p>
      </details>
      <details>
        <summary>{t('How does cloud review work?', '哪些商品会提交云端审核？')}</summary>
        <p>{t('With auto-submit off, choose “Submit for cloud review” to share the ID, category, brand, model, barcode and specs. For a suggested category, EcoPick rechecks the short title and Amazon category against its cache and stores only the product ID and suggestion for private review. Auto-submit starts off and needs separate consent each panel session.',
          '未开启自动提交时，需确认「Submit for cloud review」才会提交商品编号、品类、品牌、型号、条码和规格。提交 AI 品类建议时，EcoPick 用短标题和 Amazon 分类核对缓存，审核队列仅保留商品编号和候选品类。自动提交默认关闭，每次侧栏会话都需要单独授权。')}</p>
        <p>{t('For products submitted with permission, EcoPick may use Pinaic to search manufacturer reports by category, brand and model. A reviewer must check the exact product and figures before sharing a report.',
          '经你确认提交后，EcoPick 可通过 Pinaic 按品类、品牌和型号查找厂商报告。审核员核对具体规格和数据后才能公开报告。')}</p>
        <p>{t('“Pending review” means EcoPick received the details. Approved identifiers and public evidence links can later appear for other shoppers.',
          '「Pending review」表示已收到资料。审核通过的标识和公开证据链接可供其他用户查看。')}</p>
      </details>
      <details>
        <summary>{t('Are usage statistics optional?', '可以选择不分享使用统计吗？')}</summary>
        <p>{t('Yes. “Share anonymous usage counts” starts off in the extension’s Settings. If enabled, it counts eligible checks, recommendation views and clicks without user or product IDs.',
          '可以。扩展 Settings 里的「Share anonymous usage counts」默认关闭。开启后仅统计符合条件的查询、推荐展示和点击次数，不含用户或商品编号。')}</p>
      </details>
    </div>
  </section>;
}

export default function ExtensionGuide() {
  useEffect(() => {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    if (zh) document.title = 'EcoPick — Chrome 侧边栏使用指南';
    // Direct links from the extension arrive before React mounts the sections.
    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView({ behavior: 'instant' });
  }, []);

  return <div className="guide-site" id="top">
    <a className="skip" href="#guide">{t('Skip to guide', '跳到使用指南')}</a>
    <header>
      <div className="wrap">
        <Brand />
        <nav aria-label={t('Main', '主导航')}>
          <a href="#guide">{t('How to use', '使用指南')}</a>
          <a href="#method">{t('How we score', '评分方法')}</a>
          <a href="#ai">{t('AI analysis', 'AI 分析')}</a>
          <a href="#privacy">{t('Privacy', '隐私')}</a>
        </nav>
        <LanguagePicker />
      </div>
    </header>
    {import.meta.env.MODE === 'staging' && <p className="stage-notice">Staging preview</p>}
    <main onClick={slideDetails}>
      <section className="hero">
        <div className="intro wrap">
          <h1>{t('Look beyond ', '看懂商品的')}<em>{t('the listing.', '环保表现。')}</em></h1>
          <p>{t('EcoPick shows environmental scores and the evidence behind them as you shop on Amazon.com in Chrome.',
            '在 Chrome 里逛 Amazon 美国站，侧边栏就能显示商品的环保评分和依据。')}</p>
          <a className="action" href="#guide">{t('Explore the side panel', '了解侧边栏')}
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v16m-7-7 7 7 7-7"/></svg>
          </a>
        </div>
        <div className="meadow"><Pico pose="wave" /></div>
      </section>
      <Walkthrough />
      <div className="tint">
        <ElectronicsGuide t={t} />
        <div className="wrap beyond">
          <details>
            <summary>{t('What about other products?', '其他品类怎么评分？')}</summary>
            <p>{t(`EcoPick recognizes ${Object.keys(categories).length} categories. Scoring depends on the category and available evidence. An LED bulb may show just light output per watt. The catalog rating for white US Letter copy paper weighs post-consumer recycled fiber at ${paper.fiberWeight * 100}% and packaging at ${paper.packagingWeight * 100}%.`,
              `EcoPick 能识别 ${Object.keys(categories).length} 个品类，能否评分取决于品类和可用证据。LED 灯泡可能只显示每瓦光通量。白色美规 Letter 复印纸的目录评级中，消费后再生纤维占 ${paper.fiberWeight * 100}%，包装占 ${paper.packagingWeight * 100}%。`)}</p>
          </details>
          <details>
            <summary>{t('How do I check a seller’s claim?', '怎么看商家的环保声明？')}</summary>
            <p>{t('“Verified” includes a matching source and check date. “Listing only” means EcoPick found no matching source. “Insufficient evidence” flags a vague, incomplete or conflicting claim. These labels don’t change scores.',
              '「Verified」附有匹配来源与核验日期。「Listing only」表示只有商品页声明，未匹配到资料。「Insufficient evidence」表示信息含糊、不完整或有冲突。这些标签不改变分数。')}</p>
          </details>
        </div>
      </div>
      <AiGuide />
      <div className="tint"><Privacy /></div>
    </main>
    <footer className="wrap">
      <div className="signature">
        <Brand />
        <small lang="en">Powered by <strong>CarbonTrack</strong></small>
      </div>
      <a className="back-top" href="#top" aria-label={t('Back to top', '回到顶部')} title={t('Back to top', '回到顶部')}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 20V4m-7 7 7-7 7 7"/>
        </svg>
      </a>
    </footer>
  </div>;
}
