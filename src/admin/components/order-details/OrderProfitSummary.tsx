import React, { useMemo } from 'react';
import { ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';
import { EurToInrTooltip } from '../EurToInrTooltip';

interface OrderProfitSummaryProps {
  status: string;
  bookingDate?: string;
  totalPrice: number;
  paymentPrice?: number;
  paymentCurrency?: string;
  vendorPayable?: string;
  vendorCurrency?: string;
  showPayments: boolean;
  onTogglePayments: () => void;
  paymentsDrawer?: React.ReactNode;
}

export const OrderProfitSummary: React.FC<OrderProfitSummaryProps> = ({
  status,
  bookingDate,
  totalPrice,
  paymentPrice,
  paymentCurrency,
  vendorPayable,
  vendorCurrency,
  showPayments,
  onTogglePayments,
  paymentsDrawer,
}) => {
  const metrics = useMemo(() => {
    const currency = (paymentCurrency || 'USD').toUpperCase();
    const vCurrency = (vendorCurrency || currency).toUpperCase();
    const gross = paymentPrice !== undefined ? Number(paymentPrice) : Number(totalPrice || 0);
    const pgFee = parseFloat((gross * 0.04).toFixed(2));
    const parsedVendor = parseFloat(String(vendorPayable || '').replace(/[^0-9.]/g, ''));
    const hasVendorCost = Number.isFinite(parsedVendor) && parsedVendor > 0;
    const vendorAmount = hasVendorCost ? parsedVendor : 0;
    const currenciesMatch = !hasVendorCost || vCurrency === currency;

    const s = String(status || '').toLowerCase();
    const isVoided = s === 'cancelled' || s === 'rejected';
    const refundedAmount = isVoided ? gross : 0;
    const netProfit = !currenciesMatch
      ? null
      : isVoided
      ? -pgFee
      : parseFloat((gross - pgFee - vendorAmount).toFixed(2));

    const marginPct =
      netProfit !== null && gross > 0
        ? Number(((netProfit / gross) * 100).toFixed(1))
        : null;

    const formatMoney = (amount: number, code = currency) => {
      try {
        return new Intl.NumberFormat('en-US', {
          style: 'currency',
          currency: code,
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        }).format(amount);
      } catch {
        return `${code} ${amount.toFixed(2)}`;
      }
    };

    return {
      currency,
      vCurrency,
      gross,
      pgFee,
      vendorAmount,
      hasVendorCost,
      currenciesMatch,
      isVoided,
      refundedAmount,
      netProfit,
      marginPct,
      formatMoney,
    };
  }, [status, totalPrice, paymentPrice, paymentCurrency, vendorPayable, vendorCurrency]);

  const isProfitable = (metrics.netProfit ?? 0) >= 0;

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      {/* Header */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
        <div>
          <h3 className="text-[14px] font-semibold text-slate-900 dark:text-white">
            Payment &amp; Profit
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Gross total, vendor cost &amp; net margin
          </p>
        </div>
        <span className="text-[11px] font-mono font-semibold text-slate-500 dark:text-slate-400">
          {metrics.currency}
        </span>
      </div>

      {/* Primary Net Profit Hero */}
      <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800">
        <p className="text-xs text-slate-500 dark:text-slate-400 mb-1">
          {metrics.isVoided ? 'Net Impact (Voided)' : 'Estimated Net Profit'}
        </p>

        {metrics.netProfit === null ? (
          <div className="flex items-start gap-2 text-xs text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/30 rounded-lg p-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              Mixed currencies ({metrics.currency} vs {metrics.vCurrency}). Convert vendor payable manually to view exact margin.
            </span>
          </div>
        ) : (
          <div className="flex items-baseline justify-between gap-3">
            <span
              className={`text-2xl font-bold font-mono tabular-nums tracking-tight ${
                isProfitable
                  ? 'text-emerald-600 dark:text-emerald-400'
                  : 'text-red-600 dark:text-red-400'
              }`}
            >
              <EurToInrTooltip
                amount={metrics.netProfit}
                bookingDate={bookingDate}
                currency={metrics.currency}
              >
                {metrics.netProfit < 0
                  ? `-${metrics.formatMoney(Math.abs(metrics.netProfit))}`
                  : metrics.formatMoney(metrics.netProfit)}
              </EurToInrTooltip>
            </span>

            {metrics.marginPct !== null && (
              <span
                className={`text-xs font-mono font-semibold tabular-nums ${
                  isProfitable
                    ? 'text-emerald-700 dark:text-emerald-300'
                    : 'text-red-600 dark:text-red-400'
                }`}
              >
                {metrics.marginPct > 0 ? '+' : ''}
                {metrics.marginPct}% margin
              </span>
            )}
          </div>
        )}
      </div>

      {/* Line-Item Breakdown (Hairline rows, no nested boxes) */}
      <dl className="px-5 py-3 divide-y divide-slate-100 dark:divide-slate-800/80 text-xs">
        <div className="py-2.5 flex items-center justify-between gap-3">
          <dt className="text-slate-600 dark:text-slate-400">Customer Paid (Gross)</dt>
          <dd className="font-mono font-semibold tabular-nums text-slate-900 dark:text-white">
            <EurToInrTooltip
              amount={metrics.gross}
              bookingDate={bookingDate}
              currency={metrics.currency}
            >
              {metrics.formatMoney(metrics.gross)}
            </EurToInrTooltip>
          </dd>
        </div>

        <div className="py-2.5 flex items-center justify-between gap-3">
          <dt className="text-slate-600 dark:text-slate-400">Payment Gateway (4%)</dt>
          <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
            <EurToInrTooltip
              amount={metrics.pgFee}
              bookingDate={bookingDate}
              currency={metrics.currency}
            >
              -{metrics.formatMoney(metrics.pgFee)}
            </EurToInrTooltip>
          </dd>
        </div>

        <div className="py-2.5 flex items-center justify-between gap-3">
          <dt className="text-slate-600 dark:text-slate-400">Vendor Payable</dt>
          <dd className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
            {metrics.hasVendorCost
              ? `-${metrics.formatMoney(metrics.vendorAmount, metrics.vCurrency)}`
              : metrics.formatMoney(0)}
          </dd>
        </div>

        <div className="py-2.5 flex items-center justify-between gap-3">
          <dt className="text-slate-600 dark:text-slate-400">Taxes (GST / TCS)</dt>
          <dd className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
            {metrics.formatMoney(0)}
          </dd>
        </div>

        {metrics.isVoided && (
          <div className="py-2.5 flex items-center justify-between gap-3">
            <dt className="text-red-600 dark:text-red-400 font-medium">Refunded Amount</dt>
            <dd className="font-mono font-semibold tabular-nums text-red-600 dark:text-red-400">
              <EurToInrTooltip
                amount={metrics.refundedAmount}
                bookingDate={bookingDate}
                currency={metrics.currency}
              >
                {metrics.formatMoney(metrics.refundedAmount)}
              </EurToInrTooltip>
            </dd>
          </div>
        )}
      </dl>

      {/* Expandable Payments Toggle */}
      <div className="px-5 py-3 border-t border-slate-100 dark:border-slate-800">
        <button
          type="button"
          onClick={onTogglePayments}
          className="w-full flex items-center justify-between text-xs font-semibold text-[#0b66f5] dark:text-blue-400 hover:opacity-85 transition-opacity cursor-pointer min-h-[32px]"
        >
          <span>{showPayments ? 'Hide payment transactions' : 'View payment transactions'}</span>
          {showPayments ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
        {showPayments && paymentsDrawer && (
          <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800">
            {paymentsDrawer}
          </div>
        )}
      </div>
    </div>
  );
};
