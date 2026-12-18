import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationProvider';
import socket from '../socket';
import ConfirmModal from '../components/ConfirmModal';
import DriveApplicantsModal from '../components/DriveApplicantsModal';
import { exportToExcel } from '../utils/exportUtils';
import { API_BASE_URL } from '../utils/runtimeConfig';

const COMPANY_LOGOS = {
  Google: '/Google-Emblema.png',
  Amazon: '/amazon.webp',
  Microsoft: '/microsoft.png',
  Swiggy: '/swiggy.webp',
  PhonePe: '/phonepay.jpg',
  TCS: '/tcs.webp',
  BHEL: '/bhel.png',
  Wipro: '/Wipro-logo.jpg',
};

const INDUSTRY_COLORS = {
  IT: '#1f5c3a',
  Product: '#153f28',
  Finance: '#d97706',
  Consulting: '#0891b2',
  Core: '#64748b',
  Startup: '#dc2626',
  PSU: '#7c3aed',
  Service: '#6366f1',
  Other: '#94a3b8',
};

export default function CampusDrives() {
  const { user, isAdmin } = useAuth();
  const {
    socketConnected,
    onlineUsers,
    soundEnabled,
    toggleSound,
    pushPermission,
    enablePushAlerts,
  } = useNotifications() || {};
  const [drives, setDrives] = useState([]);
  const [studentInfo, setStudentInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [tabFilter, setTabFilter] = useState('all'); // 'all' | 'eligible' | 'registered'
  const [branchFilter, setBranchFilter] = useState('');
  const [applyingId, setApplyingId] = useState(null);
  const [withdrawingDrive, setWithdrawingDrive] = useState(null);
  const [applicantsModalDrive, setApplicantsModalDrive] = useState(null);
  const [notifyingId, setNotifyingId] = useState(null);
  const [liveTickerFeed, setLiveTickerFeed] = useState([]);
  const [livePulseMap, setLivePulseMap] = useState({});
  const [showSimulator, setShowSimulator] = useState(false);
  const [simCgpa, setSimCgpa] = useState(8.0);
  const [simBacklogs, setSimBacklogs] = useState(0);
  const [simResult, setSimResult] = useState(null);
  const [simulating, setSimulating] = useState(false);

  const fetchDrives = useCallback(async () => {
    setLoading(true);
    try {
      const res = await axios.get('/api/applications/drives');
      setDrives(res.data.data || []);
      if (res.data.student) {
        setStudentInfo(res.data.student);
        setSimCgpa(Number(res.data.student.cgpa ?? 7.5));
        setSimBacklogs(Number(res.data.student.backlogs ?? 0));
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to fetch campus drives');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDrives();
  }, [fetchDrives]);

  // Real-time bidirectional Socket.IO event listeners (zero polling)
  useEffect(() => {
    socket.emit('join_drives');

    const handleTickerUpdate = (event) => {
      if (!event?.companyId) return;
      setDrives(prev => prev.map(d => {
        if (String(d._id) !== String(event.companyId)) return d;
        return {
          ...d,
          applicantsCount: event.applicantsCount,
          registeredCount: event.registeredCount,
          slotsRemaining: event.slotsRemaining,
          isSlotFull: event.isSlotFull,
        };
      }));

      setLivePulseMap(prev => ({
        ...prev,
        [event.companyId]: {
          text: event.recentDeltaText || `${event.applicantsCount} students applied just now`,
          eventType: event.eventType,
          timestamp: event.timestamp,
        },
      }));

      setLiveTickerFeed(prev => [
        {
          id: `${event.companyId}-${Date.now()}`,
          companyName: event.companyName,
          text: `${event.companyName}: ${event.recentDeltaText || `${event.applicantsCount} students applied just now`}`,
          type: event.eventType,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        },
        ...prev.slice(0, 7),
      ]);
    };

    const handleRoundAnnounced = (payload) => {
      if (!payload?.companyId) return;
      setLiveTickerFeed(prev => [
        {
          id: `round-${payload.companyId}-${Date.now()}`,
          companyName: payload.companyName,
          text: `🎯 ${payload.companyName}: ${payload.shortlistedCount} students shortlisted for ${payload.roundLabel}!`,
          type: 'shortlist',
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        },
        ...prev.slice(0, 7),
      ]);
    };

    const handlePersonalShortlist = (payload) => {
      if (!payload?.companyId) return;
      setDrives(prev => prev.map(d => {
        if (String(d._id) !== String(payload.companyId)) return d;
        return {
          ...d,
          hasApplied: true,
          application: {
            ...(d.application || {}),
            status: 'shortlisted',
            notes: payload.roundLabel,
          },
        };
      }));
    };

    socket.on('drive:ticker_update', handleTickerUpdate);
    socket.on('drive:round_announced', handleRoundAnnounced);
    socket.on('drive:shortlist_push', handlePersonalShortlist);

    return () => {
      socket.off('drive:ticker_update', handleTickerUpdate);
      socket.off('drive:round_announced', handleRoundAnnounced);
      socket.off('drive:shortlist_push', handlePersonalShortlist);
    };
  }, []);

  const isStudent = !isAdmin && (user?.isStudent || user?.role === 'student' || Boolean(studentInfo));

  // 1-Click Apply Handler with High-Concurrency Idempotency Key
  const handleApply = async (companyId, companyName) => {
    setApplyingId(companyId);
    try {
      const idempotencyKey = `flash-${companyId}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      const res = await axios.post(`/api/applications/apply/${companyId}`, {}, {
        headers: { 'X-Idempotency-Key': idempotencyKey }
      });
      toast.success(res.data.message || `Registered successfully for ${companyName}!`);
      // Refresh drives list
      await fetchDrives();
    } catch (err) {
      if (err.response?.status === 409) {
        toast.warning(err.response?.data?.message || 'Drive capacity full! Slots have been claimed.');
      } else if (err.response?.status === 429) {
        toast.warning(err.response?.data?.message || 'Rate limit exceeded. Please wait a moment.');
      } else {
        toast.error(err.response?.data?.message || 'Failed to submit application');
      }
      await fetchDrives();
    } finally {
      setApplyingId(null);
    }
  };

  // Withdraw Application Handler
  const handleConfirmWithdraw = async () => {
    if (!withdrawingDrive) return;
    try {
      await axios.delete(`/api/applications/withdraw/${withdrawingDrive._id}`);
      toast.success(`Application for ${withdrawingDrive.name} withdrawn successfully`);
      setWithdrawingDrive(null);
      await fetchDrives();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to withdraw application');
    }
  };

  // Notify Eligible Students (Admin action)
  const handleNotifyEligible = async (companyId, companyName) => {
    setNotifyingId(companyId);
    try {
      const res = await axios.post(`/api/eligibility/${companyId}/notify`);
      toast.success(res.data.message || `Notified eligible students for ${companyName}!`);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to send notifications');
    } finally {
      setNotifyingId(null);
    }
  };

  // Quick Direct Excel Export (Admin action from card)
  const handleQuickExport = async (companyId, companyName) => {
    try {
      toast.info(`Fetching applicants for ${companyName}...`);
      const res = await axios.get(`/api/applications/company/${companyId}/applicants`);
      const list = res.data.data || [];
      if (list.length === 0) {
        toast.warning(`No students have registered for ${companyName} yet`);
        return;
      }
      const excelRows = list.map((app, index) => {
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
      const cleanName = companyName.replace(/[^a-zA-Z0-9_-]/g, '_');
      exportToExcel(excelRows, `${cleanName}_Campus_Drive_Applicants`);
      toast.success(`Exported ${list.length} applicants to Excel!`);
    } catch (err) {
      toast.error('Failed to export applicants list');
    }
  };

  const handleRunSimulation = async (nextCgpa = simCgpa, nextBacklogs = simBacklogs) => {
    setSimulating(true);
    try {
      const res = await axios.post('/api/eligibility/simulate', {
        cgpa: nextCgpa,
        backlogs: nextBacklogs,
        ignorePlaced: true,
      });
      if (res.data?.success) setSimResult(res.data.data);
    } catch {
      toast.error('Failed to simulate eligibility impact');
    } finally {
      setSimulating(false);
    }
  };

  // Filter drives
  const filteredDrives = drives.filter(d => {
    // Search
    if (search.trim()) {
      const q = search.toLowerCase();
      const matchName = d.name && d.name.toLowerCase().includes(q);
      const matchRole = d.roles && d.roles.some(r => r.toLowerCase().includes(q));
      const matchInd = d.industry && d.industry.toLowerCase().includes(q);
      if (!matchName && !matchRole && !matchInd) return false;
    }
    // Branch filter
    if (branchFilter) {
      const bList = d.eligibilityCriteria?.branches || [];
      if (bList.length > 0 && !bList.includes(branchFilter)) return false;
    }
    // Tab filter
    if (tabFilter === 'eligible') {
      return d.isEligible === true;
    }
    if (tabFilter === 'registered') {
      return d.hasApplied === true;
    }
    return true;
  });

  const totalDrives = drives.length;
  const eligibleCount = drives.filter(d => d.isEligible).length;
  const registeredCount = drives.filter(d => d.hasApplied).length;
  const totalApplicantsCount = drives.reduce((sum, d) => sum + (d.applicantsCount || 0), 0);

  return (
    <div className="campus-drives-page">
      {/* Top Header */}
      <div className="topbar mb-4">
        <div>
          <h1 className="page-title d-flex align-items-center gap-2">
            <i className="bi bi-clipboard-check-fill text-primary"></i>
            Campus Recruitment Drives
          </h1>
          <p className="page-sub">
            Real-time eligibility engine, instant 1-click registration, and HR-ready candidate spreadsheets
          </p>
        </div>
        <div className="d-flex align-items-center gap-2">
          <Link to="/prep" className="btn btn-outline-success btn-sm d-inline-flex align-items-center gap-1">
            <i className="bi bi-journal-code"></i> Company Prep Hub
          </Link>
          {isAdmin ? (
            <>
              <Link to="/companies/add" className="btn btn-primary d-inline-flex align-items-center gap-1">
                <i className="bi bi-building-add"></i> Create Drive
              </Link>
              <Link to="/companies" className="btn btn-outline-secondary d-inline-flex align-items-center gap-1">
                <i className="bi bi-building"></i> Companies
              </Link>
            </>
          ) : (
            <Link to="/profile" className="btn btn-outline-primary btn-sm d-inline-flex align-items-center gap-1">
              <i className="bi bi-person-badge"></i> My Profile
            </Link>
          )}
        </div>
      </div>

      {/* Student Profile Quick Evaluator Bar (if student) */}
      {isStudent && studentInfo && (
        <div
          className="p-3 mb-4 rounded-3 d-flex flex-wrap align-items-center justify-content-between gap-3"
          style={{
            background: 'linear-gradient(135deg, rgba(31, 92, 58, 0.08) 0%, rgba(159, 230, 190, 0.15) 100%)',
            border: '1px solid rgba(31, 92, 58, 0.2)'
          }}
        >
          <div className="d-flex align-items-center gap-3">
            <div
              className="rounded-circle d-flex align-items-center justify-content-center text-white fw-bold shadow-sm"
              style={{ width: 44, height: 44, background: '#1F5C3A', fontSize: '1rem' }}
            >
              <i className="bi bi-person-check-fill"></i>
            </div>
            <div>
              <div className="fw-bold text-dark" style={{ fontSize: '0.95rem' }}>
                Evaluating Eligibility For: <span className="text-primary">{studentInfo.name}</span>
                {studentInfo.rollNo && <span className="text-muted ms-2">({studentInfo.rollNo})</span>}
              </div>
              <div className="d-flex flex-wrap align-items-center gap-2 mt-1" style={{ fontSize: '0.8rem' }}>
                <span className="badge bg-light text-dark border">
                  Branch: <strong>{studentInfo.branch || 'N/A'}</strong>
                </span>
                <span className="badge bg-light text-dark border">
                  CGPA: <strong className="text-success">{studentInfo.cgpa != null ? studentInfo.cgpa : '—'}</strong>
                </span>
                <span className="badge bg-light text-dark border">
                  Active Backlogs: <strong>{studentInfo.backlogs != null ? studentInfo.backlogs : 0}</strong>
                </span>
                <span className={`badge ${studentInfo.isPlaced ? 'bg-warning-subtle text-warning' : 'bg-success-subtle text-success'}`}>
                  {studentInfo.isPlaced ? 'Placed' : 'Seeking Placement'}
                </span>
              </div>
            </div>
          </div>
          <div className="d-flex flex-wrap gap-2">
            <button
              type="button"
              className="btn btn-sm btn-outline-dark"
              onClick={() => {
                const nextOpen = !showSimulator;
                setShowSimulator(nextOpen);
                if (nextOpen && !simResult) handleRunSimulation(simCgpa, simBacklogs);
              }}
              style={{ fontSize: '0.8rem' }}
            >
              <i className="bi bi-sliders me-1"></i>
              {showSimulator ? 'Hide Simulator' : 'What-If CGPA Simulator'}
            </button>
            <Link to="/profile" className="btn btn-sm btn-outline-success" style={{ fontSize: '0.8rem' }}>
              <i className="bi bi-pencil-square me-1"></i> Update Profile
            </Link>
          </div>
        </div>
      )}

      {isStudent && studentInfo && showSimulator && (
        <div className="form-card mb-4 p-3" style={{ background: '#f8fafc', border: '1px solid #cbd5e1' }}>
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <div>
              <h6 className="fw-bold mb-0" style={{ fontFamily: 'Syne, sans-serif', color: '#1F5C3A' }}>
                <i className="bi bi-lightning-charge-fill me-1"></i>What-If Eligibility Unlock Simulator
              </h6>
              <div className="small text-muted">
                Simulate improving your CGPA or clearing backlogs to preview newly unlocked campus drives.
              </div>
            </div>
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={simulating}
              onClick={() => handleRunSimulation(simCgpa, simBacklogs)}
            >
              {simulating ? 'Calculating...' : 'Run Simulation'}
            </button>
          </div>

          <div className="row g-3 align-items-center">
            <div className="col-md-4">
              <label className="form-label small fw-semibold mb-1">
                Simulated CGPA: <span className="text-success">{Number(simCgpa).toFixed(2)}</span>
              </label>
              <input
                type="range"
                className="form-range"
                min="5.0"
                max="10.0"
                step="0.1"
                value={simCgpa}
                onChange={(e) => {
                  const val = parseFloat(e.target.value);
                  setSimCgpa(val);
                  handleRunSimulation(val, simBacklogs);
                }}
              />
            </div>
            <div className="col-md-3">
              <label className="form-label small fw-semibold mb-1">
                Simulated Active Backlogs: <span className="text-primary">{simBacklogs}</span>
              </label>
              <input
                type="range"
                className="form-range"
                min="0"
                max="5"
                step="1"
                value={simBacklogs}
                onChange={(e) => {
                  const val = parseInt(e.target.value, 10);
                  setSimBacklogs(val);
                  handleRunSimulation(simCgpa, val);
                }}
              />
            </div>
            <div className="col-md-5">
              {simResult ? (
                <div className="p-2 px-3 rounded bg-white border">
                  <div className="small fw-bold text-dark">
                    Eligible Drives: {simResult.currentEligibleCount} →{' '}
                    <span className="text-success">{simResult.simulatedEligibleCount}</span>{' '}
                    ({simResult.newlyUnlockedCount > 0 ? `+${simResult.newlyUnlockedCount} unlocked` : 'No change'})
                  </div>
                  {simResult.newlyUnlockedDrives?.length > 0 ? (
                    <div className="small text-success mt-1">
                      Unlocks: {simResult.newlyUnlockedDrives.slice(0, 4).map((d) => d.name).join(', ')}
                      {simResult.maxPackageUnlocked > 0 ? ` · Up to ₹${simResult.maxPackageUnlocked} LPA` : ''}
                    </div>
                  ) : (
                    <div className="small text-muted mt-1">Slide CGPA higher or backlogs to 0 to inspect unlocked drives.</div>
                  )}
                </div>
              ) : (
                <div className="small text-muted">Adjust sliders to compute counterfactual eligibility.</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Metrics Row */}
      <div className="row g-3 mb-4">
        <div className="col-12 col-sm-6 col-md-4">
          <div className="card h-100 border-0 shadow-sm p-3" style={{ borderRadius: 14 }}>
            <div className="d-flex align-items-center justify-content-between">
              <div>
                <div className="text-muted text-uppercase" style={{ fontSize: '0.75rem', fontWeight: 600 }}>Active Drives</div>
                <div className="fw-bold mt-1" style={{ fontSize: '1.6rem', color: '#1F5C3A' }}>{totalDrives}</div>
                <div className="text-muted" style={{ fontSize: '0.78rem' }}>On-campus hiring drives</div>
              </div>
              <div className="p-3 rounded-3" style={{ background: 'rgba(31, 92, 58, 0.1)', color: '#1F5C3A', fontSize: '1.4rem' }}>
                <i className="bi bi-building"></i>
              </div>
            </div>
          </div>
        </div>

        {isStudent ? (
          <>
            <div className="col-12 col-sm-6 col-md-4">
              <div className="card h-100 border-0 shadow-sm p-3" style={{ borderRadius: 14 }}>
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <div className="text-muted text-uppercase" style={{ fontSize: '0.75rem', fontWeight: 600 }}>Eligible For You</div>
                    <div className="fw-bold mt-1" style={{ fontSize: '1.6rem', color: '#059669' }}>{eligibleCount}</div>
                    <div className="text-muted" style={{ fontSize: '0.78rem' }}>Criteria matched your profile</div>
                  </div>
                  <div className="p-3 rounded-3" style={{ background: 'rgba(5, 150, 105, 0.1)', color: '#059669', fontSize: '1.4rem' }}>
                    <i className="bi bi-check2-circle"></i>
                  </div>
                </div>
              </div>
            </div>
            <div className="col-12 col-sm-6 col-md-4">
              <div className="card h-100 border-0 shadow-sm p-3" style={{ borderRadius: 14 }}>
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <div className="text-muted text-uppercase" style={{ fontSize: '0.75rem', fontWeight: 600 }}>Your Registrations</div>
                    <div className="fw-bold mt-1" style={{ fontSize: '1.6rem', color: '#0284c7' }}>{registeredCount}</div>
                    <div className="text-muted" style={{ fontSize: '0.78rem' }}>Drives applied with 1-click</div>
                  </div>
                  <div className="p-3 rounded-3" style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7', fontSize: '1.4rem' }}>
                    <i className="bi bi-send-check"></i>
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="col-12 col-sm-6 col-md-4">
              <div className="card h-100 border-0 shadow-sm p-3" style={{ borderRadius: 14 }}>
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <div className="text-muted text-uppercase" style={{ fontSize: '0.75rem', fontWeight: 600 }}>Total Student Registrations</div>
                    <div className="fw-bold mt-1" style={{ fontSize: '1.6rem', color: '#059669' }}>{totalApplicantsCount}</div>
                    <div className="text-muted" style={{ fontSize: '0.78rem' }}>Applications submitted by students</div>
                  </div>
                  <div className="p-3 rounded-3" style={{ background: 'rgba(5, 150, 105, 0.1)', color: '#059669', fontSize: '1.4rem' }}>
                    <i className="bi bi-people-fill"></i>
                  </div>
                </div>
              </div>
            </div>
            <div className="col-12 col-sm-6 col-md-4">
              <div className="card h-100 border-0 shadow-sm p-3" style={{ borderRadius: 14 }}>
                <div className="d-flex align-items-center justify-content-between">
                  <div>
                    <div className="text-muted text-uppercase" style={{ fontSize: '0.75rem', fontWeight: 600 }}>Drive Management</div>
                    <div className="fw-bold mt-1" style={{ fontSize: '1.6rem', color: '#6366f1' }}>Excel Export</div>
                    <div className="text-muted" style={{ fontSize: '0.78rem' }}>Export student rosters per company</div>
                  </div>
                  <div className="p-3 rounded-3" style={{ background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', fontSize: '1.4rem' }}>
                    <i className="bi bi-file-earmark-excel"></i>
                  </div>
                </div>
              </div>
            </div>
          </>
        )}
      </div>

      {/* Filter and Search Bar */}
      {/* Real-Time WebSocket Event Stream Ticker Bar */}
      <div
        className="p-3 mb-4 rounded-3 d-flex flex-wrap align-items-center justify-content-between gap-2 shadow-sm"
        style={{
          background: '#112519',
          color: '#f1f3ea',
          border: '1px solid rgba(159, 230, 190, 0.2)',
        }}
      >
        <div className="d-flex align-items-center gap-2 flex-wrap" style={{ flex: 1, minWidth: 260 }}>
          <span
            className="badge d-inline-flex align-items-center gap-1"
            style={{
              background: socketConnected ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)',
              color: socketConnected ? '#6ee7b7' : '#fcd34d',
              fontSize: '0.72rem',
              padding: '5px 10px',
            }}
          >
            <span
              style={{
                width: 7, height: 7, borderRadius: '50%',
                background: socketConnected ? '#10b981' : '#f59e0b',
                boxShadow: socketConnected ? '0 0 8px #10b981' : 'none',
                display: 'inline-block',
              }}
            />
            {socketConnected ? 'WebSocket Live' : 'Connecting...'} · {onlineUsers || 1} Online
          </span>
          <span style={{ fontSize: '0.8rem', color: '#d1fae5' }}>
            {liveTickerFeed.length > 0 ? (
              <>
                <strong className="me-1">[{liveTickerFeed[0].time}]</strong>
                {liveTickerFeed[0].text}
              </>
            ) : (
              'Streaming real-time drive applicant counts & instant Round Shortlist pushes...'
            )}
          </span>
        </div>

        <div className="d-flex align-items-center gap-2">
          <button
            type="button"
            className="btn btn-sm"
            onClick={toggleSound}
            style={{
              background: 'rgba(255,255,255,0.08)',
              color: soundEnabled ? '#9fe6be' : '#94a3b8',
              border: '1px solid rgba(255,255,255,0.14)',
              fontSize: '0.74rem',
            }}
            title="Toggle real-time audio chime"
          >
            <i className={`bi ${soundEnabled ? 'bi-volume-up-fill' : 'bi-volume-mute-fill'} me-1`}></i>
            {soundEnabled ? 'Sound On' : 'Muted'}
          </button>

          {pushPermission !== 'granted' ? (
            <button
              type="button"
              className="btn btn-sm"
              onClick={enablePushAlerts}
              style={{
                background: '#1f5c3a',
                color: '#fff',
                border: '1px solid rgba(159,230,190,0.4)',
                fontSize: '0.74rem',
              }}
            >
              <i className="bi bi-bell-fill me-1"></i>Enable Push Alerts
            </button>
          ) : (
            <span className="badge" style={{ background: 'rgba(159,230,190,0.16)', color: '#9fe6be', fontSize: '0.72rem', padding: '6px 10px' }}>
              <i className="bi bi-phone-vibrate me-1"></i>Push Active
            </span>
          )}
        </div>
      </div>

      <div className="card border-0 shadow-sm p-3 mb-4" style={{ borderRadius: 14 }}>
        <div className="d-flex flex-wrap align-items-center justify-content-between gap-3">
          
          {/* Tabs */}
          <div className="btn-group" role="group">
            <button
              type="button"
              className={`btn btn-sm ${tabFilter === 'all' ? 'btn-primary' : 'btn-outline-secondary'}`}
              onClick={() => setTabFilter('all')}
            >
              All Drives ({totalDrives})
            </button>
            {isStudent && (
              <>
                <button
                  type="button"
                  className={`btn btn-sm ${tabFilter === 'eligible' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => setTabFilter('eligible')}
                >
                  <i className="bi bi-check-circle me-1"></i> Eligible for Me ({eligibleCount})
                </button>
                <button
                  type="button"
                  className={`btn btn-sm ${tabFilter === 'registered' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => setTabFilter('registered')}
                >
                  <i className="bi bi-send-check me-1"></i> Registered ({registeredCount})
                </button>
              </>
            )}
          </div>

          {/* Search & Branch Select */}
          <div className="d-flex align-items-center gap-2 flex-grow-1 justify-content-end" style={{ maxWidth: 500 }}>
            <div style={{ position: 'relative', flex: 1 }}>
              <i className="bi bi-search input-icon-left" style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', fontSize: '0.85rem', pointerEvents: 'none' }}></i>
              <input
                type="text"
                className="form-control form-control-sm input-with-icon-sm"
                style={{ paddingLeft: '2.1rem' }}
                placeholder="Search company, role..."
                value={search}
                onChange={e => setSearch(e.target.value)}
              />
            </div>
            <select
              className="form-select form-select-sm"
              style={{ width: 150 }}
              value={branchFilter}
              onChange={e => setBranchFilter(e.target.value)}
            >
              <option value="">All Branches</option>
              {['CSE', 'ECE', 'EEE', 'ME', 'CE', 'IT', 'AIDS', 'AIML', 'CSD'].map(b => (
                <option key={b} value={b}>{b}</option>
              ))}
            </select>
          </div>

        </div>
      </div>

      {/* Drives List */}
      {loading ? (
        <div className="text-center py-5">
          <div className="spinner-border text-primary" role="status">
            <span className="visually-hidden">Loading...</span>
          </div>
          <p className="text-muted mt-2 mb-0" style={{ fontSize: '0.875rem' }}>Evaluating drives & eligibility criteria...</p>
        </div>
      ) : filteredDrives.length === 0 ? (
        <div className="card border-0 shadow-sm text-center py-5" style={{ borderRadius: 14 }}>
          <div className="mb-2" style={{ fontSize: '2.5rem', color: '#94a3b8' }}>
            <i className="bi bi-calendar-x"></i>
          </div>
          <h5 className="fw-bold">No campus drives found</h5>
          <p className="text-muted mb-3" style={{ fontSize: '0.875rem' }}>
            {tabFilter === 'eligible'
              ? 'None of the active drives currently match your profile criteria.'
              : tabFilter === 'registered'
              ? "You haven't registered for any drives yet. Check eligible drives and apply in 1-click!"
              : 'Try clearing your search or branch filters.'}
          </p>
          {(search || branchFilter || tabFilter !== 'all') && (
            <div>
              <button
                className="btn btn-sm btn-outline-secondary"
                onClick={() => { setSearch(''); setBranchFilter(''); setTabFilter('all'); }}
              >
                Reset Filters
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {filteredDrives.map(drive => {
            const logoSrc = COMPANY_LOGOS[drive.name] || drive.logo;
            const indColor = INDUSTRY_COLORS[drive.industry] || '#1f5c3a';
            const minCGPA = drive.eligibilityCriteria?.minCGPA != null ? drive.eligibilityCriteria.minCGPA : 0;
            const maxBacklogs = drive.eligibilityCriteria?.maxBacklogs != null ? drive.eligibilityCriteria.maxBacklogs : 0;
            const branches = drive.eligibilityCriteria?.branches || [];

            return (
              <div
                key={drive._id}
                className="card border-0 shadow-sm p-4 transition-all"
                style={{
                  borderRadius: 16,
                  borderLeft: `4px solid ${drive.hasApplied ? '#059669' : drive.isEligible ? '#1F5C3A' : '#cbd5e1'}`
                }}
              >
                <div className="d-flex flex-column flex-md-row align-items-start justify-content-between gap-3">
                  
                  {/* Left: Company & Meta */}
                  <div className="d-flex align-items-start gap-3 flex-grow-1">
                    {/* Logo */}
                    <div
                      className="rounded-3 d-flex align-items-center justify-content-center bg-white shadow-sm flex-shrink-0"
                      style={{ width: 56, height: 56, border: '1px solid #e2e8f0', padding: 4 }}
                    >
                      {logoSrc ? (
                        <img
                          src={logoSrc}
                          alt={drive.name}
                          style={{ maxWidth: '100%', maxHeight: '100%', objectFit: 'contain' }}
                          onError={e => { e.currentTarget.style.display = 'none'; }}
                        />
                      ) : (
                        <span className="fw-bold text-secondary" style={{ fontSize: '1.2rem' }}>
                          {drive.name.slice(0, 2).toUpperCase()}
                        </span>
                      )}
                    </div>

                    {/* Company info */}
                    <div>
                      <div className="d-flex align-items-center gap-2 flex-wrap">
                        <h4 className="fw-bold mb-0 text-dark" style={{ fontFamily: 'Syne,sans-serif', fontSize: '1.2rem' }}>
                          {drive.name}
                        </h4>
                        {drive.industry && (
                          <span
                            className="badge"
                            style={{
                              backgroundColor: `${indColor}18`,
                              color: indColor,
                              fontWeight: 600,
                              fontSize: '0.72rem'
                            }}
                          >
                            {drive.industry}
                          </span>
                        )}
                        {drive.visitDate && (
                          <span className="badge bg-light text-muted border" style={{ fontSize: '0.72rem' }}>
                            <i className="bi bi-calendar-event me-1"></i>
                            {new Date(drive.visitDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                          </span>
                        )}
                        {drive.isFlashDrive && drive.maxSlots > 0 && (
                          <span
                            className="badge border"
                            style={{
                              backgroundColor: '#fffbeb',
                              color: '#b45309',
                              borderColor: '#fde68a',
                              fontWeight: 700,
                              fontSize: '0.72rem'
                            }}
                          >
                            <i className="bi bi-lightning-charge-fill text-warning me-1"></i>
                            Flash Drive ({drive.registeredCount || 0}/{drive.maxSlots} Slots)
                          </span>
                        )}
                      </div>

                      {/* Roles */}
                      {drive.roles && drive.roles.length > 0 && (
                        <div className="d-flex flex-wrap gap-1 mt-2">
                          {drive.roles.map((r, i) => (
                            <span key={i} className="badge bg-light text-secondary border" style={{ fontSize: '0.75rem', fontWeight: 500 }}>
                              <i className="bi bi-briefcase me-1 text-muted"></i>{r}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Package & Applicants */}
                      <div className="d-flex flex-wrap align-items-center gap-3 mt-2 text-muted" style={{ fontSize: '0.82rem' }}>
                        {drive.packageRange?.min != null && drive.packageRange?.max != null && (
                          <div>
                            <i className="bi bi-cash-stack text-success me-1"></i>
                            <strong>₹{drive.packageRange.min} – {drive.packageRange.max} LPA</strong>
                          </div>
                        )}
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                          <i className="bi bi-people me-1"></i>
                          <span><strong>{drive.applicantsCount || 0}</strong> applicants registered</span>
                          {livePulseMap[drive._id] ? (
                            <span
                              className="badge"
                              style={{
                                background: '#dcfce7',
                                color: '#166534',
                                border: '1px solid #86efac',
                                fontSize: '0.68rem',
                                fontWeight: 700,
                              }}
                            >
                              <i className="bi bi-broadcast me-1"></i>
                              {livePulseMap[drive._id].text}
                            </span>
                          ) : (drive.applicantsCount > 0 && (
                            <span className="badge bg-light text-success border" style={{ fontSize: '0.68rem' }}>
                              Live Tracker
                            </span>
                          ))}
                        </div>
                        {drive.website && (
                          <div>
                            <a href={drive.website.startsWith('http') ? drive.website : `https://${drive.website}`} target="_blank" rel="noopener noreferrer" className="text-decoration-none text-primary">
                              <i className="bi bi-box-arrow-up-right me-1"></i> Website
                            </a>
                          </div>
                        )}
                      </div>

                      {/* Flash Drive Slot Capacity Progress */}
                      {drive.isFlashDrive && drive.maxSlots > 0 && (
                        <div className="mt-2" style={{ maxWidth: 280 }}>
                          <div className="d-flex justify-content-between text-muted" style={{ fontSize: '0.72rem', fontWeight: 600 }}>
                            <span>
                              <i className="bi bi-speedometer2 me-1"></i>
                              {drive.isSlotFull ? (
                                <span className="text-danger fw-bold">Capacity Reached (0 slots left)</span>
                              ) : (
                                <span>{drive.slotsRemaining} of {drive.maxSlots} slots remaining</span>
                              )}
                            </span>
                            <span>{Math.round(((drive.registeredCount || 0) / drive.maxSlots) * 100)}%</span>
                          </div>
                          <div className="progress mt-1" style={{ height: 6, borderRadius: 999, background: '#e2e8f0' }}>
                            <div
                              className={`progress-bar ${drive.isSlotFull ? 'bg-danger' : ((drive.registeredCount || 0) / drive.maxSlots > 0.8 ? 'bg-warning' : 'bg-success')}`}
                              role="progressbar"
                              style={{ width: `${Math.min(100, Math.round(((drive.registeredCount || 0) / drive.maxSlots) * 100))}%` }}
                            ></div>
                          </div>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right: Status Pill */}
                  <div className="text-md-end flex-shrink-0">
                    {drive.application?.status === 'shortlisted' ? (
                      <span className="badge px-3 py-2 text-white d-inline-flex align-items-center gap-1 shadow-sm" style={{ background: '#d97706', fontSize: '0.82rem' }}>
                        <i className="bi bi-stars"></i> Shortlisted ({drive.application?.notes || 'Round 2'})
                      </span>
                    ) : drive.hasApplied ? (
                      <span className="badge px-3 py-2 text-white d-inline-flex align-items-center gap-1 shadow-sm" style={{ background: '#1F5C3A', fontSize: '0.82rem' }}>
                        <i className="bi bi-check-circle-fill"></i> Registered
                      </span>
                    ) : drive.isSlotFull ? (
                      <span className="badge px-3 py-2 bg-danger-subtle text-danger border border-danger-subtle d-inline-flex align-items-center gap-1" style={{ fontSize: '0.82rem' }}>
                        <i className="bi bi-slash-circle-fill"></i> Slots Full
                      </span>
                    ) : drive.isEligible ? (
                      <span className="badge px-3 py-2 bg-success-subtle text-success border border-success-subtle d-inline-flex align-items-center gap-1" style={{ fontSize: '0.82rem' }}>
                        <i className="bi bi-check2"></i> Eligible to Apply
                      </span>
                    ) : (
                      <span className="badge px-3 py-2 bg-light text-secondary border d-inline-flex align-items-center gap-1" style={{ fontSize: '0.82rem' }}>
                        <i className="bi bi-x-circle"></i> Criteria Not Met
                      </span>
                    )}
                  </div>

                </div>

                {/* Eligibility Breakdown Bar */}
                <div className="mt-3 pt-3 border-top">
                  <div className="d-flex align-items-center justify-content-between mb-2">
                    <span className="text-uppercase fw-semibold text-muted" style={{ fontSize: '0.72rem', letterSpacing: '0.04em' }}>
                      <i className="bi bi-sliders me-1"></i> Drive Criteria & Eligibility Check
                    </span>
                    {!isStudent && (
                      <span className="badge bg-light text-muted border" style={{ fontSize: '0.72rem' }}>
                        Default criteria
                      </span>
                    )}
                  </div>

                  <div className="row g-2">
                    {/* CGPA */}
                    <div className="col-6 col-sm-3">
                      <div className="p-2 rounded bg-light border" style={{ fontSize: '0.78rem' }}>
                        <div className="text-muted">Min CGPA</div>
                        <div className="fw-bold mt-1 d-flex align-items-center justify-content-between">
                          <span>≥ {minCGPA}</span>
                          {isStudent && (
                            drive.eligibilityChecks?.find(c => c.type === 'cgpa')?.passed ? (
                              <i className="bi bi-check-circle-fill text-success" title="Passed"></i>
                            ) : (
                              <i className="bi bi-x-circle-fill text-danger" title="Below requirement"></i>
                            )
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Backlogs */}
                    <div className="col-6 col-sm-3">
                      <div className="p-2 rounded bg-light border" style={{ fontSize: '0.78rem' }}>
                        <div className="text-muted">Max Backlogs</div>
                        <div className="fw-bold mt-1 d-flex align-items-center justify-content-between">
                          <span>≤ {maxBacklogs}</span>
                          {isStudent && (
                            drive.eligibilityChecks?.find(c => c.type === 'backlogs')?.passed ? (
                              <i className="bi bi-check-circle-fill text-success" title="Passed"></i>
                            ) : (
                              <i className="bi bi-x-circle-fill text-danger" title="Too many backlogs"></i>
                            )
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Branches */}
                    <div className="col-6 col-sm-3">
                      <div className="p-2 rounded bg-light border" style={{ fontSize: '0.78rem' }}>
                        <div className="text-muted">Branches</div>
                        <div className="fw-bold mt-1 text-truncate d-flex align-items-center justify-content-between" title={branches.length > 0 ? branches.join(', ') : 'All Branches'}>
                          <span className="text-truncate">{branches.length > 0 ? branches.join(', ') : 'All Branches'}</span>
                          {isStudent && (
                            drive.eligibilityChecks?.find(c => c.type === 'branch')?.passed ? (
                              <i className="bi bi-check-circle-fill text-success ms-1" title="Passed"></i>
                            ) : (
                              <i className="bi bi-x-circle-fill text-danger ms-1" title="Branch not eligible"></i>
                            )
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Status */}
                    <div className="col-6 col-sm-3">
                      <div className="p-2 rounded bg-light border" style={{ fontSize: '0.78rem' }}>
                        <div className="text-muted">Hiring Status</div>
                        <div className="fw-bold mt-1 d-flex align-items-center justify-content-between">
                          <span>Unplaced Only</span>
                          {isStudent && (
                            drive.eligibilityChecks?.find(c => c.type === 'placement_status')?.passed ? (
                              <i className="bi bi-check-circle-fill text-success" title="Passed"></i>
                            ) : (
                              <i className="bi bi-x-circle-fill text-danger" title="Already placed"></i>
                            )
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Feedback line if ineligible */}
                  {isStudent && !drive.isEligible && (
                    <div className="alert alert-warning py-2 px-3 mt-2 mb-0 d-flex align-items-center gap-2" style={{ fontSize: '0.78rem', borderRadius: 8 }}>
                      <i className="bi bi-exclamation-triangle-fill text-warning"></i>
                      <span>
                        <strong>Ineligible: </strong>
                        {drive.eligibilityChecks?.filter(c => !c.passed).map(c => c.reason).join(' · ') || 'Does not match drive criteria'}
                      </span>
                    </div>
                  )}
                </div>

                {/* Card Actions Footer */}
                <div className="mt-3 pt-3 border-top d-flex flex-wrap align-items-center justify-content-between gap-2">
                  <div className="text-muted" style={{ fontSize: '0.8rem' }}>
                    {drive.hasApplied && drive.application?.appliedAt && (
                      <span>
                        <i className="bi bi-clock-history me-1"></i>
                        Applied on {new Date(drive.application.appliedAt).toLocaleDateString()} at {new Date(drive.application.appliedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>

                  {/* Actions based on role */}
                  <div className="d-flex flex-wrap align-items-center gap-2">
                    <Link
                      to={`/copilot?companyId=${drive._id}`}
                      className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                      title="Analyze Resume vs JD with RAG AI Copilot"
                    >
                      <i className="bi bi-cpu-fill"></i> AI JD Gap
                    </Link>
                    {/* Admin Actions */}
                    {isAdmin && (
                      <>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1"
                          onClick={() => setApplicantsModalDrive(drive)}
                        >
                          <i className="bi bi-people-fill"></i>
                          Applicants ({drive.applicantsCount || 0})
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-success d-inline-flex align-items-center gap-1"
                          onClick={() => handleQuickExport(drive._id, drive.name)}
                        >
                          <i className="bi bi-file-earmark-excel-fill"></i>
                          Export Excel
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1"
                          disabled={notifyingId === drive._id}
                          onClick={() => handleNotifyEligible(drive._id, drive.name)}
                          title="Send notification to all eligible students"
                        >
                          <i className="bi bi-bell-fill"></i>
                          {notifyingId === drive._id ? 'Notifying...' : 'Notify'}
                        </button>
                      </>
                    )}

                    {/* Student Actions */}
                    {isStudent && (
                      <>
                        {drive.hasApplied ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger d-inline-flex align-items-center gap-1"
                            onClick={() => setWithdrawingDrive(drive)}
                          >
                            <i className="bi bi-x-circle"></i> Withdraw Application
                          </button>
                        ) : drive.isSlotFull ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-secondary d-inline-flex align-items-center gap-1 px-3"
                            disabled
                            title="Flash registration full: All available slots have been claimed"
                          >
                            <i className="bi bi-slash-circle"></i> Slots Full
                          </button>
                        ) : drive.isEligible ? (
                          <button
                            type="button"
                            className="btn btn-sm btn-success d-inline-flex align-items-center gap-1 px-3"
                            style={{ background: '#1F5C3A', borderColor: '#1F5C3A' }}
                            disabled={applyingId === drive._id}
                            onClick={() => handleApply(drive._id, drive.name)}
                          >
                            {applyingId === drive._id ? (
                              <>
                                <span className="spinner-border spinner-border-sm me-1" role="status"></span>
                                Claiming Slot...
                              </>
                            ) : (
                              <>
                                <i className="bi bi-send-check-fill"></i> 1-Click Apply
                              </>
                            )}
                          </button>
                        ) : (
                          <button
                            type="button"
                            className="btn btn-sm btn-secondary opacity-75"
                            disabled
                          >
                            <i className="bi bi-slash-circle me-1"></i> Ineligible
                          </button>
                        )}
                      </>
                    )}
                  </div>

                </div>

              </div>
            );
          })}
        </div>
      )}

      {/* Admin Applicants Modal */}
      {applicantsModalDrive && (
        <DriveApplicantsModal
          companyId={applicantsModalDrive._id}
          companyName={applicantsModalDrive.name}
          onClose={() => {
            setApplicantsModalDrive(null);
            fetchDrives();
          }}
        />
      )}

      {/* Confirm Withdraw Modal */}
      <ConfirmModal
        show={Boolean(withdrawingDrive)}
        title="Withdraw Application"
        message={`Are you sure you want to withdraw your application for ${withdrawingDrive?.name}? You can re-register later if the drive is still open.`}
        confirmText="Withdraw"
        confirmVariant="danger"
        onConfirm={handleConfirmWithdraw}
        onCancel={() => setWithdrawingDrive(null)}
      />
    </div>
  );
}
