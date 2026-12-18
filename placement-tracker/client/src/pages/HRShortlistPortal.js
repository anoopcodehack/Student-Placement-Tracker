import React, { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import axios from 'axios';
import * as XLSX from 'xlsx';
import { toast } from 'react-toastify';

export default function HRShortlistPortal() {
  const { token } = useParams();
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [session, setSession] = useState(null);

  const [rollNoText, setRollNoText] = useState('');
  const [roundLabel, setRoundLabel] = useState('');
  const [details, setDetails] = useState('');
  const [updateStatus, setUpdateStatus] = useState('shortlisted');
  const [submitting, setSubmitting] = useState(false);
  const [submitResult, setSubmitResult] = useState(null);

  const loadSession = useCallback(async () => {
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await axios.get(`/api/hr-portal/session/${encodeURIComponent(token)}`);
      const data = res.data.data;
      setSession(data);
      setRoundLabel(data.roundLabel || 'Round 2 — Technical Interview');
      setDetails(data.defaultDetails || '');
    } catch (err) {
      setErrorMsg(err.response?.data?.message || 'Invalid or expired HR shortlist link.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (token) loadSession();
  }, [token, loadSession]);

  const parseTokens = (text) =>
    Array.from(
      new Set(
        String(text || '')
          .split(/[\s,;|\n\r]+/)
          .map((t) => t.trim().toUpperCase())
          .filter(Boolean)
      )
    );

  const toggleApplicantRoll = (rollNo) => {
    const clean = String(rollNo || '').trim().toUpperCase();
    if (!clean) return;
    const current = parseTokens(rollNoText);
    if (current.includes(clean)) {
      setRollNoText(current.filter((r) => r !== clean).join('\n'));
    } else {
      setRollNoText([...current, clean].join('\n'));
    }
  };

  const handleSpreadsheetUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buffer = await file.arrayBuffer();
      const workbook = XLSX.read(buffer, { type: 'array' });
      const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json(firstSheet, { defval: '' });

      const extractedRolls = [];
      rows.forEach((row) => {
        const matchKey = Object.keys(row).find((k) =>
          /roll|usn|reg/i.test(k)
        );
        const val = matchKey ? row[matchKey] : Object.values(row)[0];
        if (val) extractedRolls.push(String(val).trim().toUpperCase());
      });

      const merged = Array.from(new Set([...parseTokens(rollNoText), ...extractedRolls.filter(Boolean)]));
      setRollNoText(merged.join('\n'));
      toast.success(`Loaded ${extractedRolls.length} Roll Numbers / USNs from "${file.name}".`);
    } catch {
      toast.error('Failed to parse Excel / CSV spreadsheet.');
    } finally {
      e.target.value = '';
    }
  };

  const handleSubmitShortlist = async (e) => {
    e.preventDefault();
    const list = parseTokens(rollNoText);
    if (list.length === 0) {
      toast.warning('Enter or upload at least one Roll Number / USN.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await axios.post(`/api/hr-portal/shortlist/${encodeURIComponent(token)}`, {
        rollNos: list,
        roundLabel,
        details,
        updateStatus,
      });
      setSubmitResult(res.data.data);
      toast.success(res.data.message || 'Shortlist submitted & students notified!');
      await loadSession();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Shortlist submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const selectedSet = new Set(parseTokens(rollNoText));

  return (
    <div style={{ minHeight: '100vh', background: '#f5f7f2', padding: '2rem 1rem' }}>
      <div style={{ maxWidth: 960, margin: '0 auto' }}>
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3 mb-4">
          <Link to="/" className="d-flex align-items-center gap-2 text-decoration-none">
            <img
              src="/Sayhadri-Logo-02.jpg"
              alt="Institution Logo"
              style={{ width: 40, height: 40, borderRadius: 10, objectFit: 'contain', background: '#fff', padding: 3, border: '1px solid #d9e1d2' }}
            />
            <div>
              <div style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: '1.15rem', color: '#112519', lineHeight: 1.1 }}>
                PlaceTrack HR Shortlist Portal
              </div>
              <div style={{ fontSize: '0.7rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                Zero-Trust Scoped Recruiter Magic Link
              </div>
            </div>
          </Link>
          <span className="badge bg-success-subtle text-success px-3 py-2">
            <i className="bi bi-shield-lock-fill me-1"></i>Token-Authenticated &amp; Audited
          </span>
        </div>

        {loading && (
          <div className="form-card text-center py-5">
            <div className="spinner-border text-primary mb-2" />
            <div className="fw-semibold">Validating Scoped HR Capability Token...</div>
          </div>
        )}

        {!loading && errorMsg && (
          <div className="form-card text-center py-5">
            <i className="bi bi-shield-exclamation text-danger" style={{ fontSize: '2.5rem' }}></i>
            <h5 className="mt-3 fw-bold text-danger">Access Denied or Link Expired</h5>
            <p className="text-muted mb-3">{errorMsg}</p>
            <p className="small text-muted mb-0">
              Ask the Training &amp; Placement Officer to mint a fresh HR Magic Link for your drive.
            </p>
          </div>
        )}

        {!loading && session && (
          <>
            <div className="form-card mb-4">
              <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
                <div>
                  <span className="badge bg-primary-subtle text-primary mb-2">{session.company?.industry || 'Recruitment Drive'}</span>
                  <h4 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, marginBottom: 4 }}>
                    {session.company?.name}
                  </h4>
                  <div className="text-muted small">
                    Roles: <strong>{(session.company?.roles || ['Software Engineer']).join(', ')}</strong> ·
                    Registered Candidates: <strong>{session.totalApplicants}</strong>
                  </div>
                </div>
                {session.expiresAt && (
                  <div className="text-end small text-muted">
                    <div>Link Expires At</div>
                    <strong>{new Date(session.expiresAt).toLocaleString()}</strong>
                  </div>
                )}
              </div>
            </div>

            {submitResult && (
              <div className="form-card mb-4" style={{ background: '#f0fdf4', border: '1.5px solid #86efac' }}>
                <div className="fw-bold text-success mb-2">
                  <i className="bi bi-check-circle-fill me-2"></i>
                  Shortlist Recorded &amp; Instant WebSocket Push Dispatched ({submitResult.pushDeliveredCount} notified)
                </div>
                <div className="small text-dark">
                  Matched <strong>{submitResult.matchedCount}</strong> of {submitResult.totalSubmitted} USNs for <strong>{submitResult.roundLabel}</strong>.
                  {submitResult.unmatchedRollNos?.length > 0 && (
                    <div className="mt-1 text-danger">
                      Unmatched USNs (not registered in this drive): {submitResult.unmatchedRollNos.join(', ')}
                    </div>
                  )}
                </div>
              </div>
            )}

            <div className="row g-4">
              <div className="col-lg-5">
                <form onSubmit={handleSubmitShortlist} className="form-card h-100">
                  <h6 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 700 }} className="mb-3">
                    <i className="bi bi-cloud-upload-fill text-success me-2"></i>Upload or Paste Shortlist USNs
                  </h6>

                  <div className="mb-3">
                    <label className="form-label fw-semibold small">Upload HR Spreadsheet (.xlsx / .csv)</label>
                    <input
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="form-control form-control-sm"
                      onChange={handleSpreadsheetUpload}
                    />
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold small">Round Label</label>
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      value={roundLabel}
                      onChange={(e) => setRoundLabel(e.target.value)}
                      required
                    />
                  </div>

                  <div className="row g-2 mb-3">
                    <div className="col-sm-6">
                      <label className="form-label fw-semibold small">Candidate Status</label>
                      <select
                        className="form-select form-select-sm"
                        value={updateStatus}
                        onChange={(e) => setUpdateStatus(e.target.value)}
                      >
                        <option value="shortlisted">Shortlisted</option>
                        <option value="in_progress">In Progress</option>
                        <option value="selected">Selected / Offer</option>
                      </select>
                    </div>
                    <div className="col-sm-6">
                      <label className="form-label fw-semibold small">Venue / Instructions</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Hall / Meet link..."
                        value={details}
                        onChange={(e) => setDetails(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="mb-3">
                    <label className="form-label fw-semibold small">
                      Shortlisted Roll Numbers ({selectedSet.size} queued)
                    </label>
                    <textarea
                      rows={6}
                      className="form-control form-control-sm"
                      style={{ fontFamily: 'monospace' }}
                      placeholder={'4SF21CS088\n4SF21CS102'}
                      value={rollNoText}
                      onChange={(e) => setRollNoText(e.target.value)}
                    />
                  </div>

                  <button
                    type="submit"
                    className="btn btn-primary w-100 fw-semibold"
                    disabled={submitting}
                  >
                    {submitting ? 'Updating & Pushing Live Alerts...' : `Confirm Shortlist (${selectedSet.size})`}
                  </button>
                </form>
              </div>

              <div className="col-lg-7">
                <div className="form-card h-100">
                  <h6 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 700 }} className="mb-3">
                    <i className="bi bi-people-fill text-primary me-2"></i>Registered Drive Roster (Click to Select)
                  </h6>
                  <div className="table-responsive" style={{ maxHeight: 420 }}>
                    <table className="table table-hover table-sm align-middle" style={{ fontSize: '0.82rem' }}>
                      <thead className="table-light">
                        <tr>
                          <th style={{ width: 32 }}></th>
                          <th>Roll No</th>
                          <th>Name</th>
                          <th>Branch</th>
                          <th>CGPA</th>
                          <th>Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {session.applicants.map((app) => {
                          const checked = selectedSet.has(String(app.rollNo || '').toUpperCase());
                          return (
                            <tr
                              key={app.applicationId}
                              style={{ cursor: 'pointer', background: checked ? '#f0fdf4' : 'transparent' }}
                              onClick={() => toggleApplicantRoll(app.rollNo)}
                            >
                              <td>
                                <input
                                  type="checkbox"
                                  className="form-check-input"
                                  checked={checked}
                                  onChange={() => {}}
                                />
                              </td>
                              <td className="fw-bold" style={{ fontFamily: 'monospace' }}>{app.rollNo}</td>
                              <td>{app.name}</td>
                              <td>{app.branch}</td>
                              <td>{app.cgpa ?? '—'}</td>
                              <td>
                                <span className="badge bg-light text-dark border text-capitalize">
                                  {app.status}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
                        {session.applicants.length === 0 && (
                          <tr>
                            <td colSpan={6} className="text-center text-muted py-4">
                              No students registered for this drive yet.
                            </td>
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
