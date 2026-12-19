import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { QrCode } from 'lucide-react';

interface TicketQrCodeProps {
  value: string;
  size?: number;
  alt?: string;
}

export const TicketQrCode: React.FC<TicketQrCodeProps> = ({
  value,
  size = 136,
  alt = 'Booking pass QR code',
}) => {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    let active = true;
    const payload = value.trim();
    if (!payload) {
      setDataUrl('');
      return;
    }

    QRCode.toDataURL(payload, {
      width: size * 2,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setDataUrl(url);
      })
      .catch(() => {
        if (active) setDataUrl('');
      });

    return () => {
      active = false;
    };
  }, [value, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="rounded-xl bg-white border border-slate-200 flex items-center justify-center text-slate-300"
        aria-label={alt}
      >
        <QrCode className="w-10 h-10" strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      width={size}
      height={size}
      alt={alt}
      className="block rounded-xl bg-white p-1.5 border border-slate-200/90"
    />
  );
};
