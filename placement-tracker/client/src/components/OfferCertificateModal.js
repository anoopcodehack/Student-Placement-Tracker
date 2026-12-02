import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import {
  buildVerifyUrl,
  generateOfferQrDataUrl,
  downloadOfferCertificatePDF,
} from '../utils/offerCertificateGenerator';

export default function OfferCertificateModal({ placement, onClose }) {
  const [qrUrl, setQrUrl] = useState('');
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!placement?.verificationId) return;
    generateOfferQrDataUrl(placement)
      .then(setQrUrl)
      .catch(() => toast.error('Failed to render QR Code'));
  }, [placement]);

  if (!placement) return null;

  const verifyUrl = buildVerifyUrl(placement);

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(verifyUrl);
    toast.success('Public verification link copied!');
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await downloadOfferCertificatePDF(placement);
      toast.success('Official Digital Offer Certificate PDF downloaded!');
    } catch {
      toast.error('Could not generate PDF certificate');
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 1055,
        background: 'rgba(15, 23, 42, 0.65)', backdropFilter: 'blur(4px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
      onClick={onClose}
    >
      <div
        className="form-card"
        style={{ maxWidth: 640, width: '100%', maxHeight: '92vh', overflowY: 'auto', position: 'relative' }}
        onClick={e => e.stopPropagation()}
      >
        <div className="d-flex justify-content-between align-items-center pb-3 mb-3 border-bottom">
          <div className="d-flex align-items-center gap-2">
            <div style={{
              width: 38, height: 38, borderRadius: 10,
              background: placement.isRevoked ? '#fee2e2' : '#dcfce7',
              color: placement.isRevoked ? '#dc2626' : '#1f5c3a',
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem',
            }}>
              <i className={`bi ${placement.isRevoked ? 'bi-shield-x' : 'bi-patch-check-fill'}`}></i>
            </div>
            <div>
              <h5 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, margin: 0 }}>
                Digital Offer Certificate
              </h5>
              <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                Cryptographically signed with SHA-256 + HMAC-SHA256
              </div>
            </div>
          </div>
          <button type="button" className="btn-close" onClick={onClose} aria-label="Close"></button>
        </div>

        <div className="row g-3 align-items-center mb-3">
          <div className="col-md-7">
            <div className="p-3 rounded border" style={{ background: 'var(--bg)' }}>
              <div className="mb-2">
                <span className="badge" style={{
                  background: placement.isRevoked ? '#fee2e2' : '#e6eada',
                  color: placement.isRevoked ? '#991b1b' : '#1f5c3a',
                  fontSize: '0.74rem', fontWeight: 700,
                }}>
                  {placement.verificationId}
                </span>
                {placement.isRevoked && (
                  <span className="badge bg-danger ms-2">REVOKED</span>
                )}
              </div>
              <div style={{ fontWeight: 800, fontSize: '1.1rem', fontFamily: 'Syne, sans-serif' }}>
                {placement.student?.name}
              </div>
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                {placement.student?.branch} {placement.student?.batch ? `· Batch ${placement.student.batch}` : ''}
              </div>
              <div style={{ fontSize: '0.84rem' }} className="d-grid gap-1">
                <div><strong>Company:</strong> {placement.company?.name}</div>
                <div><strong>Designation:</strong> {placement.role}</div>
                <div><strong>Package:</strong> ₹{placement.package} LPA ({placement.offerType})</div>
                <div><strong>Offer Date:</strong> {placement.dateOfOffer ? new Date(placement.dateOfOffer).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Confirmed'}</div>
              </div>
            </div>
          </div>

          <div className="col-md-5 text-center">
            <div className="p-3 rounded border bg-white d-inline-block">
              {qrUrl ? (
                <img src={qrUrl} alt="Offer Verification QR" style={{ width: 156, height: 156, display: 'block' }} />
              ) : (
                <div style={{ width: 156, height: 156 }} className="d-flex align-items-center justify-content-center">
                  <div className="spinner-border spinner-border-sm text-primary" />
                </div>
              )}
              <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#1f5c3a', marginTop: 6, letterSpacing: '0.06em' }}>
                SCAN FOR PUBLIC AUDIT
              </div>
            </div>
          </div>
        </div>

        {/* Cryptographic Hash Fingerprint */}
        <div className="p-3 rounded border mb-3" style={{ background: '#f8fafc', fontSize: '0.74rem', fontFamily: 'monospace', color: '#334155', wordBreak: 'break-all' }}>
          <div><strong>SHA-256 Digest:</strong> {placement.certificateHash}</div>
          <div className="mt-1"><strong>HMAC Signature:</strong> {placement.certificateSignature}</div>
        </div>

        {/* Action Buttons */}
        <div className="d-flex flex-wrap gap-2 justify-content-between">
          <div className="d-flex gap-2">
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={handleCopyLink}>
              <i className="bi bi-link-45deg me-1"></i>Copy Verify URL
            </button>
            <a
              href={verifyUrl}
              target="_blank"
              rel="noreferrer"
              className="btn btn-sm btn-outline-primary"
            >
              <i className="bi bi-box-arrow-up-right me-1"></i>Open Public Verification
            </a>
          </div>
          <button
            type="button"
            className="btn btn-sm btn-primary px-3"
            onClick={handleDownloadPdf}
            disabled={downloading}
          >
            <i className="bi bi-file-earmark-arrow-down-fill me-1"></i>
            {downloading ? 'Generating PDF...' : 'Download Signed PDF'}
          </button>
        </div>
      </div>
    </div>
  );
}
