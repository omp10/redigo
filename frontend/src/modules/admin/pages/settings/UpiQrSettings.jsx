import React, { useState } from 'react';
import { Loader2, QrCode, Upload } from 'lucide-react';
import toast from 'react-hot-toast';
import { adminService } from '../../services/adminService';
import { uploadService } from '../../../../shared/services/uploadService';

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

const readAsDataUrl = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read this image'));
    reader.readAsDataURL(file);
  });

const UpiQrSettings = ({ value, onSaved }) => {
  const saved = value || {};
  const [draft, setDraft] = useState({
    enabled: saved.enabled === '1' ? '1' : '0',
    image: saved.image || '',
    upi_id: saved.upi_id || '',
    payee_name: saved.payee_name || '',
  });
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const setField = (key, fieldValue) => setDraft((current) => ({ ...current, [key]: fieldValue }));
  const hasChanges = Object.keys(draft).some(
    (key) => draft[key] !== (saved[key] || (key === 'enabled' ? '0' : '')),
  );

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Choose an image file');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error('Choose an image smaller than 5 MB');
      return;
    }

    setUploading(true);
    try {
      const response = await uploadService.uploadImage(await readAsDataUrl(file), 'payment-qr');
      const url = response?.url || response?.data?.url;
      if (!url) throw new Error('Could not upload the QR code');
      // A newly uploaded QR is meant for customers, so switch it on. Nothing is live until it is saved.
      setDraft((current) => ({ ...current, image: url, enabled: '1' }));
    } catch (error) {
      toast.error(error?.message || 'Could not upload the QR code');
    } finally {
      setUploading(false);
    }
  };

  const save = async () => {
    if (draft.enabled === '1' && !draft.image) {
      toast.error('Upload a QR code first');
      return;
    }

    setSaving(true);
    try {
      const response = await adminService.updatePaymentSettings({ upi_qr: draft });
      onSaved(response?.data?.data || response?.data || response || {});
      toast.success('UPI QR saved');
    } catch (error) {
      toast.error(error?.response?.data?.message || error?.message || 'Could not save the UPI QR');
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    'w-full rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-800 outline-none transition-colors focus:border-indigo-500 focus:ring-1 focus:ring-indigo-500';

  return (
    <section className="mb-8 rounded-xl border border-gray-200 bg-white shadow-sm" aria-labelledby="upi-qr-title">
      <div className="flex items-start justify-between gap-4 border-b border-gray-100 p-6">
        <div>
          <h2 id="upi-qr-title" className="text-base font-semibold text-gray-900">UPI QR code</h2>
          <p className="mt-1 text-sm text-gray-600">
            Customers see this QR when they choose QR code for a rental advance. You check each payment before approving the booking.
          </p>
        </div>
        <label className="flex shrink-0 cursor-pointer items-center gap-2 text-sm font-medium text-gray-700">
          <input
            type="checkbox"
            checked={draft.enabled === '1'}
            onChange={(event) => setField('enabled', event.target.checked ? '1' : '0')}
            className="h-5 w-5 accent-[#168044]"
          />
          Show to customers
        </label>
      </div>

      <div className="grid gap-6 p-6 md:grid-cols-[208px_1fr]">
        <div>
          <div className="flex h-52 w-52 items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
            {uploading ? (
              <Loader2 className="animate-spin text-indigo-600" size={28} />
            ) : draft.image ? (
              <img src={draft.image} alt="Current UPI QR code" className="h-full w-full bg-white object-contain p-2" />
            ) : (
              <div className="text-center text-gray-500">
                <QrCode className="mx-auto" size={32} />
                <p className="mt-2 text-sm">No QR code yet</p>
              </div>
            )}
          </div>
          <label className="mt-3 flex w-52 cursor-pointer items-center justify-center gap-2 rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50">
            <Upload size={16} /> {draft.image ? 'Change QR code' : 'Upload QR code'}
            <input type="file" accept="image/*" className="sr-only" onChange={handleFile} disabled={uploading} />
          </label>
        </div>

        <div className="space-y-4">
          <div>
            <label htmlFor="upi-id" className="mb-1.5 block text-sm font-medium text-gray-700">UPI ID (optional)</label>
            <input
              id="upi-id"
              value={draft.upi_id}
              onChange={(event) => setField('upi_id', event.target.value.trim())}
              placeholder="name@bank"
              className={inputClass}
            />
          </div>
          <div>
            <label htmlFor="upi-payee" className="mb-1.5 block text-sm font-medium text-gray-700">Account name (optional)</label>
            <input
              id="upi-payee"
              value={draft.payee_name}
              onChange={(event) => setField('payee_name', event.target.value)}
              placeholder="Name customers see in their UPI app"
              className={inputClass}
            />
          </div>
          {draft.image && draft.enabled !== '1' ? (
            <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Customers cannot pay by UPI yet. Tick "Show to customers" and save.
            </p>
          ) : null}
          <button
            type="button"
            onClick={save}
            disabled={saving || uploading || !hasChanges}
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {saving ? <Loader2 size={16} className="animate-spin" /> : null}
            {saving ? 'Saving...' : 'Save UPI QR'}
          </button>
        </div>
      </div>
    </section>
  );
};

export default UpiQrSettings;
