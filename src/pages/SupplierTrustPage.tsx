import React, { useState } from 'react';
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
} from 'lucide-react';
import { BrandLogo } from '@/components/layout/BrandLogo';
import {
  StatusBadge,
  formatPayoutFiat,
  formatUsd,
} from '@/components/shared/StatusBadge';
import { CONTRACT_ADDRESSES, getExplorerAddressUrl } from '@/config/contracts';
import { useZawiraStore } from '@/store/useZawiraStore';
import { TradeState, type SupplierLanguage } from '@/types/domain';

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
    noLoginNote: 'Zero account registration, zero app install, clean onshore settlement in 15–120 minutes.',
    auditDrawerTitle: 'Independent Digital Settlement Proof & Audit Reference',
    fobMilestone: 'Instant release upon verified Guangzhou/Yiwu Warehouse Receipt attestation.',
    dapMilestone: 'Release upon Mombasa arrival & 48–72h buyer inspection window.',
    settledReceiptNote: 'Funds have been released to your onshore settlement bank account.',
    ringFencedNote: '100% principal ring-fenced under Kenya VASP no-encumbrance rules ($0 yield).',
  },
  zh: {
    dir: 'ltr',
    badgeLocked: '100% 货款已全额锁定托管 — 可安心安排发货',
    badgeSettled: '人民币货款已完成境内银行打款结算',
    badgePending: '订单已创建 — 等待肯尼亚买方银行入金',
    badgeQuarantined: '合规审查冻结中 — 暂缓放款',
    subtitle: 'Zawira 机构级 B2B 贸易资金托管证明 · 供应商免登录查验',
    payoutLabel: '锁定境内实收货款金额',
    buyerLabel: '认证买方企业 (肯尼亚)',
    invoiceLabel: '形式发票编号 (PI)',
    milestoneLabel: '自动放款里程碑条件',
    bankLabel: '收款企业境内银行账户',
    payoutChannelLabel: '持牌合规结算通道',
    noLoginNote: '无需注册账户，无需下载应用，里程碑核验通过后 15–120 分钟直达境内人民币账户。',
    auditDrawerTitle: '独立数字托管存证与链上核验记录',
    fobMilestone: '广州/义乌认证集运仓提交带地理标签的 SHA-256 入库单后即时放款。',
    dapMilestone: '货物抵达蒙巴萨清关并完成 48–72 小时验货窗口后自动放款。',
    settledReceiptNote: '全部货款已通过持牌结算通道汇入贵司境内银行账户。',
    ringFencedNote: '买方 100% 本金独立隔离托管（零挪用、零收益占用），保障供应商回款安全。',
  },
  ar: {
    dir: 'rtl',
    badgeLocked: 'تم تأمين وحجز ١٠٠٪ من قيمة الفاتورة — آمن للشحن',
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
    noLoginNote: 'بدون تسجيل حساب أو تطبيقات — تسوية بنكية محلية خلال ١٥ إلى ١٢٠ دقيقة.',
    auditDrawerTitle: 'سجل التحقق الرقمي المستقل ومرجع التدقيق',
    fobMilestone: 'إفراج فوري فور اعتماد إيصال المستودع الموثق بختم SHA-256.',
    dapMilestone: 'الإفراج بعد الوصول إلى مومباسا وفترة الفحص (٤٨–٧٢ ساعة).',
    settledReceiptNote: 'تم تحويل الأموال بنجاح إلى حسابكم البنكي المحلي.',
    ringFencedNote: '١٠٠٪ من أصل المبلغ محجوز في حساب ضمان معزول تماماً بدون أي تصرف.',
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

export const SupplierTrustPage: React.FC = () => {
  const { orderId } = useParams<{ orderId: string }>();
  const navigate = useNavigate();
  const { orders, supplierLanguage, setSupplierLanguage } = useZawiraStore();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const order = orders.find((o) => o.id === orderId) ?? orders[0];
  const t = I18N[supplierLanguage];
  if (!order) return null;

  const isSettled =
    order.state === TradeState.SETTLED_RELEASED || order.state === TradeState.SETTLED_SPLIT;
  const isLocked =
    order.state === TradeState.FUNDED_IN_TRANSIT ||
    order.state === TradeState.CUSTOMS_HOLD_EXTENDED ||
    order.state === TradeState.INSPECTION_WINDOW ||
    order.state === TradeState.DISPUTED_MULTISIG;
  const isQuarantined = order.state === TradeState.QUARANTINED_COMPLIANCE;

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
          <div className={`rounded-2xl border p-4 flex items-center justify-between gap-3 ${bannerStyle}`}>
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

          <div className="rounded-2xl bg-[#F7F5F0] border border-[#E7E5DF] p-6 text-center space-y-1.5">
            <p className="text-xs font-medium text-[#64615B]">{t.payoutLabel}</p>
            <p className="font-mono-num text-3xl sm:text-4xl font-extrabold text-[#18181B]">
              {order.state === TradeState.SETTLED_SPLIT && order.dispute?.sellerPayoutUsd
                ? formatPayoutFiat(
                    order.dispute.sellerPayoutUsd * order.payoutRatePerUsd,
                    order.payoutCurrency
                  )
                : formatPayoutFiat(order.supplierPayoutFiat, order.payoutCurrency)}
            </p>
            <p className="font-mono-num text-xs text-[#64615B]">
              USD Equivalent:{' '}
              {formatUsd(
                order.state === TradeState.SETTLED_SPLIT && order.dispute?.sellerPayoutUsd
                  ? order.dispute.sellerPayoutUsd
                  : order.principalUsd
              )}{' '}
              · Ref {order.orderRef}
            </p>
          </div>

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