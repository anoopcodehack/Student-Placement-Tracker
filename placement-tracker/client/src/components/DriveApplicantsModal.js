import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { exportToExcel } from '../utils/exportUtils';
import { API_BASE_URL } from '../utils/runtimeConfig';

const STATUS_BADGES = {
  applied:     { bg: '#e2e8f0', color: '#334155', label: 'Applied' },
  shortlisted: { bg: '#fef3c7', color: '#b45309', label: 'Shortlisted' },
  in_progress: { bg: '#dbeafe', color: '#1d4ed8', label: 'In Progress' },
  selected:    { bg: '#dcfce7', color: '#166534', label: 'Selected' },
  rejected:    { bg: '#fee2e2', color: '#991b1b', label: 'Rejected' },
};

export default function DriveApplicantsModal({ companyId, companyName, onClose }) {
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState({ company: {}, total: 0, data: [] });
  const [search, setSearch] = useState('');
  const [exporting, setExporting] = useState(false);

  // Instant Round Shortlist Push Controls
  const [selectedIds, setSelectedIds] = useState([]);
  const [roundLabel, setRoundLabel] = useState('Round 2 — Technical Interview');
  const [roundDetails, setRoundDetails] = useState('');
  const [pushingShortlist, setPushingShortlist] = useState(false);
  const [updatingAppId, setUpdatingAppId] = useState(null);
  const [hrMagicLink, setHrMagicLink] = useState(null);
  const [mintingHrLink, setMintingHrLink] = useState(false);

  const fetchApplicants = useCallback(async () => {
    if (!companyId) return;
    setLoading(true);
    try {
      const res = await axios.get(`/api/applications/company/${companyId}/applicants`);
      setData(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to fetch applicants');
    } finally {
      setLoading(false);
    }
  }, [companyId]);

  useEffect(() => {
    fetchApplicants();
  }, [fetchApplicants]);

  const filteredApplicants = (data.data || []).filter(app => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      (app.name && app.name.toLowerCase().includes(q)) ||
      (app.rollNo && app.rollNo.toLowerCase().includes(q)) ||
      (app.branch && app.branch.toLowerCase().includes(q)) ||
      (app.email && app.email.toLowerCase().includes(q))
    );
  });

  const toggleSelect = (appId) => {
    setSelectedIds(prev => (
      prev.includes(appId) ? prev.filter(id => id !== appId) : [...prev, appId]
    ));
  };

  const selectAllApplied = () => {
    const appliedIds = filteredApplicants.map(a => a.applicationId);
    setSelectedIds(prev => (prev.length === appliedIds.length ? [] : appliedIds));
  };

  const selectByMinCgpa = (cutoff = 7.5) => {
    const matched = filteredApplicants
      .filter(a => Number(a.cgpa) >= cutoff)
      .map(a => a.applicationId);
    setSelectedIds(matched);
    toast.info(`Selected ${matched.length} candidate(s) with CGPA >= ${cutoff}`);
  };

  const handlePushShortlist = async () => {
    if (selectedIds.length === 0) {
      toast.warning('Select at least one candidate checkbox first');
      return;
    }
    setPushingShortlist(true);
    try {
      const res = await axios.post(`/api/applications/company/${companyId}/shortlist`, {
        applicationIds: selectedIds,
        roundLabel: roundLabel.trim() || 'Round 2 — Technical Interview',
        details: roundDetails.trim(),
      });
      toast.success(res.data.message || 'Round shortlist pushed live via WebSocket!');
      setSelectedIds([]);
      await fetchApplicants();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to push shortlist');
    } finally {
      setPushingShortlist(false);
    }
  };

  const handleStatusChange = async (applicationId, newStatus) => {
    setUpdatingAppId(applicationId);
    try {
      await axios.patch(`/api/applications/${applicationId}/status`, {
        status: newStatus,
        roundLabel: roundLabel.trim() || 'Round 2',
      });
      toast.success(`Updated candidate status to ${newStatus}`);
      setData(prev => ({
        ...prev,
        data: (prev.data || []).map(a =>
          a.applicationId === applicationId ? { ...a, status: newStatus } : a
        ),
      }));
    } catch (err) {
      toast.error(err.response?.data?.message || 'Status update failed');
    } finally {
      setUpdatingAppId(null);
    }
  };

  const handleGenerateHrLink = async () => {
    setMintingHrLink(true);
    try {
      const res = await axios.post('/api/hr-portal/generate-link', {
        companyId,
        roundLabel: roundLabel.trim() || 'Round 2 — Technical Interview',
        defaultDetails: roundDetails.trim(),
        expiresInHours: 24,
      });
      const sharePath = res.data?.data?.sharePath;
      const fullUrl = `${window.location.origin}${sharePath}`;
      setHrMagicLink({ url: fullUrl, expiresAt: res.data?.data?.expiresAt });
      navigator.clipboard?.writeText(fullUrl);
      toast.success('24h Scoped HR Magic Link minted & copied!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to generate HR magic link');
    } finally {
      setMintingHrLink(false);
    }
  };

  const handleExportExcel = () => {
    if (!data.data || data.data.length === 0) {
      toast.warning('No applicants to export');
      return;
    }
    setExporting(true);
    try {
      const excelRows = data.data.map((app, index) => {
        let resumeUrl = app.resume || '';
        if (resumeUrl && !resumeUrl.startsWith('http')) {
          resumeUrl = `${API_BASE_URL}${resumeUrl}`;
        }
        return {
          'S.No': index + 1,
          'USN / Roll No': app.rollNo || 'N/A',
          'Candidate Name': app.name,
          'Branch': app.branch || 'N/A',
          'Batch': app.batch || 'N/A',
          'CGPA': app.cgpa != null ? app.cgpa : 'N/A',
          '10th %': app.tenthPercent || 'N/A',
          '12th %': app.twelfthPercent || 'N/A',
          'Active Backlogs': app.backlogs != null ? app.backlogs : 0,
          'Email': app.email || 'N/A',
          'Phone': app.phone || 'N/A',
          'Resume Link': resumeUrl || 'Not uploaded',
          'Registration Date': app.appliedAt ? new Date(app.appliedAt).toLocaleDateString() : 'N/A',
          'Status': app.status || 'Applied'
        };
      });

      const cleanCompanyName = (companyName || data.company?.name || 'Company').replace(/[^a-zA-Z0-9_-]/g, '_');
      exportToExcel(excelRows, `${cleanCompanyName}_Applicants`);
      toast.success('Applicant list exported to Excel successfully!');
    } catch (err) {
      console.error('Export error:', err);
      toast.error('Failed to export to Excel');
    } finally {
      setExporting(false);
    }
  };

  return (
    <>
      <div className="modal-backdrop fade show" style={{ zIndex: 1040 }} onClick={onClose} />
      <div className="modal fade show d-block" style={{ zIndex: 1050 }} tabIndex="-1">
        <div className="modal-dialog modal-xl modal-dialog-centered modal-dialog-scrollable">
          <div className="modal-content" style={{ borderRadius: 16, border: 'none', boxShadow: '0 24px 80px rgba(0,0,0,0.2)' }}>
            
            {/* Modal Header */}
            <div className="modal-header border-bottom px-4 py-3">
              <div>
                <h5 className="modal-title fw-bold d-flex align-items-center gap-2 mb-1" style={{ fontFamily: 'Syne,sans-serif' }}>
                  <i className="bi bi-people-fill text-primary"></i>
                  {companyName || data.company?.name || 'Company'} — Registered Applicants &amp; Live Shortlist
                </h5>
                <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>
                  Total Registrations: <strong className="text-dark">{data.total || 0}</strong> students
                  {data.company?.packageRange && (
                    <span className="ms-3">
                      Package: <strong>₹{data.company.packageRange.min || '—'}–{data.company.packageRange.max || '—'} LPA</strong>
                    </span>
                  )}
                </p>
              </div>
              <button type="button" className="btn-close" onClick={onClose} aria-label="Close"></button>
            </div>

            {/* Instant Round Shortlist Broadcast Console */}
            <div className="px-4 py-3 border-bottom" style={{ background: '#f0fdf4' }}>
              <div className="d-flex flex-wrap align-items-end justify-content-between gap-2">
                <div style={{ flex: 1, minWidth: 200 }}>
                  <label className="form-label mb-1 fw-bold" style={{ fontSize: '0.72rem', color: '#14532d' }}>
                    <i className="bi bi-broadcast me-1"></i>Round Shortlist Label (WebSocket Push)
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={roundLabel}
                    onChange={e => setRoundLabel(e.target.value)}
                    placeholder="e.g. Round 2 — Technical Interview"
                  />
                </div>
                <div style={{ flex: 1, minWidth: 200 }}>
                  <label className="form-label mb-1 fw-bold" style={{ fontSize: '0.72rem', color: '#14532d' }}>
                    Instructions / Room / Meet Link (Optional)
                  </label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    value={roundDetails}
                    onChange={e => setRoundDetails(e.target.value)}
                    placeholder="e.g. Report at Placement Hall 2 at 2:30 PM"
                  />
                </div>
                <div className="d-flex gap-2 flex-wrap">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-success"
                    onClick={() => selectByMinCgpa(7.5)}
                    disabled={loading || filteredApplicants.length === 0}
                  >
                    Auto-Select CGPA ≥ 7.5
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-dark d-inline-flex align-items-center gap-1"
                    onClick={handleGenerateHrLink}
                    disabled={mintingHrLink}
                    title="Generate a 24-hour expiring shortlist portal link for Company HR"
                  >
                    <i className="bi bi-link-45deg"></i>
                    {mintingHrLink ? 'Minting...' : 'HR Magic Link'}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-warning fw-bold d-inline-flex align-items-center gap-1"
                    onClick={handlePushShortlist}
                    disabled={pushingShortlist || selectedIds.length === 0}
                  >
                    <i className="bi bi-send-exclamation-fill"></i>
                    {pushingShortlist ? 'Pushing Live...' : `Push Shortlist Live (${selectedIds.length})`}
                  </button>
                </div>
              </div>
              {hrMagicLink && (
                <div className="mt-2 p-2 rounded bg-white border d-flex flex-wrap align-items-center justify-content-between gap-2" style={{ fontSize: '0.75rem' }}>
                  <div className="text-truncate" style={{ maxWidth: '72%' }}>
                    <strong className="text-success me-1">External HR Link (24h):</strong>
                    <code>{hrMagicLink.url}</code>
                  </div>
                  <div className="d-flex gap-2">
                    <button
                      type="button"
                      className="btn btn-xs btn-outline-secondary py-0 px-2"
                      onClick={() => {
                        navigator.clipboard?.writeText(hrMagicLink.url);
                        toast.info('Copied HR Portal link');
                      }}
                    >
                      Copy
                    </button>
                    <a
                      href={hrMagicLink.url}
                      target="_blank"
                      rel="noreferrer"
                      className="btn btn-xs btn-success py-0 px-2"
                    >
                      Open Portal
                    </a>
                  </div>
                </div>
              )}
            </div>

            {/* Sub-bar: Search & Actions */}
            <div className="px-4 py-3 bg-light border-bottom d-flex flex-wrap align-items-center justify-content-between gap-2">
              <div style={{ position: 'relative', width: 280, maxWidth: '100%' }}>
                <i className="bi bi-search input-icon-left" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '0.85rem', pointerEvents: 'none' }}></i>
                <input
                  type="text"
                  className="form-control form-control-sm input-with-icon-sm"
                  style={{ paddingLeft: '2.1rem' }}
                  placeholder="Filter by name, USN, branch..."
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                />
              </div>

              <div className="d-flex align-items-center gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-secondary"
                  onClick={selectAllApplied}
                  disabled={loading || filteredApplicants.length === 0}
                >
                  {selectedIds.length === filteredApplicants.length && filteredApplicants.length > 0 ? 'Unselect All' : 'Select All'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-success d-inline-flex align-items-center gap-1"
                  onClick={handleExportExcel}
                  disabled={exporting || loading || (data.data && data.data.length === 0)}
                  style={{ background: '#1F5C3A', borderColor: '#1F5C3A' }}
                >
                  <i className="bi bi-file-earmark-excel-fill"></i>
                  {exporting ? 'Generating...' : 'Export to Excel (.xlsx)'}
                </button>
              </div>
            </div>

            {/* Modal Body */}
            <div className="modal-body p-0">
              {loading ? (
                <div className="text-center py-5">
                  <div className="spinner-border text-primary" role="status">
                    <span className="visually-hidden">Loading...</span>
                  </div>
                  <p className="text-muted mt-2 mb-0" style={{ fontSize: '0.875rem' }}>Fetching applicants...</p>
                </div>
              ) : filteredApplicants.length === 0 ? (
                <div className="text-center py-5">
                  <div className="mb-2" style={{ fontSize: '2rem', color: '#94a3b8' }}>
                    <i className="bi bi-inbox"></i>
                  </div>
                  <h6 className="fw-semibold text-secondary">No applicants found</h6>
                  <p className="text-muted mb-0" style={{ fontSize: '0.85rem' }}>
                    {search ? 'No applicants match your search filter.' : 'No students have applied for this campus drive yet.'}
                  </p>
                </div>
              ) : (
                <div className="table-responsive">
                  <table className="table table-hover align-middle mb-0" style={{ fontSize: '0.875rem' }}>
                    <thead className="table-light text-muted" style={{ fontSize: '0.78rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      <tr>
                        <th style={{ width: 40 }} className="ps-4">
                          <input
                            type="checkbox"
                            className="form-check-input"
                            checked={filteredApplicants.length > 0 && selectedIds.length === filteredApplicants.length}
                            onChange={selectAllApplied}
                          />
                        </th>
                        <th>USN / Roll No</th>
                        <th>Student Name</th>
                        <th>Branch &amp; Batch</th>
                        <th>CGPA</th>
                        <th>Backlogs</th>
                        <th>Status / Push</th>
                        <th>Resume</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredApplicants.map((app, idx) => {
                        let resumeUrl = app.resume;
                        if (resumeUrl && !resumeUrl.startsWith('http')) {
                          resumeUrl = `${API_BASE_URL}${resumeUrl}`;
                        }
                        const badge = STATUS_BADGES[app.status] || STATUS_BADGES.applied;
                        return (
                          <tr key={app.applicationId || idx}>
                            <td className="ps-4">
                              <input
                                type="checkbox"
                                className="form-check-input"
                                checked={selectedIds.includes(app.applicationId)}
                                onChange={() => toggleSelect(app.applicationId)}
                              />
                            </td>
                            <td>
                              <span className="badge bg-light text-dark border font-monospace">
                                {app.rollNo}
                              </span>
                            </td>
                            <td>
                              <div className="fw-bold text-dark">{app.name}</div>
                              <div className="text-muted" style={{ fontSize: '0.75rem' }}>{app.email}</div>
                            </td>
                            <td>
                              <span className="badge bg-secondary-subtle text-secondary me-1">{app.branch}</span>
                              <span className="text-muted" style={{ fontSize: '0.8rem' }}>{app.batch}</span>
                            </td>
                            <td>
                              <span
                                className="fw-bold"
                                style={{
                                  color: (app.cgpa >= 8.5) ? '#1f5c3a' : (app.cgpa >= 7) ? '#0891b2' : '#d97706'
                                }}
                              >
                                {app.cgpa != null ? app.cgpa : '—'}
                              </span>
                            </td>
                            <td>
                              {app.backlogs > 0 ? (
                                <span className="badge bg-danger-subtle text-danger">{app.backlogs} backlogs</span>
                              ) : (
                                <span className="badge bg-success-subtle text-success">0</span>
                              )}
                            </td>
                            <td>
                              <select
                                className="form-select form-select-sm"
                                style={{
                                  width: 130,
                                  fontSize: '0.75rem',
                                  fontWeight: 700,
                                  backgroundColor: badge.bg,
                                  color: badge.color,
                                }}
                                value={app.status || 'applied'}
                                disabled={updatingAppId === app.applicationId}
                                onChange={(e) => handleStatusChange(app.applicationId, e.target.value)}
                              >
                                <option value="applied">Applied</option>
                                <option value="shortlisted">Shortlisted</option>
                                <option value="in_progress">In Progress</option>
                                <option value="selected">Selected</option>
                                <option value="rejected">Rejected</option>
                              </select>
                            </td>
                            <td>
                              {resumeUrl ? (
                                <a
                                  href={resumeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="btn btn-sm btn-outline-primary py-0 px-2 d-inline-flex align-items-center gap-1"
                                  style={{ fontSize: '0.75rem' }}
                                >
                                  <i className="bi bi-file-earmark-person"></i> View
                                </a>
                              ) : (
                                <span className="text-muted" style={{ fontSize: '0.75rem' }}>None</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="modal-footer border-top px-4 py-2 d-flex justify-content-between">
              <span className="text-muted" style={{ fontSize: '0.8rem' }}>
                Showing {filteredApplicants.length} of {data.total || 0} registered candidates
              </span>
              <button type="button" className="btn btn-secondary btn-sm" onClick={onClose}>
                Close
              </button>
            </div>

          </div>
        </div>
      </div>
    </>
  );
}
