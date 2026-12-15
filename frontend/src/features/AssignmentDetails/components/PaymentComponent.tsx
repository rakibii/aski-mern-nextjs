import React from 'react';
import { CreditCard, Shield } from 'lucide-react';
import { Assignment, useProcessPaymentMutation } from '@/lib/services/assignments';
import { toast } from 'sonner';
import { DEFAULT_CURRENCY, formatCurrency } from '@/lib/currency';

interface PaymentComponentProps {
  assignment: Assignment;
  onPaymentComplete?: (assignment: Assignment) => void;
  currency?: string;
}

const PaymentComponent: React.FC<PaymentComponentProps> = ({
  assignment,
  onPaymentComplete,
  currency,
}) => {
  const activeCurrency = currency || DEFAULT_CURRENCY;
  const formatAmount = (value?: number) => formatCurrency(value, activeCurrency);
  const paymentAmount =
    assignment.agreedPrice ??
    assignment.paymentAmount ??
    assignment.budget ??
    assignment.estimatedCost ??
    0;
  const isPaid = assignment.paymentStatus === 'paid';
  const [paymentMethod, setPaymentMethod] = React.useState('bkash');
  const [processPayment, { isLoading }] = useProcessPaymentMutation();

  const handlePayNow = async () => {
    if (!paymentAmount || paymentAmount <= 0) {
      toast.error('Invalid payment amount');
      return;
    }

    try {
      // The server charges the agreed price; no amount is sent from here.
      const result = await processPayment({
        id: assignment._id,
        method: paymentMethod,
      }).unwrap();

      const checkoutUrl = result?.data?.checkoutUrl;
      if (!checkoutUrl) {
        toast.error('Payment link not available. Please try again.');
        return;
      }

      if (onPaymentComplete) {
        onPaymentComplete(assignment);
      }
      window.location.href = checkoutUrl;
    } catch {
      // Error toast handled by centralized middleware
    }
  };

  return (
    <div className="rounded-2xl border border-gray-100 bg-white p-4 sm:p-5">
      <h2 className="text-lg font-bold text-gray-900 mb-4">Payment</h2>
      {isPaid && (
        <div className="mb-6 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700">
          Payment already completed. You can proceed to the submission stage.
        </div>
      )}

      <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4 space-y-3">
        <div className="flex justify-between text-sm">
          <span className="text-gray-600">Assignment fee</span>
          <span className="font-medium">{formatAmount(paymentAmount)}</span>
        </div>
        <div className="flex justify-between gap-3 text-sm">
          <span className="text-gray-600">Gateway fee</span>
          <span className="font-medium text-right">Calculated by UddoktaPay</span>
        </div>
        <div className="flex justify-between text-lg font-bold pt-2 border-t border-gray-200">
          <span>Total</span>
          <span>{formatAmount(paymentAmount)}</span>
        </div>
      </div>

      <div className="flex items-center space-x-2 text-sm text-gray-600 mt-4">
        <Shield size={16} className="text-primary-500" />
        <span>You will complete payment securely on UddoktaPay</span>
      </div>

      <div className="mt-4">
        <label htmlFor="payment-method" className="block text-sm font-medium text-gray-700 mb-2">
          Payment method
        </label>
        <select
          id="payment-method"
          value={paymentMethod}
          onChange={(event) => setPaymentMethod(event.target.value)}
          disabled={isLoading || isPaid}
          className="h-11 w-full rounded-xl border border-gray-200 bg-white px-3 text-sm text-gray-800 focus:border-primary-500 focus:outline-none focus:ring-4 focus:ring-primary-500/15 disabled:opacity-60"
        >
          <option value="bkash">bKash</option>
          <option value="nagad">Nagad</option>
          <option value="rocket">Rocket</option>
        </select>
      </div>

      <button
        type="button"
        onClick={handlePayNow}
        disabled={isLoading || isPaid}
        className="w-full mt-6 px-6 py-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-semibold shadow-sm shadow-primary-600/20 transition-colors flex items-center justify-center space-x-2 disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <CreditCard size={18} />
        <span>{isLoading ? 'Initializing...' : 'Continue to Payment'}</span>
      </button>
    </div>
  );
};

export default PaymentComponent;
