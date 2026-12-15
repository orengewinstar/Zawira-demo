import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ShieldCheck,
  CheckCircle2,
  Lock,
  ExternalLink,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Building2,
  Landmark,
  AlertTriangle,
  Truck,
  Download,
  FileCheck2,
  Save,
} from 'lucide-react';
import { BrandLogo } from '@/components/layout/BrandLogo';
import {
  StatusBadge,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { CONTRACT_ADDRESSES, getExplorerAddressUrl } from '@/config/contracts';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type SupplierLanguage, type TradeOrder } from '@/types/domain';

interface SavedWaybill {
  carrier: string;
  reference: string;
  savedAt: string;
}

const WAYBILL_STORAGE_KEY = 'zawira-supplier-waybills-v1';

function loadWaybills(): Record<string, SavedWaybill> {
  try {
    const raw = window.localStorage.getItem(WAYBILL_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, SavedWaybill>) : {};
  } catch {
    return {};
  }
}

function saveWaybillToStorage(orderId: string, record: SavedWaybill) {
  try {
    const all = loadWaybills();
    all[orderId] = record;
    window.localStorage.setItem(WAYBILL_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors in restricted browser contexts
  }
}

interface TranslationPack {
  dir: 'ltr' | 'rtl';
  badgeLocked: string;
  badgeSettled: string;
  badgePending: string;
  badgeQuarantined: string;
  subtitle: string;
  payoutLabel: string;
  buyerLabel: string;
  invoiceLabel: string;
  milestoneLabel: string;
  bankLabel: string;
  payoutChannelLabel: string;
  domesticRailTitle: string;
  domesticRailRmb: string;
  domesticRailAed: string;
  domesticRailClosedLoop: string;
  domesticRailSla: string;
  waybillTitle: string;
  waybillSubtitle: string;
  waybillPlaceholder: string;
  waybillSaveBtn: string;
  waybillSavedBadge: string;
  remittanceCardTitle: string;
  remittanceCardSubtitle: string;
  remittanceDownloadBtn: string;
  noLoginNote: string;
  auditDrawerTitle: string;
  fobMilestone: string;
  dapMilestone: string;
  settledReceiptNote: string;
  ringFencedNote: string;
}

const I18N: Record<SupplierLanguage, TranslationPack> = {
  en: {
    dir: 'ltr',
    badgeLocked: '100% Funds Secured & Ring-Fenced — Safe to Ship',
    badgeSettled: 'Onshore Payout Dispatched & Settled',
    badgePending: 'Order Created — Awaiting Buyer Bank Funding',
    badgeQuarantined: 'Compliance Review Hold Active',
    subtitle: 'Verified B2B Trade Payment Proof · No Login Required',
    payoutLabel: 'Guaranteed Onshore Payout Amount',
    buyerLabel: 'Verified Importer (Buyer)',
    invoiceLabel: 'Proforma Invoice Reference',
    milestoneLabel: 'Automatic Release Milestone',
    bankLabel: 'Beneficiary Bank Account',
    payoutChannelLabel: 'Licensed Onshore Settlement Desk',
    domesticRailTitle: 'Designated Domestic Payout Rail',
    domesticRailRmb: 'Bank of China Shenzhen / Alipay Enterprise (CNAPS Onshore RMB)',
    domesticRailAed: 'Emirates NBD Corporate IBAN / UAE FTS (Onshore AED)',
    domesticRailClosedLoop: 'Zawira Enterprise Corporate Treasury Credit (USD)',
    domesticRailSla: 'Direct domestic bank credit in 15–120 minutes after milestone verification.',
    waybillTitle: 'DHL / Freight Waybill & Tracking Reference',
    waybillSubtitle:
      'Attach your courier waybill or Bill of Lading number so the buyer and consolidator can verify shipment progress.',
    waybillPlaceholder: 'e.g. DHL-8849201452 or COSCO-BL-GZ90412',
    waybillSaveBtn: 'Save Waybill',
    waybillSavedBadge: 'Waybill Attached & Synced',
    remittanceCardTitle: 'Onshore Remittance Advice Ready',
    remittanceCardSubtitle:
      'Your domestic fiat settlement has been cleared. Download the official remittance advice for your corporate accounting & export tax records.',
    remittanceDownloadBtn: 'Download Onshore Remittance Advice',
    noLoginNote:
      'Zero account registration, zero app install, clean onshore settlement in 15–120 minutes.',
    auditDrawerTitle: 'Independent Digital Settlement Proof & Audit Reference',
    fobMilestone:
      'Instant release upon verified Guangzhou/Yiwu Warehouse Receipt attestation.',
    dapMilestone: 'Release upon Mombasa arrival & 48–72h buyer inspection window.',
    settledReceiptNote: 'Funds have been released to your onshore settlement bank account.',
    ringFencedNote:
      '100% principal ring-fenced under Kenya VASP no-encumbrance rules ($0 yield).',
  },
  zh: {
    dir: 'ltr',
    badgeLocked: '100% 货款已全额锁定托管 — 可安心安排发货',
    badgeSettled: '人民币货款已完成境内银行打款结算',
    badgePending: '订单已创建 — 等待肯尼亚买方银行入金',
    badgeQuarantined: '合规审查冻结中 — 暂缓放款',
    subtitle: 'Zawira 机构级 B2B 贸易资金托管证明 · 供应商免登录查验',
    payoutLabel: '锁定境内实收货款金额',
    buyerLabel: '认证买方企业（肯尼亚）',
    invoiceLabel: '形式发票编号 (PI)',
    milestoneLabel: '自动放款里程碑条件',
    bankLabel: '收款企业境内银行账户',
    payoutChannelLabel: '持牌合规结算通道',
    domesticRailTitle: '指定境内收款通道',
    domesticRailRmb: '中国银行深圳分行 / 支付宝企业版（CNAPS 境内人民币直达）',
    domesticRailAed: '阿联酋国民银行 Emirates NBD 企业 IBAN（境内迪拉姆清算）',
    domesticRailClosedLoop: 'Zawira 企业闭环收款账户（美元直达）',
    domesticRailSla: '里程碑核验通过后 15–120 分钟内直达境内企业账户。',
    waybillTitle: 'DHL / 货运运单号与物流追踪登记',
    waybillSubtitle: '填写快递运单号或海运提单号，便于买方及广州集运仓实时核验发货进度。',
    waybillPlaceholder: '例如：DHL-8849201452 或 COSCO-BL-GZ90412',
    waybillSaveBtn: '保存运单号',
    waybillSavedBadge: '运单已绑定并同步',
    remittanceCardTitle: '境内结汇水单 / 汇款回单已生成',
    remittanceCardSubtitle: '货款已通过持牌渠道完成境内打款，请下载正式汇款通知单用于财务入账及出口核销。',
    remittanceDownloadBtn: '下载境内汇款通知单 (Remittance Advice)',
    noLoginNote: '无需注册账户，无需下载应用，里程碑核验通过后 15–120 分钟直达境内人民币账户。',
    auditDrawerTitle: '独立数字托管凭证与核验记录',
    fobMilestone: '广州/义乌认证集运仓提交带地理标签的 SHA-256 入库单后即时放款。',
    dapMilestone: '货物抵达蒙巴萨清关并完成 48–72 小时验货窗口后自动放款。',
    settledReceiptNote: '全部货款已通过持牌结算通道汇入贵司境内银行账户。',
    ringFencedNote: '买方 100% 本金独立隔离托管（零挪用、零收益占用），保障供应商按时收款。',
  },
  ar: {
    dir: 'rtl',
    badgeLocked: 'تم حجز 100% من قيمة الفاتورة بأمان — آمن للشحن',
    badgeSettled: 'تم تحويل وتسوية المبلغ محلياً بنجاح',
    badgePending: 'تم إنشاء الطلب — بانتظار تمويل المشتري البنكي',
    badgeQuarantined: 'تجميد امتثال تنظيمي قيد المراجعة',
    subtitle: 'إثبات دفع تجاري موثّق للشركات · لا يتطلب تسجيل دخول',
    payoutLabel: 'صافي المبلغ المضمون للمورّد',
    buyerLabel: 'المستورد المعتمد (المشتري)',
    invoiceLabel: 'مرجع الفاتورة المبدئية',
    milestoneLabel: 'شرط الإفراج التلقائي عن الأموال',
    bankLabel: 'حساب البنك المستفيد',
    payoutChannelLabel: 'شريك التسوية المرخّص محلياً',
    domesticRailTitle: 'قناة التحويل البنكي المحلي المعتمدة',
    domesticRailRmb: 'بنك الصين شنتشن / Alipay Enterprise (تحويل رنمينبي محلي CNAPS)',
    domesticRailAed: 'بنك الإمارات دبي الوطني Emirates NBD IBAN / نظام التحويل الإماراتي FTS',
    domesticRailClosedLoop: 'رصيد خزينة Zawira المغلق للشركات (دولار أمريكي)',
    domesticRailSla: 'تسوية بنكية محلية مباشرة خلال 15 إلى 120 دقيقة بعد التحقق من الشحن.',
    waybillTitle: 'رقم بوليصة الشحن / DHL للتتبع',
    waybillSubtitle: 'أرفق رقم بوليصة الشحن أو DHL لتأكيد الشحن ومشاركته مع المشتري ووكيل الشحن.',
    waybillPlaceholder: 'مثال: DHL-8849201452 أو MSKU-904821',
    waybillSaveBtn: 'حفظ بوليصة الشحن',
    waybillSavedBadge: 'تم إرفاق البوليصة ومزامنتها',
    remittanceCardTitle: 'إشعار التحويل البنكي المحلي جاهز',
    remittanceCardSubtitle: 'تمت تسوية أموالكم محلياً. يرجى تنزيل إشعار التحويل الرسمي للسجلات المحاسبية.',
    remittanceDownloadBtn: 'تنزيل إشعار التحويل المحلي (Remittance Advice)',
    noLoginNote: 'بدون تسجيل حساب أو تطبيقات — تسوية بنكية محلية خلال 15 إلى 120 دقيقة.',
    auditDrawerTitle: 'سجل التحقق الرقمي المستقل ومرجع التدقيق',
    fobMilestone: 'إفراج فوري فور اعتماد إيصال المستودع الموثق بختم SHA-256.',
    dapMilestone: 'الإفراج بعد الوصول إلى مومباسا وفترة الفحص (48–72 ساعة).',
    settledReceiptNote: 'تم تحويل الأموال بنجاح إلى حسابكم البنكي المحلي.',
    ringFencedNote: '100% من أصل المبلغ محجوز في حساب ضمان معزول تماماً بدون أي تصرف.',
  },
  tr: {
    dir: 'ltr',
    badgeLocked: '%100 Fon Kilitli ve Güvence Altında — Sevkiyat Güvenli',
    badgeSettled: 'Yerel Banka Ödemesi Tamamlandı',
    badgePending: 'Sipariş Oluşturuldu — Alıcı Banka Transferi Bekleniyor',
    badgeQuarantined: 'Uyumluluk İncelemesi Nedeniyle Donduruldu',
    subtitle: 'Doğrulanmış B2B Ticaret Ödeme Kanıtı · Giriş Gerekmez',
    payoutLabel: 'Garantili Net Tedarikçi Ödemesi',
    buyerLabel: 'Doğrulanmış İthalatçı (Alıcı)',
    invoiceLabel: 'Proforma Fatura Referansı',
    milestoneLabel: 'Otomatik Ödeme Serbest Bırakma Koşulu',
    bankLabel: 'Alıcı Banka Hesabı',
    payoutChannelLabel: 'Lisanslı Yerel Ödeme Kanalı',
    domesticRailTitle: 'Tanımlı Yerel Ödeme Kanalı',
    domesticRailRmb: 'Bank of China Shenzhen / Alipay Enterprise (CNAPS Yerel RMB)',
    domesticRailAed: 'Emirates NBD Kurumsal IBAN / BAE FTS (Yerel AED)',
    domesticRailClosedLoop: 'Zawira Kurumsal Kapalı Devre Hazine Ödemesi (USD)',
    domesticRailSla: 'Doğrulama sonrası 15–120 dakika içinde doğrudan yerel banka transferi.',
    waybillTitle: 'DHL / Nakliye Konşimento ve Takip Referansı',
    waybillSubtitle:
      'Alıcı ve konsolidatör doğrulaması için DHL takip veya konşimento numaranızı ekleyin.',
    waybillPlaceholder: 'Örn. DHL-8849201452 veya COSCO-BL-GZ90412',
    waybillSaveBtn: 'Referansı Kaydet',
    waybillSavedBadge: 'Konşimento Eklendi ve Senkronize Edildi',
    remittanceCardTitle: 'Yerel Ödeme Dekontu Hazır',
    remittanceCardSubtitle:
      'Yerel banka ödemeniz tamamlandı. Kurumsal muhasebe kayıtlarınız için resmi dekontu indirin.',
    remittanceDownloadBtn: 'Yerel Ödeme Dekontunu İndir (Remittance Advice)',
    noLoginNote: 'Hesap açma veya uygulama gerekmez; doğrulamadan sonra 15–120 dk içinde ödeme.',
    auditDrawerTitle: 'Bağımsız Dijital Doğrulama ve Denetim Kaydı',
    fobMilestone: 'Onaylı depo makbuzu (SHA-256) yüklendiğinde anında serbest bırakma.',
    dapMilestone: 'Mombasa varış onayı ve 48–72 saatlik kontrol süresi sonunda serbest bırakma.',
    settledReceiptNote: 'Ödeme tutarı yerel banka hesabınıza başarıyla aktarılmıştır.',
    ringFencedNote: '%100 anapara bağımsız emanet yapısında korunur ($0 getiri kuralı).',
  },
};

const LANGS: { id: SupplierLanguage; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'zh', label: '中文' },
  { id: 'ar', label: 'العربية' },
  { id: 'tr', label: 'Türkçe' },
];

const CARRIERS = ['DHL Express', 'COSCO / Maersk Sea Freight', 'SF Express Air', 'Aramex Freight'];

function getDomesticRailLabel(order: TradeOrder, t: TranslationPack): string {
  if (order.counterpartyType === 'ZAWIRA_NETWORK') return t.domesticRailClosedLoop;
  if (order.payoutCurrency === 'AED') return t.domesticRailAed;
  return t.domesticRailRmb;
}

export const SupplierTrustPage: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { orders, supplierLanguage, setSupplierLanguage, setBannerMessage } = useZawiraStore();

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [waybills, setWaybills] = useState<Record<string, SavedWaybill>>(() => loadWaybills());
  const [carrierInput, setCarrierInput] = useState<string>(CARRIERS[0]);
  const [waybillInput, setWaybillInput] = useState<string>('');
  const [justSaved, setJustSaved] = useState(false);

  const order = orders.find((o) => o.id === orderId) ?? orders[0];
  const t = I18N[supplierLanguage];

  useEffect(() => {
    if (!order) return;
    const existing = waybills[order.id];
    setCarrierInput(existing?.carrier ?? CARRIERS[0]);
    setWaybillInput(existing?.reference ?? '');
    setJustSaved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order?.id]);

  if (!order) return null;

  const savedWaybill = waybills[order.id];
  const isSettled =
    order.state === TradeState.SETTLED_RELEASED || order.state === TradeState.SETTLED_SPLIT;
  const isLocked =
    order.state === TradeState.FUNDED_IN_TRANSIT ||
    order.state === TradeState.CUSTOMS_HOLD_EXTENDED ||
    order.state === TradeState.INSPECTION_WINDOW ||
    order.state === TradeState.DISPUTED_MULTISIG;
  const isQuarantined = order.state === TradeState.QUARANTINED_COMPLIANCE;

  const effectivePayoutUsd =
    order.state === TradeState.SETTLED_SPLIT && order.dispute?.sellerPayoutUsd
      ? order.dispute.sellerPayoutUsd
      : order.principalUsd;

  const effectivePayoutFiat =
    order.state === TradeState.SETTLED_SPLIT && order.dispute?.sellerPayoutUsd
      ? order.dispute.sellerPayoutUsd * order.payoutRatePerUsd
      : order.supplierPayoutFiat;

  const domesticRail = getDomesticRailLabel(order, t);

  const bannerStyle =
    isSettled || isLocked
      ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#0F5132]'
      : isQuarantined
        ? 'bg-[#FFF1F2] border-[#FECDD3] text-[#BE123C]'
        : 'bg-[#FEF3C7] border-[#FDE68A] text-[#B45309]';

  const bannerText = isSettled
    ? t.badgeSettled
    : isLocked
      ? t.badgeLocked
      : isQuarantined
        ? t.badgeQuarantined
        : t.badgePending;

  const handleSaveWaybill = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = waybillInput.trim();
    if (!cleaned) return;
    const record: SavedWaybill = {
      carrier: carrierInput,
      reference: cleaned,
      savedAt: new Date().toLocaleString(),
    };
    saveWaybillToStorage(order.id, record);
    setWaybills((prev) => ({ ...prev, [order.id]: record }));
    setJustSaved(true);
    setBannerMessage(
      `Supplier waybill attached to ${order.orderRef}: ${carrierInput} · ${cleaned}`
    );
  };

  const handleDownloadRemittanceAdvice = () => {
    const latestTx = order.onchainTxs[order.onchainTxs.length - 1];
    const lines = [
      '====================================================================',
      'ZAWIRA — ONSHORE SUPPLIER REMITTANCE ADVICE (OFFICIAL CONFIRMATION)',
      '====================================================================',
      `Remittance Advice ID:      REM-${order.orderRef.replace(/[^A-Z0-9]/gi, '')}`,
      `Order Reference:           ${order.orderRef}`,
      `Proforma Invoice (PI):     ${order.invoiceNumber}`,
      `Value / Settlement Date:   ${order.supplierPayoutSettledAt ?? new Date().toISOString()}`,
      `Settlement Status:         ${TradeState[order.state]} (FINAL & IRREVERSIBLE)`,
      '--------------------------------------------------------------------',
      'BENEFICIARY & DOMESTIC PAYOUT RAIL',
      '--------------------------------------------------------------------',
      `Beneficiary Legal Name:    ${order.supplierCompany}`,
      `Beneficiary Bank Account:  ${order.supplierBankRef}`,
      `Designated Domestic Rail:  ${domesticRail}`,
      `Licensed Settlement Desk:  ${order.rfq.winningAsiaUaeDesk}`,
      `Onshore Net Payout:        ${formatPayoutFiat(effectivePayoutFiat, order.payoutCurrency)}`,
      `USD Settlement Equivalent: ${formatUsd(effectivePayoutUsd)}`,
      '--------------------------------------------------------------------',
      'ORDERING IMPORTER & SHIPMENT TRACKING',
      '--------------------------------------------------------------------',
      `Ordering Buyer (Kenya):    ${order.buyerCompany} (KYB Tier 2 Verified)`,
      `Cargo Description:         ${order.cargoDescription}`,
      `Attached Freight Waybill:  ${savedWaybill ? `${savedWaybill.carrier} — ${savedWaybill.reference}` : 'Not attached'}`,
      `Verification Reference:    ${latestTx?.txHash ?? 'Verified via Zawira Audit Ledger'}`,
      '====================================================================',
      'Verify online anytime (no login required): verify.zawira.com',
      '====================================================================',
    ].join('\n');

    const blob = new Blob([lines], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Zawira-Onshore-Remittance-${order.orderRef}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setBannerMessage(`Downloaded Onshore Remittance Advice for ${order.orderRef}.`);
  };

  return (
    <div dir={t.dir} className="min-h-screen bg-[#F7F5F0] text-[#18181B] pb-24">
      <header className="border-b border-[#E5E1D8] bg-white/90 backdrop-blur sticky top-0 z-30">
        <div className="max-w-3xl mx-auto px-5 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <BrandLogo compact />
            <div className="leading-tight">
              <p className="font-mono-num text-xs font-bold text-[#18181B]">verify.zawira.com</p>
              <p className="text-[11px] text-[#64615B]">{t.subtitle}</p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-[#EFECE6] border border-[#E5E1D8] rounded-xl p-1">
            {LANGS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setSupplierLanguage(l.id)}
                className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  supplierLanguage === l.id
                    ? 'bg-[#18181B] text-white'
                    : 'text-[#64615B] hover:text-[#18181B]'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-5 pt-8 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <Link
            to="/app/dashboard"
            className="inline-flex items-center gap-1.5 text-[#64615B] hover:text-[#18181B] font-medium"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to B2B Portal
          </Link>
          <select
            value={order.id}
            onChange={(e) => navigate(`/verify/${e.target.value}`)}
            className="bg-white border border-[#E5E1D8] rounded-xl px-3 py-1.5 font-mono-num text-xs text-[#18181B]"
          >
            {orders.map((o) => (
              <option key={o.id} value={o.id}>
                {o.orderRef} — {o.supplierCompany}
              </option>
            ))}
          </select>
        </div>

        <div className="zawira-card p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#E7E5DF]">
            <BrandLogo showMark showSubtitle size="md" />
            <span className="text-[11px] font-medium text-[#57534E]">Official Proof-of-Funds Verification</span>
          </div>
          {/* Status Banner */}
          <div
            className={`rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 ${bannerStyle}`}
          >
            <div className="flex items-center gap-2.5">
              {isSettled ? (
                <CheckCircle2 className="h-5 w-5 shrink-0" />
              ) : isQuarantined ? (
                <AlertTriangle className="h-5 w-5 shrink-0" />
              ) : (
                <Lock className="h-5 w-5 shrink-0" />
              )}
              <span className="text-sm font-bold">{bannerText}</span>
            </div>
            <StatusBadge state={order.state} />
          </div>

          {/* Guaranteed Payout Amount Hero */}
          <div className="rounded-2xl bg-[#F7F5F0] border border-[#E7E5DF] p-6 text-center space-y-1.5">
            <p className="text-xs font-medium text-[#64615B]">{t.payoutLabel}</p>
            <p className="font-mono-num text-3xl sm:text-4xl font-extrabold text-[#18181B]">
              {formatPayoutFiat(effectivePayoutFiat, order.payoutCurrency)}
            </p>
            <p className="font-mono-num text-xs text-[#64615B]">
              USD Equivalent: {formatUsd(effectivePayoutUsd)} · Ref {order.orderRef}
            </p>
          </div>

          {/* Localized Onshore Remittance Advice Card (when Settled) */}
          {isSettled && (
            <div className="rounded-2xl bg-[#ECFDF5] border border-[#A7F3D0] p-5 flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3 max-w-md">
                <div className="h-10 w-10 rounded-xl bg-white border border-[#A7F3D0] flex items-center justify-center text-[#0F5132] shrink-0">
                  <FileCheck2 className="h-5 w-5" />
                </div>
                <div className="space-y-1">
                  <p className="text-sm font-bold text-[#0F5132]">{t.remittanceCardTitle}</p>
                  <p className="text-xs text-[#18181B] leading-relaxed">
                    {t.remittanceCardSubtitle}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleDownloadRemittanceAdvice}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] text-white text-xs font-semibold transition-colors shrink-0"
              >
                <Download className="h-4 w-4" />
                {t.remittanceDownloadBtn}
              </button>
            </div>
          )}

          {/* Designated Domestic Payout Rail Card */}
          <div className="rounded-2xl border border-[#E7E5DF] bg-white p-5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold text-[#18181B] flex items-center gap-2">
                <Landmark className="h-4 w-4 text-[#0F5132]" />
                {t.domesticRailTitle}
              </p>
              <span className="font-mono-num text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0]">
                {order.payoutCurrency} Onshore
              </span>
            </div>
            <p className="text-sm font-semibold text-[#18181B]">{domesticRail}</p>
            <p className="text-xs text-[#64615B]">{t.domesticRailSla}</p>
          </div>

          {/* Buyer, Beneficiary, Invoice & Settlement Desk Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-1">
              <p className="text-[#64615B] flex items-center gap-1.5">
                <Building2 className="h-3.5 w-3.5 text-[#0F5132]" />
                {t.buyerLabel}
              </p>
              <p className="font-bold text-[#18181B]">{order.buyerCompany}</p>
              <p className="text-[11px] text-[#64615B]">Nairobi, Kenya (KYB Tier 2 Verified)</p>
            </div>

            <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-1">
              <p className="text-[#64615B] flex items-center gap-1.5">
                <Landmark className="h-3.5 w-3.5 text-[#18181B]" />
                {t.bankLabel}
              </p>
              <p className="font-bold text-[#18181B]">{order.supplierCompany}</p>
              <p className="font-mono-num text-[11px] text-[#64615B]">{order.supplierBankRef}</p>
            </div>

            <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-1">
              <p className="text-[#64615B]">{t.invoiceLabel}</p>
              <p className="font-mono-num font-bold text-[#18181B]">{order.invoiceNumber}</p>
              <p className="text-[11px] text-[#64615B]">{order.cargoDescription}</p>
            </div>

            <div className="rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-1">
              <p className="text-[#64615B]">{t.payoutChannelLabel}</p>
              <p className="font-bold text-[#0F5132]">{order.rfq.winningAsiaUaeDesk}</p>
              <p className="text-[11px] text-[#64615B]">{t.noLoginNote}</p>
            </div>
          </div>

          {/* Interactive DHL / Freight Waybill Reference Card */}
          <form
            onSubmit={handleSaveWaybill}
            className="rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-5 space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Truck className="h-4 w-4 text-[#18181B]" />
                <p className="text-xs font-bold text-[#18181B]">{t.waybillTitle}</p>
              </div>
              {savedWaybill && (
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#ECFDF5] text-[#0F5132] border border-[#A7F3D0]">
                  <CheckCircle2 className="h-3 w-3" />
                  {t.waybillSavedBadge}
                </span>
              )}
            </div>

            <p className="text-xs text-[#64615B]">{t.waybillSubtitle}</p>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <select
                value={carrierInput}
                onChange={(e) => {
                  setCarrierInput(e.target.value);
                  setJustSaved(false);
                }}
                className="sm:col-span-4 rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs font-medium text-[#18181B] focus:outline-none focus:border-[#18181B]"
              >
                {CARRIERS.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>

              <input
                type="text"
                value={waybillInput}
                onChange={(e) => {
                  setWaybillInput(e.target.value);
                  setJustSaved(false);
                }}
                placeholder={t.waybillPlaceholder}
                className="sm:col-span-5 rounded-xl border border-[#E5E1D8] bg-white px-3 py-2 text-xs font-mono-num text-[#18181B] focus:outline-none focus:border-[#18181B]"
              />

              <button
                type="submit"
                disabled={!waybillInput.trim()}
                className="sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#18181B] hover:bg-[#27272A] disabled:opacity-40 text-white px-3.5 py-2 text-xs font-semibold transition-colors"
              >
                <Save className="h-3.5 w-3.5" />
                {t.waybillSaveBtn}
              </button>
            </div>

            {savedWaybill && (
              <div className="rounded-xl bg-white border border-[#E7E5DF] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <span className="font-mono-num text-[#18181B]">
                  <strong>{savedWaybill.carrier}</strong> · {savedWaybill.reference}
                </span>
                <span className="text-[#64615B]">
                  {justSaved ? 'Saved just now' : `Updated ${savedWaybill.savedAt}`}
                </span>
              </div>
            )}
          </form>

          {/* Release Milestone Box */}
          <div className="rounded-xl bg-[#ECFDF5] border border-[#A7F3D0] p-4 space-y-1 text-xs">
            <p className="font-bold text-[#0F5132] flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              {t.milestoneLabel}
            </p>
            <p className="text-[#18181B]">
              {isSettled
                ? t.settledReceiptNote
                : order.incoterm === 'FOB_LOADING_PORT'
                  ? t.fobMilestone
                  : t.dapMilestone}
            </p>
            <p className="text-[11px] text-[#64615B]">{t.ringFencedNote}</p>
          </div>

          {/* Expandable Independent Digital Settlement Audit Drawer */}
          <div className="border-t border-[#E7E5DF] pt-4">
            <button
              type="button"
              onClick={() => setDrawerOpen((d) => !d)}
              className="w-full flex items-center justify-between text-xs font-semibold text-[#64615B] hover:text-[#18181B]"
            >
              <span>{t.auditDrawerTitle}</span>
              {drawerOpen ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
            </button>

            {drawerOpen && (
              <div className="mt-3 rounded-xl bg-[#F7F5F0] border border-[#E7E5DF] p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[#64615B]">Escrow Vault Contract</span>
                  <a
                    href={getExplorerAddressUrl(CONTRACT_ADDRESSES.APEX_ESCROW)}
                    target="_blank"
                    rel="noreferrer"
                    className="font-mono-num text-[#0F5132] hover:underline inline-flex items-center gap-1"
                  >
                    {CONTRACT_ADDRESSES.APEX_ESCROW.slice(0, 10)}...
                    {CONTRACT_ADDRESSES.APEX_ESCROW.slice(-8)}
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
                {order.onchainTxs.length > 0 ? (
                  order.onchainTxs.map((tx) => (
                    <div
                      key={tx.id}
                      className="flex items-center justify-between gap-2 pt-2 border-t border-[#E5E1D8]"
                    >
                      <span className="text-[#18181B] truncate">{tx.action}</span>
                      <a
                        href={tx.explorerUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="font-mono-num text-[11px] text-[#0F5132] hover:underline inline-flex items-center gap-1 shrink-0"
                      >
                        {tx.txHash.slice(0, 10)}...{tx.txHash.slice(-6)}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  ))
                ) : (
                  <p className="text-[#64615B] text-[11px]">
                    Digital settlement hash appears once buyer bank funding completes.
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </main>
    </div>
  );
};