import { useEffect } from 'react';
import './extension-guide.css';

export default function ExtensionGuide() {
  const zh = new URLSearchParams(location.search).get('lang') === 'zh';
  const t = (en: string, cn: string) => zh ? cn : en;
  const steps = [
    [t('Check the selected product', '查看当前商品'), t('On Amazon.com in desktop Chrome, click the green leaf for a quick preview. Choose “View details in side panel” for more information. Hover over the leaf and drag the six dots to move it.', '在桌面 Chrome 打开 Amazon 美国站商品页，点击绿色叶子预览商品信息。选择「View details in side panel」可在侧栏查看详情。悬停后拖动六个点可调整位置。')],
    [t('Save on this device', '保存到本机'), t('Choose “Save on device” to keep a local copy. Open “Saved products” to search, export or remove entries.', '点击「Save on device」即可保存在当前浏览器。进入「Saved products」可搜索、导出或逐条移除。')],
    [t('Submit for cloud review', '自愿提交云端审核'), t('Confirm to share the ASIN, category, brand, model, barcode and specs. Automatic submission starts off and lasts only for the current side panel session.', '点击「Submit for cloud review」并确认后，才会提交商品编号、品类、品牌、型号、条码和规格。自动提交默认关闭，开启后只在本次侧栏会话内生效。')],
  ];
  const title = t('Check a product without leaving Amazon.', '在 Amazon 商品页直接查看环保信息');
  useEffect(() => {
    document.documentElement.lang = zh ? 'zh-CN' : 'en';
    document.title = title + ' — EcoPick';
  }, [title,zh]);
  return <>
    <header className="site-header"><div className="page-width header-inner">
      <a className="brand" href="/"><span className="brand-mark" aria-hidden="true"/>EcoPick</a>
      <a href={zh ? '/extension' : '/extension?lang=zh'}>{zh ? 'English' : '简体中文'}</a>
    </div></header>
    <main className="guide page-width">
      <section className="guide-intro">
        <div>
          <p className="guide-date">{t('Chrome extension · December 25, 2026', 'Chrome 扩展 · 2026 年 12 月 25 日')}</p>
          <h1>{title}</h1>
          <p>{t('EcoPick recognizes 85 categories, including household essentials, clothing, appliances and pet supplies.', '可识别 85 个品类，涵盖家居日用、服饰、家电和宠物用品。')}</p>
        </div>
        <figure>
          <figcaption>{t('Example · Monitor', '示例 · 显示器')}</figcaption>
          <h2>Amazon Basics 24M2020DNA</h2>
          <p>ASIN · B0CP7TRZWR</p>
          <p>{t('Listed size', '页面标称尺寸')} · 24″</p>
          <p>{t('Viewable size', '可视尺寸')} · 23.8″</p>
          <strong>{t('Listing details · Unverified', '商品页信息 · 待核验')}</strong>
        </figure>
      </section>
      <ol>{steps.map(([heading, detail]) => <li key={heading}><h2>{heading}</h2><p>{detail}</p></li>)}</ol>
      <section className="guide-result">
        <h2>{t('Which claims have evidence?', '哪些环保声明有证据？')}</h2>
        <p>{t('Open the side panel to check environmental claims. Verified claims include a source and date. “Listing only” means no matching source is available here. “Insufficient evidence” flags vague or conflicting claims and missing details. These checks do not change the score.', '打开侧栏即可核对环保声明。已核实的声明（Verified）附有来源和日期。仅商品页声明（Listing only）表示目前没有匹配的资料。证据不足（Insufficient evidence）表示说法宽泛、信息冲突或缺少关键条件。核验结果不影响评分。')}</p>
        <h2>{t('What happens after submission?', '提交后会发生什么？')}</h2>
        <p>{t('“Pending review” means EcoPick received the details. After review, shoppers can reuse verified product identifiers. The panel checks by ASIN and shows a matching ENERGY STAR record when one is available.', '「Pending review」表示云端已收到资料。身份核验通过后，其他用户可以按 ASIN 查到已核验的商品身份。有匹配的 ENERGY STAR 资料时，侧栏会显示候选记录。')}</p>
        <p>{t('Catalog ratings cover US Letter copy paper. Listing estimates cover LED efficacy, post-consumer content and water flow. Reviewed air purifiers can get an efficiency score from matched ENERGY STAR data. Missing data carries no penalty.', '目录评级仅适用于美规 Letter 白色复印纸。光效、消费后再生材料占比和流量降幅可用商品页信息试算。经审核的空气净化器匹配到 ENERGY STAR 数据后可评能效。缺少数据不扣分。')}</p>
        <a href="/#privacy">{t('Privacy and data sharing', '隐私与数据分享')} ↗</a>
      </section>
    </main>
  </>;
}
