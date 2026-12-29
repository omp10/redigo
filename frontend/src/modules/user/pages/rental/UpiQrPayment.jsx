import React, { useState } from 'react';
import { Check, Copy } from 'lucide-react';

const UpiQrPayment = ({ qr, amount, reference, onReferenceChange }) => {
  const [copied, setCopied] = useState(false);

  const copyUpiId = async () => {
    try {
      await navigator.clipboard.writeText(qr.upiId);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // The UPI ID stays visible, so it can still be typed by hand.
    }
  };

  return (
    <div className="space-y-4 border-t border-slate-100 pt-4">
      <div className="text-center">
        <p className="text-[15px] font-semibold text-slate-900">Scan and pay ₹{Number(amount).toLocaleString('en-IN')}</p>
        {qr.payeeName ? <p className="mt-0.5 text-[13px] text-slate-600">To {qr.payeeName}</p> : null}
        <img
          src={qr.image}
          alt="UPI QR code for payment"
          className="mx-auto mt-3 h-56 w-56 rounded-[14px] border border-slate-200 bg-white object-contain p-2"
        />
        {qr.upiId ? (
          <button
            type="button"
            onClick={copyUpiId}
            className="mt-3 inline-flex min-h-10 max-w-full items-center gap-2 rounded-[10px] bg-[#EEF7F1] px-3 text-[13px] font-semibold text-[#0F6A37]"
          >
            <span className="truncate">{qr.upiId}</span>
            {copied ? <Check size={15} className="shrink-0" /> : <Copy size={15} className="shrink-0" />}
            <span className="shrink-0">{copied ? 'Copied' : 'Copy'}</span>
          </button>
        ) : null}
      </div>

      <div>
        <label htmlFor="upi-reference" className="text-[14px] font-semibold text-slate-900">
          UPI transaction ID (UTR)
        </label>
        <input
          id="upi-reference"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          maxLength={12}
          value={reference}
          onChange={(event) => onReferenceChange(event.target.value.replace(/\D/g, '').slice(0, 12))}
          placeholder="12-digit number"
          aria-describedby="upi-reference-hint"
          className="mt-1.5 h-12 w-full rounded-[12px] border border-slate-300 bg-white px-3.5 text-[16px] text-slate-900 outline-none focus:border-[#168044] focus:ring-1 focus:ring-[#168044]"
        />
        <p id="upi-reference-hint" className="mt-1.5 text-[13px] leading-relaxed text-slate-600">
          You will find it in the payment details of your UPI app. The admin uses it to check your payment.
        </p>
      </div>
    </div>
  );
};

export default UpiQrPayment;
