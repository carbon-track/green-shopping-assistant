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
        <h3>{t('Find the green leaf', '找到小绿叶')}</h3>
        <p>{t('In Chrome on your computer, open an Amazon.com product page in English. Click the leaf for a preview. A red dot means there’s new information. Drag the six dots to move the leaf.',
          '在电脑上用 Chrome 打开亚马逊美国站的英文商品页。点击小绿叶预览分析，红点表示有新内容。拖动绿叶旁的六个点可调整位置。')}</p>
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
        <p>{t('Click “View details” or the EcoPick icon in your Chrome toolbar. Select a label on the radar chart to see the source. Pick a different size or model and the panel updates automatically.',
          '点击「View details」或 Chrome 工具栏里的 EcoPick 图标。点选雷达图上的标签可查看依据。换了尺寸或型号，侧边栏也会跟着更新。')}</p>
      </li>
      <li>
        <div className="icon-row" aria-hidden="true">
          <span className="bookmark"><svg viewBox="0 0 24 24"><path d="M5 21V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16l-7-5Z" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinejoin="round"/></svg></span>
        </div>
        <h3>{t('Save it for later', '保存到本机')}</h3>
        <p>{t('Click “Save on device” to add a product to your list in Chrome. Use the bookmark at the top of the panel to search, export, or remove saved items.',
          '商品信息齐全时，点击「Save on device」即可将商品保存在当前浏览器中。点击侧边栏顶部的书签，可以搜索、导出或移除已保存的商品。')}</p>
      </li>
    </ol>
  </section>;
}

function AiGuide() {
  return <section className="wrap block split" id="ai">
    <div className="copy">
      <h2>{t('Meet ', '认识一下 ')}<em>Pico</em></h2>
      <p>{t('Pico uses AI to explain product specs and suggest what to check before you buy. If key details are missing, Pico can still offer general advice and suggest a product category.',
        'Pico 会用 AI 解读商品规格，提醒你下单前还有哪些细节值得核实。如果商品信息不全，Pico 也可以提供选购建议，并推测商品类别。')}</p>
      <p>{t('Pico’s suggestions are unverified. They never affect scores or evidence coverage.',
        'AI 建议未经核实，不影响评分或证据覆盖率。')}</p>
      <details>
        <summary>{t('When does Pico analyze a product?', 'Pico 什么时候会自动分析？')}</summary>
        <p>{t('Automatic analysis is on by default. When you open the side panel on an Amazon product page, EcoPick waits two seconds and checks that the tab is still active and your selection hasn’t changed.',
          '自动分析默认开启。打开侧边栏并停留在商品页上，EcoPick 会等两秒，再确认你选的还是同一款商品。')}</p>
        <p>{t('If EcoPick finds a matching source or an overall score, it skips automatic analysis. You can still click “Analyze with AI” when that option appears. Pico pauses if product details conflict or a lookup fails. AI is off in Incognito mode.',
          '如果已有匹配的资料或综合评分，EcoPick 会跳过自动分析。看到「Analyze with AI」时，仍可手动分析。隐身模式下、商品信息有冲突或查询失败时，Pico 不会启动分析。')}</p>
      </details>
      <details>
        <summary>{t('Why does Pico sometimes ask me to wait?', '为什么有时需要等待 Pico 的分析结果？')}</summary>
        <p>{t('If the same analysis is already in progress, Pico waits up to 46 seconds for the result. It appears automatically. Waiting doesn’t count toward your daily limit. If the request times out, click “Retry AI analysis.”',
          '同一项分析已经在进行中。侧边栏会自动等待，最多 46 秒，结果一出来就会显示。等待不占用额外额度。如果超时，可点击「Retry AI analysis」重试。')}</p>
      </details>
      <details>
        <summary>{t('Can I turn off automatic analysis?', '怎么关闭自动分析？')}</summary>
        <p>{t('Open Settings in the side panel and turn off “Auto-analyze with AI.” EcoPick remembers your choice. You can still request an analysis for an individual product.',
          '在侧边栏底部展开 Settings，关闭「Auto-analyze with AI」。EcoPick 会记住这个设置。需要时，你仍可手动分析单件商品。')}</p>
      </details>
      <details>
        <summary>{t('What counts toward my daily limit?', '每天能用几次 AI 分析？')}</summary>
        <p>{t(`The default limit is ${AI_DAILY_DEFAULT} new AI requests per day for each Chrome profile. That includes both automatic and manual requests. Analysis may pause sooner if EcoPick reaches its shared limit of 120 requests a day. Both limits reset at midnight UTC.`,
          `每个 Chrome 用户配置文件默认每天最多发起 ${AI_DAILY_DEFAULT} 次新请求，自动和手动分析共用。全站每天默认有 120 次额度，可能提前用完。两项额度都在每天 UTC 00:00 重置。`)}</p>
        <p>{t('Once a request reaches the AI provider, it counts even if it fails. Skipped requests and reused results don’t count.',
          '向 AI 服务商发起请求后，即使调用失败也会计入额度。跳过分析或复用已有结果都不扣额度。')}</p>
      </details>
    </div>
    <aside className="suggestions">
      <Pico pose="search" />
      <h3>{t('Pico · AI analysis', 'Pico · AI 分析')}</h3>
      <small>{t('Example · Unverified', '示例 · 待核实')}</small>
      <p>{t('These headphones promise 40 hours of playback, but turning on noise cancellation may cut that short.', '商品页写着充一次电能听 40 小时。打开降噪后，续航可能会短一些。')}</p>
      <details open>
        <summary>{t('What to check', '需要核实什么')}</summary>
        <p>{t('Can you replace the battery when it wears out? Check the manufacturer’s repair guide.', '电池老化后能换吗？可以查一下厂商的维修指南。')}</p>
      </details>
      <details>
        <summary>{t('Compare options', '怎样比较')}</summary>
        <p>{t('For a fair comparison, look for battery tests that use the same volume and noise cancellation settings.', '比较两款耳机的续航时，先确认测试音量相同，降噪也都开着或都关着。')}</p>
      </details>
    </aside>
  </section>;
}

function Privacy() {
  return <section className="block wrap split" id="privacy">
    <h2>{t('Your ', '你的数据')}<em>{t('privacy', '与隐私')}</em></h2>
    <div>
      <details>
        <summary>{t('What does EcoPick collect when I shop?', '浏览商品时，EcoPick 会收到哪些信息？')}</summary>
        <p>{t('This guide doesn’t look up products or send AI requests. The extension uses the Amazon product ID (ASIN) to find records that EcoPick has reviewed. For copy paper, it may also send the size, weight, brightness, and sheet count.',
          '浏览这份指南不会查询商品或调用 AI。扩展会用亚马逊商品编号（ASIN）查找已审核的资料。查询复印纸时，还可能发送尺寸、纸重、亮度和张数。')}</p>
        <p>{t('Your saved list stays in Chrome. The extension checks claims in your browser. It loads thumbnails directly from Amazon without sharing which page you’re on. EcoPick doesn’t receive page or image URLs, account details, or order history.',
          '已保存的清单留在 Chrome 中。扩展在浏览器内识别环保声明，直接从亚马逊加载缩略图，不发送来源页地址。EcoPick 不会收到页面或图片链接、账户信息或订单记录。')}</p>
      </details>
      <details>
        <summary>{t('What gets shared for AI analysis?', '使用 AI 分析时会分享哪些信息？')}</summary>
        <p>{t('EcoPick receives the ASIN and counts requests using a random ID that changes daily. Neither ID goes to Pinaic, our AI provider.',
          'EcoPick 会收到 ASIN，并用一个每天更新的随机标识统计请求次数。AI 服务商 Pinaic 不会收到这两个标识。')}</p>
        <p>{t('For a standard analysis, EcoPick sends Pinaic the category, brand, model, and standardized specs. EcoPick also receives the barcode, if available.',
          '常规分析时，EcoPick 会将品类、品牌、型号和标准化规格发送给 Pinaic。商品有条码时，EcoPick 还会收到条码。')}</p>
        <p>{t('If key details are missing, EcoPick and Pinaic use a shortened title (up to 140 characters) and the most specific Amazon category available (up to 64 characters) for general advice.',
          '缺少关键信息时，EcoPick 和 Pinaic 会使用商品短标题（最多 140 个字符）和亚马逊提供的最细一级分类（最多 64 个字符），给出通用建议。')}</p>
        <p>{t('EcoPick keeps suggestions for seven days. During that time, reviewers can see them if a matching product is submitted for review.',
          'EcoPick 会将建议保留七天。在此期间，如果有匹配的商品提交审核，审核员可以看到这些建议。')}</p>
      </details>
      <details>
        <summary>{t('What happens if I submit a product for review?', '提交商品审核后会怎样？')}</summary>
        <p>{t('Saving a product or using AI doesn’t submit it for review. “Auto-submit new products” is off by default. If you turn it on, it stays on only until you close the side panel.',
          '保存商品或使用 AI 不会自动提交审核。「Auto-submit new products」默认关闭，需要另行确认开启，关闭侧边栏后就会失效。')}</p>
        <p>{t('When you confirm “Submit for cloud review,” you share the ASIN, category, brand, model, barcode, and specs with EcoPick. “Pending review” means we’ve received the details. Once approved, product identifiers and public sources may appear for other shoppers.',
          '确认「Submit for cloud review」后，EcoPick 会收到 ASIN、品类、品牌、型号、条码和规格。「Pending review」表示已收到资料，正在等待审核。审核通过后，其他用户也可能看到核实过的商品标识和公开来源。')}</p>
        <p>{t('If report searches are enabled, EcoPick can ask Pinaic to find a manufacturer’s report using only the category, brand, and model. This feature is off by default. A reviewer checks the exact model and figures before the report can appear in the panel. These reports don’t change the score.',
          '厂商报告搜索默认关闭。启用后，EcoPick 可通过 Pinaic 查找已提交商品的厂商报告，搜索时只发送品类、品牌和型号。审核员核对具体型号和数据后，报告才会出现在侧边栏。这些报告不改变评分。')}</p>
      </details>
      <details>
        <summary>{t('What if Pico suggests a category?', 'Pico 建议的品类也能提交审核吗？')}</summary>
        <p>{t('If you choose “Submit category for review,” EcoPick checks the short title and Amazon category against the saved suggestion. Only the ASIN and suggested category go into the private review queue. Reviewing a suggestion doesn’t change the product’s official category or score.',
          '可以。选择「Submit category for review」后，EcoPick 会用短标题和亚马逊分类核对建议。品类审核队列只保留 ASIN 和建议品类，不对外公开。审核结果不会改变商品的正式分类或评分。')}</p>
      </details>
      <details>
        <summary>{t('Does EcoPick track how I use the extension?', '扩展会统计我的使用情况吗？')}</summary>
        <p>{t('“Share anonymous usage counts” is off by default in Settings. If you turn it on, EcoPick counts certain product checks and how often shoppers see or click recommendations. These counts don’t include user or product IDs.',
          'Settings 中的「Share anonymous usage counts」默认关闭。开启后，EcoPick 会统计部分商品查询次数、推荐展示次数和点击次数。这些统计不包含用户或商品编号。')}</p>
      </details>
    </div>
  </section>;
}

export default function ExtensionGuide() {
  useEffect(() => {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    if (zh) {
      document.title = 'EcoPick — 在亚马逊购物时查看环保评分';
      const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
      if (description) description.content = '了解如何使用 EcoPick 的 Chrome 扩展，在亚马逊美国站查看环保评分、核对证据，并用 Pico 的 AI 建议比较同类商品。';
    }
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
          <a href="#guide">{t('How it works', '使用指南')}</a>
          <a href="#method">{t('Scoring', '评分方法')}</a>
          <a href="#ai">{t('How AI helps', 'AI 分析')}</a>
          <a href="#privacy">{t('Privacy', '隐私')}</a>
        </nav>
        <LanguagePicker />
      </div>
    </header>
    {import.meta.env.MODE === 'staging' && <p className="stage-notice">Staging preview</p>}
    <main onClick={slideDetails}>
      <section className="hero">
        <div className="intro wrap">
          <h1>{t('How green is it, ', '这件商品，')}<em>{t('really?', '真的环保吗？')}</em></h1>
          <p>{t('Use EcoPick for Chrome to check environmental claims and see how products score without leaving Amazon.com.',
            '逛亚马逊美国站时，用 EcoPick 的 Chrome 扩展查看评分，核实商家的环保说法。')}</p>
          <a className="action" href="#guide">{t('See how it works', '看看怎么用')}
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
            <summary>{t('Do all products get a score?', '每件商品都有评分吗？')}</summary>
            <p>{t(`EcoPick recognizes ${Object.keys(categories).length} product categories, but what we can score depends on the evidence. For an LED bulb, you might see only how much light it produces per watt. For white US Letter copy paper, post-consumer recycled fiber accounts for ${paper.fiberWeight * 100}% of the rating and packaging accounts for ${paper.packagingWeight * 100}%.`,
              `EcoPick 能识别 ${Object.keys(categories).length} 个品类。有没有评分、能评哪些方面，取决于现有证据。例如，LED 灯泡可能只显示每瓦能发出多少光。美规 Letter 尺寸的白色复印纸则按消费后再生纤维含量（${paper.fiberWeight * 100}%）和包装（${paper.packagingWeight * 100}%）评分。`)}</p>
          </details>
          <details>
            <summary>{t('How can I tell if a seller’s claim checks out?', '怎么判断商家的环保说法有没有依据？')}</summary>
            <p>{t('Under “Environmental claims,” a “Verified” claim includes a source and the date EcoPick checked it. “Listing only” means we couldn’t find a source to back up the claim. “Insufficient evidence” means the claim is vague, key details are missing, or sources disagree. These labels don’t affect the score.',
              '在「Environmental claims」中，已核实的说法会标上「Verified」，并列出来源和核对日期。「Listing only」表示只有商品页这么说，EcoPick 还没找到佐证。「Insufficient evidence」表示说法含糊、缺少关键信息或资料相互矛盾。这些标签不影响评分。')}</p>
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
