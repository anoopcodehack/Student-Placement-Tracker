import React, { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate, Link } from 'react-router-dom';
import axios from 'axios';

export default function VerifyOffer() {
  const { verificationId: paramId } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const sigParam = searchParams.get('sig') || '';
  const checksumParam = searchParams.get('checksum') || '';
  const [lookupInput, setLookupInput] = useState(paramId || '');
  const [loading, setLoading] = useState(Boolean(paramId));
  const [result, setResult] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const verifyCertificate = useCallback(async (id, sig = '', checksum = '') => {
    const cleanId = String(id || '').trim().toUpperCase();
    if (!cleanId) return;
    setLoading(true);
    setErrorMsg('');
    setResult(null);
    try {
      const isAudit = cleanId.startsWith('NAAC-');
      const endpoint = isAudit
        ? `/api/stats/verify-audit/${encodeURIComponent(cleanId)}`
        : `/api/verify/${encodeURIComponent(cleanId)}`;
      const params = isAudit
        ? (checksum ? { checksum } : {})
        : (sig ? { sig } : {});
      const res = await axios.get(endpoint, { params });
      setResult({ ...res.data, kind: isAudit ? 'audit' : 'offer' });
    } catch (err) {
      if (err.response?.data) {
        const isAudit = cleanId.startsWith('NAAC-');
        setResult({ ...err.response.data, kind: isAudit ? 'audit' : 'offer' });
        setErrorMsg(err.response.data.message || 'Verification failed');
      } else {
        setErrorMsg('Unable to reach verification server');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (paramId) {
      setLookupInput(paramId);
      verifyCertificate(paramId, sigParam, checksumParam);
    }
  }, [paramId, sigParam, checksumParam, verifyCertificate]);

  const handleLookupSubmit = (e) => {
    e.preventDefault();
    const clean = lookupInput.trim().toUpperCase();
    if (!clean) return;
    navigate(`/verify/${encodeURIComponent(clean)}`);
  };

  const status = result?.status;
  const isAuthentic = result?.success && status === 'VERIFIED';
  const data = result?.data;

  return (
    <div style={{ minHeight: '100vh', background: '#f5f7f2', padding: '2rem 1rem' }}>
      <div style={{ maxWidth: 780, margin: '0 auto' }}>
        {/* Header Bar */}
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <Link to="/" className="d-flex align-items-center gap-2 text-decoration-none">
            <img
              src="/Sayhadri-Logo-02.jpg"
              alt="Institution Logo"
              style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'contain', background: '#fff', padding: 3, border: '1px solid #d9e1d2' }}
            />
            <div>
              <div style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: '1.15rem', color: '#112519', lineHeight: 1.1 }}>
                PlaceTrack Public Audit
              </div>
              <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Cryptographic Offer Letter Verification
              </div>
            </div>
          </Link>

          <Link to="/login" className="btn btn-sm btn-outline-primary">
            <i className="bi bi-box-arrow-in-right me-1"></i>Portal Login
          </Link>
        </div>

        {/* Verification ID Lookup Form */}
        <form onSubmit={handleLookupSubmit} className="form-card mb-4">
          <label className="form-label fw-bold" style={{ fontSize: '0.82rem' }}>
            Verify Offer Certificate or NAAC/NIRF Audit ID
          </label>
          <div className="input-group">
            <span className="input-group-text bg-white">
              <i className="bi bi-qr-code-scan text-primary"></i>
            </span>
            <input
              type="text"
              className="form-control"
              placeholder="e.g. OFFER-2027-A1B2C3 or NAAC-521-2027-A1B2C3"
              value={lookupInput}
              onChange={e => setLookupInput(e.target.value.toUpperCase())}
            />
            <button type="submit" className="btn btn-primary px-4 fw-semibold">
              Verify Now
            </button>
          </div>
          <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: 6 }}>
            Recruiters, HR teams, and NAAC/NIRF accreditation auditors can verify authenticity without logging in.
          </div>
        </form>

        {/* Loading State */}
        {loading && (
          <div className="form-card text-center py-5">
            <div className="spinner-border text-primary mb-3" />
            <div className="fw-semibold">Running SHA-256 &amp; HMAC Signature Verification...</div>
          </div>
        )}

        {/* Result Card */}
        {!loading && result && (
          <div className="form-card">
            {/* Status Banner */}
            <div
              className="p-4 rounded mb-4 d-flex align-items-center gap-3"
              style={{
                background: isAuthentic ? '#f0fdf4' : '#fef2f2',
                border: `1.5px solid ${isAuthentic ? '#86efac' : '#fca5a5'}`,
              }}
            >
              <div style={{
                width: 52, height: 52, borderRadius: 14, flexShrink: 0,
                background: isAuthentic ? '#1f5c3a' : '#dc2626',
                color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.6rem',
              }}>
                <i className={`bi ${isAuthentic ? 'bi-patch-check-fill' : 'bi-shield-exclamation'}`}></i>
              </div>
              <div>
                <div style={{
                  fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: '1.15rem',
                  color: isAuthentic ? '#14532d' : '#991b1b',
                }}>
                  {isAuthentic
                    ? 'AUTHENTIC & CRYPTOGRAPHICALLY VERIFIED'
                    : status === 'REVOKED'
                      ? 'CERTIFICATE REVOKED BY INSTITUTION'
                      : status === 'TAMPERED'
                        ? 'TAMPER ALERT — SIGNATURE MISMATCH'
                        : 'INVALID OR UNREGISTERED CERTIFICATE'}
                </div>
                <div style={{ fontSize: '0.84rem', color: isAuthentic ? '#166534' : '#b91c1c' }}>
                  {data?.cryptography?.reason || errorMsg}
                  {data?.revokedReason && ` (${data.revokedReason})`}
                </div>
              </div>
            </div>

            {data && result?.kind === 'audit' && (
              <>
                <h6 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 700, marginBottom: '0.85rem' }}>
                  Verified NAAC Criterion 5.2.1 &amp; NIRF Statutory Metrics
                </h6>
                <div className="row g-3 mb-4">
                  {[
                    { label: 'Audit Scope', value: `${data.batch || 'All Batches'} · Branch: ${data.branch || 'All'}`, icon: 'bi-mortarboard-fill' },
                    { label: 'NAAC 5.2.1 Placement Rate', value: `${data.metrics?.placementRate ?? 0}% (${data.metrics?.placedStudents ?? 0} / ${data.metrics?.totalStudents ?? 0})`, icon: 'bi-percent' },
                    {
                      label: 'Statutory Median CTC (NIRF)',
                      value: `₹${data.metrics?.medianPackage ?? 0} LPA (${data.metrics?.medianMethod === 'even_average' ? 'Even-Cohort Avg' : data.metrics?.medianMethod === 'odd_middle' ? 'Odd-Cohort Mid' : 'N/A'})`,
                      icon: 'bi-bar-chart-line-fill',
                    },
                    { label: 'Mean & Highest CTC', value: `Avg ₹${data.metrics?.avgPackage ?? 0} LPA · Max ₹${data.metrics?.maxPackage ?? 0} LPA`, icon: 'bi-currency-rupee' },
                    { label: 'Report Reference', value: data.reportRef || '—', icon: 'bi-file-earmark-check-fill' },
                    { label: 'Canonical Audit Timestamp', value: data.cryptography?.canonicalTimestamp || '—', icon: 'bi-clock-fill' },
                  ].map((item, idx) => (
                    <div key={idx} className="col-md-6">
                      <div className="p-3 rounded border bg-light h-100">
                        <div style={{ fontSize: '0.68rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
                          <i className={`bi ${item.icon} me-1`}></i>{item.label}
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '0.92rem', color: '#0f172a' }}>{item.value}</div>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="p-3 rounded border mb-3" style={{ background: '#f8fafc' }}>
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                    <span style={{ fontWeight: 700, fontSize: '0.84rem', color: '#1f5c3a' }}>
                      <i className="bi bi-lock-fill me-1"></i>Cryptographic Audit Proof ({data.cryptography?.algorithm})
                    </span>
                    <span className="badge bg-white text-dark border">Audit ID: {data.auditId}</span>
                  </div>
                  <div className="row g-2 mb-2" style={{ fontSize: '0.78rem' }}>
                    <div className="col-sm-6">
                      <span className={`badge ${data.cryptography?.digestMatch ? 'bg-success' : 'bg-danger'} me-2`}>
                        {data.cryptography?.digestMatch ? 'PASS' : 'FAIL'}
                      </span>
                      SHA-256 Digest Integrity
                    </div>
                    <div className="col-sm-6">
                      <span className={`badge ${data.cryptography?.signatureMatch ? 'bg-success' : 'bg-danger'} me-2`}>
                        {data.cryptography?.signatureMatch ? 'PASS' : 'FAIL'}
                      </span>
                      Institutional HMAC Seal
                    </div>
                  </div>
                  <div style={{ fontFamily: 'monospace', fontSize: '0.72rem', color: '#475569', wordBreak: 'break-all' }}>
                    SHA-256 Checksum: {data.cryptography?.checksumSha256}
                  </div>
                </div>

                <div className="p-2 px-3 rounded d-flex flex-wrap align-items-center gap-2" style={{ background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: '0.76rem', color: '#1e3a8a' }}>
                  <i className="bi bi-shield-check"></i>
                  <span>
                    <strong>Accreditation Standard:</strong> Aggregate statutory NAAC/NIRF metrics verified cleanly with zero individual student PII exposed.
                  </span>
                </div>
              </>
            )}

            {data && result?.kind !== 'audit' && (
              <>
                {/* Verified Offer Details */}
                <h6 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 700, marginBottom: '0.85rem' }}>
                  Verified Offer Credential Details
                </h6>
                <div className="row g-3 mb-4">
                  {[
                    { label: 'Candidate Name', value: data.studentName, icon: 'bi-person-badge-fill' },
                    { label: 'Recruiting Company', value: data.companyName, icon: 'bi-building-fill' },
                    { label: 'Designation / Role', value: data.designation, icon: 'bi-briefcase-fill' },
                    { label: 'Verified Package (CTC)', value: `₹${data.packageLPA} LPA (${data.offerType})`, icon: 'bi-currency-rupee' },
                    { label: 'Offer Date', value: data.dateOfOffer ? new Date(data.dateOfOffer).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }) : '—', icon: 'bi-calendar-check-fill' },
                    { label: 'Academic Cohort', value: [data.branch, data.batch ? `Batch ${data.batch}` : ''].filter(Boolean).join(' · ') || 'Verified Student', icon: 'bi-mortarboard-fill' },
                  ].map((item, idx) => (
                    <div key={idx} className="col-md-6">
                      <div className="p-3 rounded border bg-light h-100">
                        <div style={{ fontSize: '0.68rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
                          <i className={`bi ${item.icon} me-1`}></i>{item.label}
                        </div>
                        <div style={{ fontWeight: 700, fontSize: '0.96rem', color: '#0f172a' }}>{item.value}</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Cryptographic Audit Proof */}
                <div className="p-3 rounded border mb-3" style={{ background: '#f8fafc' }}>
                  <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-2">
                    <span style={{ fontWeight: 700, fontSize: '0.84rem', color: '#1f5c3a' }}>
                      <i className="bi bi-lock-fill me-1"></i>Cryptographic Integrity Proof ({data.cryptography?.algorithm})
                    </span>
                    <span className="badge bg-white text-dark border">ID: {data.verificationId}</span>
                  </div>
                  <div className="row g-2 mb-2" style={{ fontSize: '0.78rem' }}>
                    <div className="col-sm-6">
                      <span className={`badge ${data.cryptography?.hashValid ? 'bg-success' : 'bg-danger'} me-2`}>
                        {data.cryptography?.hashValid ? 'PASS' : 'FAIL'}
                      </span>
                      SHA-256 Payload Integrity
                    </div>
                    <div className="col-sm-6">
                      <span className={`badge ${data.cryptography?.signatureValid ? 'bg-success' : 'bg-danger'} me-2`}>
                        {data.cryptography?.signatureValid ? 'PASS' : 'FAIL'}
                      </span>
                      Institutional HMAC Signature
                    </div>
                  </div>
                  <div style={{ fontFamily: 'monospace', fontSize: '0.72rem', color: '#475569', wordBreak: 'break-all' }}>
                    SHA-256: {data.cryptography?.certificateHash}
                  </div>
                </div>

                {/* Privacy Redaction Notice */}
                <div className="p-2 px-3 rounded d-flex flex-wrap align-items-center gap-2" style={{ background: '#eff6ff', border: '1px solid #bfdbfe', fontSize: '0.76rem', color: '#1e3a8a' }}>
                  <i className="bi bi-eye-slash-fill"></i>
                  <span>
                    <strong>Privacy Standard:</strong> Sensitive student PII ({(data.privacyRedacted || []).join(', ')}) is strictly withheld from public verification endpoints.
                  </span>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
