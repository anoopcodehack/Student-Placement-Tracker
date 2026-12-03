

import React, { useEffect, useState, useRef } from 'react';
import axios from 'axios';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import ATSScorer from '../components/ATSScorer';
import MockInterview from '../components/MockInterview';
import OfferCertificateModal from '../components/OfferCertificateModal';
import { API_BASE_URL } from '../utils/runtimeConfig';

const cgpaColor = c => c >= 8 ? '#059669' : c >= 6 ? '#d97706' : '#dc2626';

const getAvatarUrl = (img) => {
  if (!img) return null;
  if (img.startsWith('http://') || img.startsWith('https://') || img.startsWith('data:')) return img;
  const base = API_BASE_URL || '';
  return `${base}${img.startsWith('/') ? '' : '/'}${img}`;
};

const compressAvatarFile = (file, maxDim = 320, quality = 0.85) =>
  new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      canvas.toBlob(
        (blob) => resolve(blob || file),
        'image/jpeg',
        quality
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };
    img.src = objectUrl;
  });

export default function Profile() {
  const { user, updateUser } = useAuth();
  const fileInputRef = useRef(null);
  const [profile, setProfile]   = useState(null);
  const [student, setStudent]   = useState(null);
  const [placementCert, setPlacementCert] = useState(null);
  const [showCertModal, setShowCertModal] = useState(false);
  const [loading, setLoading]   = useState(true);
  const [activeTab, setActiveTab] = useState('profile');
  const [editForm, setEditForm] = useState({ name: '', phone: '', linkedin: '', github: '' });
  const [pwForm, setPwForm]     = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
  const [showPw, setShowPw]     = useState({ current: false, new: false, confirm: false });
  const [uploading, setUploading] = useState(false);
  const [avatarUploading, setAvatarUploading] = useState(false);
  const [avatarError, setAvatarError] = useState(false);
  const [saving, setSaving]     = useState(false);

  useEffect(() => {
    setAvatarError(false);
  }, [profile?.profileImage]);

  // ── Fetch profile on mount ──
  useEffect(() => {
    axios.get('/api/profile')
      .then(res => {
        const { user: u, student: s, placementCertificate: cert } = res.data.data;
        setProfile(u);
        setStudent(s);
        setPlacementCert(cert || null);
        if (user && u.profileImage !== user.profileImage) {
          updateUser({ ...user, profileImage: u.profileImage || '' });
        }
        setEditForm({
          name:     u.name || '',
          phone:    s?.phone    || '',
          linkedin: s?.linkedin || '',
          github:   s?.github   || '',
        });
      })
      .catch(() => toast.error('Failed to load profile'))
      .finally(() => setLoading(false));
  }, []);

  // ── Save profile ──
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await axios.put('/api/profile', editForm);
      updateUser({ ...user, name: editForm.name }); // Update global state
      toast.success('Profile updated successfully');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Update failed');
    } finally { setSaving(false); }
  };

  // ── Resume upload ──
  const handleResumeUpload = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (file.type !== 'application/pdf') return toast.error('Only PDF files allowed!');
    if (file.size > 5 * 1024 * 1024) return toast.error('File too large! Max 5MB');
    const formData = new FormData();
    formData.append('resume', file);
    setUploading(true);
    try {
      const res = await axios.post('/api/profile/resume', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      setStudent(s => ({ ...s, resume: res.data.resumeUrl }));
      toast.success('Resume uploaded successfully');
    } catch {
      toast.error('Upload failed');
    } finally { setUploading(false); }
  };

  const triggerFileInput = () => {
    if (fileInputRef.current && !avatarUploading) {
      fileInputRef.current.click();
    }
  };

  const handleAvatarUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose a valid image file (PNG, JPG, JPEG, WEBP)');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('Image is too large! Max 5MB allowed');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    setAvatarUploading(true);
    try {
      const optimizedBlob = await compressAvatarFile(file);
      const formData = new FormData();
      formData.append('avatar', optimizedBlob, 'avatar.jpg');

      const res = await axios.post('/api/profile/avatar', formData, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });
      const nextProfile = { ...profile, profileImage: res.data.avatarUrl };
      setAvatarError(false);
      setProfile(nextProfile);
      updateUser({ ...user, profileImage: res.data.avatarUrl });
      toast.success('Profile photo saved permanently!');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Image upload failed. Please try again.');
    } finally {
      setAvatarUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleAvatarRemove = async () => {
    setAvatarUploading(true);
    try {
      await axios.delete('/api/profile/avatar');
      const nextProfile = { ...profile, profileImage: '' };
      setProfile(nextProfile);
      updateUser({ ...user, profileImage: '' });
      toast.success('Profile image removed');
    } catch (err) {
      toast.error(err.response?.data?.message || 'Could not remove image');
    } finally {
      setAvatarUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // ── Change password ──
  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (pwForm.newPassword !== pwForm.confirmPassword) return toast.error('Passwords do not match!');
    if (pwForm.newPassword.length < 6) return toast.error('Minimum 6 characters!');
    try {
      await axios.put('/api/profile/change-password', pwForm);
      toast.success('Password updated successfully');
      setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to change password');
    }
  };

  // ── Loading ──
  if (loading) return (
    <div className="d-flex justify-content-center align-items-center" style={{ height: '60vh' }}>
      <div className="text-center">
        <div className="spinner-border text-primary mb-3" style={{ width: '2.5rem', height: '2.5rem' }} />
        <p className="text-muted">Loading profile...</p>
      </div>
    </div>
  );

  const initials  = profile?.name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || 'U';
  const isStudent = profile?.isStudent === true || profile?.role === 'student' || Boolean(profile?.rollNo);
  const hasStudentDetails = Boolean(student) || isStudent;

  // ── Tabs based on role ──
  const tabs = isStudent
    ? [
        { key: 'profile',        icon: 'bi-person-fill',          label: 'Profile'        },
        { key: 'academic',       icon: 'bi-mortarboard-fill',      label: 'Academic'       },
        { key: 'resume',         icon: 'bi-file-earmark-pdf-fill', label: 'Resume'         },
        { key: 'mock-interview', icon: 'bi-mic-fill',              label: 'Mock Interview' },
        { key: 'ats',            icon: 'bi-robot',                 label: 'ATS Scorer'     },
        { key: 'placement',      icon: 'bi-trophy-fill',           label: 'Placement'      },
        { key: 'password',       icon: 'bi-lock-fill',             label: 'Password'       },
      ]
    : [
        { key: 'profile',  icon: 'bi-person-fill', label: 'Profile'  },
        { key: 'password', icon: 'bi-lock-fill',   label: 'Password' },
      ];

  return (
    <div>
      {/* Topbar */}
      <div className="topbar">
        <div>
          <h1 className="page-title">My Profile</h1>
          <p className="page-sub">Manage your account and settings</p>
        </div>
        <span style={{
          padding: '6px 16px', borderRadius: 20, fontSize: '0.78rem', fontWeight: 700,
          background: profile?.role === 'admin' ? '#e6eada' : isStudent ? '#f0fdf4' : '#f5f3ff',
          color:      profile?.role === 'admin' ? '#1f5c3a' : isStudent ? '#6fb58c' : '#6b4a9a',
        }}>
          <i className={`bi ${profile?.role === 'admin' ? 'bi-shield-check' : isStudent ? 'bi-mortarboard-fill' : 'bi-eye-fill'} me-1`}></i>
          {profile?.role === 'admin' ? 'Admin' : isStudent ? 'Student' : 'Viewer'}
        </span>
      </div>

      <div className="row g-3">

        {/* ── LEFT COLUMN ── */}
        <div className="col-lg-4">

          {/* Avatar card */}
          <div className="form-card text-center mb-3">
            {/* Standalone hidden file input */}
            <input
              ref={fileInputRef}
              id="profile-image-upload"
              type="file"
              accept="image/png,image/jpeg,image/jpg,image/webp"
              onChange={handleAvatarUpload}
              disabled={avatarUploading}
              style={{ display: 'none' }}
            />

            <div style={{ position: 'relative', width: 96, height: 96, margin: '0 auto 1rem' }}>
              <div
                onClick={triggerFileInput}
                title="Click to choose a photo"
                style={{
                  width: 96, height: 96, borderRadius: '50%', overflow: 'hidden',
                  background: 'linear-gradient(135deg,#1f5c3a,#9fe6be)',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  fontSize: '2rem', fontWeight: 800, color: '#fff', fontFamily: 'Syne,sans-serif',
                  boxShadow: '0 8px 24px rgba(31,92,58,0.22)', border: '3px solid #fff',
                  cursor: avatarUploading ? 'wait' : 'pointer',
                  transition: 'transform 0.2s ease',
                }}
                onMouseOver={e => { if (!avatarUploading) e.currentTarget.style.transform = 'scale(1.04)'; }}
                onMouseOut={e => { e.currentTarget.style.transform = 'scale(1)'; }}
              >
                {avatarUploading ? (
                  <span className="spinner-border spinner-border-sm text-light" style={{ width: '1.8rem', height: '1.8rem' }} />
                ) : (profile?.profileImage && !avatarError) ? (
                  <img
                    src={getAvatarUrl(profile.profileImage)}
                    alt="Profile"
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={() => setAvatarError(true)}
                  />
                ) : initials}
              </div>

              {/* Floating camera action button on bottom-right of avatar circle */}
              <button
                type="button"
                onClick={triggerFileInput}
                disabled={avatarUploading}
                title="Upload photo"
                style={{
                  position: 'absolute', right: -2, bottom: -2, width: 32, height: 32,
                  borderRadius: '50%', background: '#1f5c3a', color: '#fff',
                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                  cursor: avatarUploading ? 'wait' : 'pointer', border: '3px solid #fff',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.18)', padding: 0,
                  transition: 'transform 0.15s ease',
                }}
                onMouseOver={e => { if (!avatarUploading) e.currentTarget.style.transform = 'scale(1.1)'; }}
                onMouseOut={e => { e.currentTarget.style.transform = 'scale(1)'; }}
              >
                <i className={avatarUploading ? 'bi bi-arrow-repeat spinner-border spinner-border-sm' : 'bi bi-camera-fill'} style={{ fontSize: '0.85rem' }}></i>
              </button>
            </div>

            <div className="d-flex justify-content-center gap-2 mb-3">
              <button
                type="button"
                onClick={triggerFileInput}
                className="btn btn-sm btn-outline-primary"
                disabled={avatarUploading}
                style={{ cursor: avatarUploading ? 'wait' : 'pointer', borderRadius: 20, padding: '5px 16px', fontWeight: 600 }}
              >
                {avatarUploading ? (
                  <><span className="spinner-border spinner-border-sm me-1" />Uploading...</>
                ) : (
                  <><i className="bi bi-camera me-1"></i>{profile?.profileImage ? 'Change photo' : 'Add photo'}</>
                )}
              </button>
              {profile?.profileImage && (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  onClick={handleAvatarRemove}
                  disabled={avatarUploading}
                  style={{ borderRadius: 20, padding: '5px 14px' }}
                >
                  <i className="bi bi-trash3 me-1"></i>Remove
                </button>
              )}
            </div>
            {avatarError && (
              <div className="mb-3 px-2 py-1 rounded" style={{ background: '#fffbeb', border: '1px solid #fde68a', fontSize: '0.73rem', color: '#92400e' }}>
                <i className="bi bi-exclamation-circle me-1"></i>
                Previous photo expired from server storage — upload once more to store it permanently in database.
              </div>
            )}
            <h5 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 800, marginBottom: 4 }}>{profile?.name}</h5>
            <p style={{ color: '#64748b', fontSize: '0.85rem', marginBottom: 16 }}>{profile?.email}</p>

            {/* Quick student stats */}
            {isStudent && (
              <div className="row g-2">
                {[
                  { l: 'Branch',  v: student?.branch || 'CSE', color: '#1f5c3a' },
                  { l: 'Batch',   v: student?.batch || '2025' },
                  { l: 'CGPA',    v: student?.cgpa ? `${student.cgpa}` : '—', color: cgpaColor(student?.cgpa || 0) },
                  { l: 'Status',  v: student?.isPlaced ? 'Placed' : 'Unplaced',
                    color: student?.isPlaced ? '#059669' : '#dc2626' },
                ].map((item, i) => (
                  <div key={i} className="col-6">
                    <div className="metric-box">
                      <div style={{ fontWeight: 700, fontSize: '0.9rem', color: item.color || '#1e293b' }}>{item.v}</div>
                      <div className="metric-lbl">{item.l}</div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Social links */}
            {isStudent && (student?.linkedin || student?.github) && (
              <div className="d-flex gap-2 justify-content-center mt-3">
                {student.linkedin && (
                  <a href={student.linkedin} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-primary">
                    <i className="bi bi-linkedin me-1"></i>LinkedIn
                  </a>
                )}
                {student.github && (
                  <a href={student.github} target="_blank" rel="noreferrer" className="btn btn-sm btn-outline-dark">
                    <i className="bi bi-github me-1"></i>GitHub
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Tab navigation */}
          <div className="form-card p-2">
            {tabs.map(t => (
              <button key={t.key} onClick={() => setActiveTab(t.key)}
                style={{
                  width: '100%', border: 'none', borderRadius: 8,
                  padding: '10px 14px', marginBottom: 3, cursor: 'pointer',
                  textAlign: 'left', fontWeight: 600, fontSize: '0.855rem',
                  background: activeTab === t.key ? '#e6eada' : 'transparent',
                  color:      activeTab === t.key ? '#1f5c3a' : '#647861',
                  display: 'flex', alignItems: 'center', gap: 10,
                  transition: 'all 0.15s',
                }}>
                <i className={`bi ${t.icon}`} style={{ color: activeTab === t.key ? '#1f5c3a' : '#94a3b8', fontSize: '0.95rem' }}></i>
                {t.label}
                {/* Resume uploaded badge */}
                {t.key === 'resume' && student?.resume && (
                  <span style={{ marginLeft: 'auto', fontSize: '0.62rem', background: '#dcfce7', color: '#166534', padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>
                    <i className="bi bi-check me-1"></i>Done
                  </span>
                )}
                {/* Placed badge */}
                {t.key === 'placement' && student?.isPlaced && (
                  <span style={{ marginLeft: 'auto', fontSize: '0.62rem', background: '#fffbeb', color: '#92400e', padding: '2px 8px', borderRadius: 10, fontWeight: 700 }}>
                    <i className="bi bi-trophy-fill me-1"></i>Placed
                  </span>
                )}
              </button>
            ))}
          </div>

        </div>

        {/* ── RIGHT COLUMN ── */}
        <div className="col-lg-8">

          {/* ══════════════════════════════
              TAB: PROFILE
          ══════════════════════════════ */}
          {activeTab === 'profile' && (
            <div className="form-card fade-in">
              <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid #e2e8f0' }}>
                <i className="bi bi-person-fill text-primary me-2"></i>Personal Information
              </h6>
              <form onSubmit={handleSaveProfile}>
                <div className="row g-3">
                  {isStudent && (
                    <div className="col-md-6">
                      <label className="form-label">Roll number</label>
                      <input className="form-control" value={profile?.rollNo || student?.rollNo || 'Pending'} disabled
                        style={{ background: '#f8fafc', color: '#94a3b8' }} />
                    </div>
                  )}
                  <div className="col-md-6">
                    <label className="form-label">Full Name</label>
                    <input className="form-control" value={editForm.name}
                      onChange={e => setEditForm({ ...editForm, name: e.target.value })} required />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">
                      Email <span style={{ color: '#94a3b8', fontWeight: 400, fontSize: '0.72rem' }}>(cannot change)</span>
                    </label>
                    <input className="form-control" value={profile?.email} disabled
                      style={{ background: '#f8fafc', color: '#94a3b8' }} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">Role</label>
                    <input className="form-control" value={isStudent ? 'Student' : (profile?.role === 'admin' ? 'Admin' : 'Viewer')} disabled
                      style={{ background: '#f8fafc', color: '#94a3b8', textTransform: 'capitalize' }} />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">Account Type</label>
                    <input className="form-control" value={isStudent ? 'Student Account' : (profile?.role === 'admin' ? 'Admin Account' : 'Viewer Account')} disabled
                      style={{ background: '#f8fafc', color: '#94a3b8' }} />
                  </div>

                  {/* Extra fields for students */}
                  {isStudent && (
                    <>
                      <div className="col-md-6">
                        <label className="form-label">Phone</label>
                        <input className="form-control" placeholder="9876543210"
                          value={editForm.phone} onChange={e => setEditForm({ ...editForm, phone: e.target.value })} />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label">LinkedIn URL</label>
                        <input className="form-control" placeholder="linkedin.com/in/yourname"
                          value={editForm.linkedin} onChange={e => setEditForm({ ...editForm, linkedin: e.target.value })} />
                      </div>
                      <div className="col-md-6">
                        <label className="form-label">GitHub URL</label>
                        <input className="form-control" placeholder="github.com/yourname"
                          value={editForm.github} onChange={e => setEditForm({ ...editForm, github: e.target.value })} />
                      </div>
                    </>
                  )}
                </div>
                <button type="submit" className="btn btn-primary mt-3 px-4" disabled={saving}>
                  {saving
                    ? <><span className="spinner-border spinner-border-sm me-2" />Saving...</>
                    : <><i className="bi bi-check2-circle me-2"></i>Save Changes</>}
                </button>
              </form>

              {/* Info box for normal viewer */}
              {!isStudent && profile?.role !== 'admin' && (
                <div style={{ marginTop: '1.5rem', padding: '1rem', background: '#fffbeb', borderRadius: 10, border: '1px solid #fde68a' }}>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#92400e', marginBottom: 4 }}>
                    <i className="bi bi-info-circle me-1"></i> Viewer Account
                  </div>
                  <p style={{ fontSize: '0.8rem', color: '#78350f', margin: 0 }}>
                    You have view-only access to placement data. If you are a student,
                    contact your placement admin to link your student profile for full access.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════
              TAB: ACADEMIC (student only)
          ══════════════════════════════ */}
          {activeTab === 'academic' && isStudent && (
            <div className="form-card fade-in">
              <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid #e2e8f0' }}>
                <i className="bi bi-mortarboard-fill text-primary me-2"></i>Academic Details
              </h6>

              <div className="row g-3 mb-4">
                {[
                  { l: 'Roll No',   v: student?.rollNo || profile?.rollNo || '—' },
                  { l: 'Branch',    v: student?.branch || 'CSE', color: '#1f5c3a' },
                  { l: 'Batch',     v: student?.batch || '2025' },
                  { l: 'CGPA',      v: student?.cgpa != null ? student.cgpa : '—', color: cgpaColor(student?.cgpa || 0) },
                  { l: '10th %',    v: student?.tenthPercent ? `${student.tenthPercent}%` : '—' },
                  { l: '12th %',    v: student?.twelfthPercent ? `${student.twelfthPercent}%` : '—' },
                  { l: 'Backlogs',  v: student?.backlogs ?? 0, color: (student?.backlogs || 0) > 0 ? '#dc2626' : '#059669' },
                  { l: 'Gender',    v: student?.gender || '—' },
                ].map((item, i) => (
                  <div key={i} className="col-6 col-md-3">
                    <div className="metric-box" style={{ padding: '0.9rem' }}>
                      <div style={{ fontFamily: 'Syne,sans-serif', fontWeight: 800, fontSize: '1.15rem', color: item.color || '#1e293b', lineHeight: 1 }}>
                        {item.v}
                      </div>
                      <div className="metric-lbl">{item.l}</div>
                    </div>
                  </div>
                ))}
              </div>

              {/* CGPA progress bar */}
              <div className="mb-4">
                <div className="d-flex justify-content-between mb-1" style={{ fontSize: '0.78rem', color: '#64748b' }}>
                  <span>CGPA Progress</span>
                  <span style={{ fontWeight: 700, color: cgpaColor(student?.cgpa || 0) }}>{student?.cgpa != null ? student.cgpa : 0} / 10</span>
                </div>
                <div className="progress-bar-custom">
                  <div className="progress-bar-fill"
                    style={{ width: `${((student?.cgpa || 0) / 10) * 100}%`, background: `linear-gradient(90deg,${cgpaColor(student?.cgpa || 0)},${cgpaColor(student?.cgpa || 0)}99)` }} />
                </div>
              </div>

              {/* Skills */}
              {student?.skills?.length > 0 && (
                <div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 700, marginBottom: 10 }}>
                    <i className="bi bi-lightning-charge-fill text-warning me-1"></i>Skills
                  </div>
                  <div className="d-flex flex-wrap gap-2">
                    {student.skills.map((s, i) => (
                      <span key={i} style={{
                        padding: '5px 14px', borderRadius: 20, fontSize: '0.78rem',
                        background: '#e6eada', color: '#1f5c3a',
                        border: '1px solid #bfdbfe', fontWeight: 600,
                      }}>{s}</span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════
              TAB: RESUME (student only)
          ══════════════════════════════ */}
          {activeTab === 'resume' && isStudent && (
            <div className="form-card fade-in">
              <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid #e2e8f0' }}>
                <i className="bi bi-file-earmark-pdf-fill text-danger me-2"></i>Resume
              </h6>

              {/* Current resume status */}
              {student?.resume ? (
                <div className="text-center p-4 mb-4" style={{ background: '#f0fdf4', borderRadius: 12, border: '1px solid #bbf7d0' }}>
                  <i className="bi bi-file-earmark-check-fill" style={{ fontSize: '3.5rem', color: '#059669' }}></i>
                  <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginTop: 12, color: '#166534' }}>
                    <i className="bi bi-check-circle-fill me-1"></i>Resume Uploaded
                  </h6>
                  <p style={{ fontSize: '0.8rem', color: '#4ade80', marginBottom: 16 }}>Your resume is saved and visible to admin</p>
                  <div className="d-flex gap-2 justify-content-center">
                    <a href={`${API_BASE_URL}${student.resume}`}
                      target="_blank" rel="noreferrer" className="btn btn-success btn-sm px-3">
                      <i className="bi bi-eye me-1"></i>View Resume
                    </a>
                    <a href={`${API_BASE_URL}${student.resume}`}
                      download className="btn btn-outline-success btn-sm px-3">
                      <i className="bi bi-download me-1"></i>Download
                    </a>
                  </div>
                </div>
              ) : (
                <div className="text-center p-4 mb-4" style={{ background: '#fef9c3', borderRadius: 12, border: '1px solid #fde68a' }}>
                  <i className="bi bi-file-earmark-x" style={{ fontSize: '3.5rem', color: '#d97706' }}></i>
                  <h6 style={{ marginTop: 12, color: '#92400e' }}>No resume uploaded yet</h6>
                  <p style={{ fontSize: '0.8rem', color: '#78350f', margin: 0 }}>Upload your resume so recruiters can access it</p>
                </div>
              )}

              {/* Upload box */}
              <label style={{ display: 'block', cursor: 'pointer' }}>
                <div style={{
                  border: '2px dashed #cbd5e1', borderRadius: 12,
                  padding: '2rem', textAlign: 'center',
                  transition: 'border-color 0.2s, background 0.2s',
                  background: uploading ? '#f0fdf4' : '#f8fafc',
                }}>
                  <i className="bi bi-cloud-arrow-up-fill" style={{ fontSize: '2.5rem', color: uploading ? '#059669' : '#94a3b8' }}></i>
                  <h6 style={{ marginTop: 12, marginBottom: 4, fontWeight: 700 }}>
                    {uploading ? 'Uploading...' : student.resume ? 'Replace Resume' : 'Upload Resume'}
                  </h6>
                  <p style={{ fontSize: '0.78rem', color: '#94a3b8', marginBottom: 16 }}>
                    PDF only · Maximum 5MB
                  </p>
                  <span style={{
                    background: '#1f5c3a', color: '#fff', padding: '8px 24px',
                    borderRadius: 8, fontWeight: 600, fontSize: '0.875rem',
                    opacity: uploading ? 0.7 : 1,
                  }}>
                    {uploading ? 'Please wait...' : 'Choose PDF File'}
                  </span>
                  <input type="file" accept=".pdf" style={{ display: 'none' }}
                    onChange={handleResumeUpload} disabled={uploading} />
                </div>
              </label>
              
              
            </div>
          )}

          {/* ══════════════════════════════
              TAB: PLACEMENT (student only)
          ══════════════════════════════ */}
          {activeTab === 'placement' && isStudent && (
            <div className="form-card fade-in">
              <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid #e2e8f0' }}>
                <i className="bi bi-trophy-fill text-warning me-2"></i>Placement Status
              </h6>

              {student?.isPlaced && student?.placementDetails?.package ? (
                <>
                  {/* Placed banner */}
                  <div className="text-center mb-4 p-4" style={{
                    background: 'linear-gradient(135deg,#153f28,#1f5c3a)',
                    borderRadius: 12, color: '#fff',
                  }}>
                    <div style={{ fontSize: '0.75rem', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Package Offered</div>
                    <div style={{ fontFamily: 'Syne,sans-serif', fontWeight: 800, fontSize: '3.5rem', color: '#9fe6be', lineHeight: 1, marginTop: 4 }}>
                      ₹{student.placementDetails.package}
                    </div>
                    <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>LPA</div>
                    <span style={{
                      marginTop: 12, display: 'inline-block',
                      background: '#dcfce7', color: '#166534',
                      padding: '6px 20px', borderRadius: 20,
                      fontSize: '0.8rem', fontWeight: 700,
                    }}>
                      <i className="bi bi-check-circle-fill me-1"></i>Congratulations! You are Placed
                    </span>
                  </div>

                  {/* Details */}
                  <div className="row g-3">
                    {[
                      { l: 'Company',    v: student?.placementDetails?.company?.name || 'N/A', icon: 'bi-building-fill'  },
                      { l: 'Role',       v: student?.placementDetails?.role       || '—',       icon: 'bi-briefcase-fill' },
                      { l: 'Offer Type', v: student?.placementDetails?.offerType  || '—',       icon: 'bi-award-fill'     },
                      { l: 'Date',       v: student?.placementDetails?.dateOfOffer
                          ? new Date(student.placementDetails.dateOfOffer).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
                          : '—',                                                               icon: 'bi-calendar3'      },
                    ].map((item, i) => (
                      <div key={i} className="col-md-6">
                        <div style={{ padding: '1rem', background: '#f8fafc', borderRadius: 10 }}>
                          <div style={{ fontSize: '0.65rem', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
                            <i className={`bi ${item.icon} me-1`}></i>{item.l}
                          </div>
                          <div style={{ fontWeight: 700, fontSize: '0.9rem', color: '#1e293b' }}>{item.v}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Cryptographic Digital Offer Certificate Card */}
                  {placementCert?.verificationId && (
                    <div className="mt-4 p-3 rounded border" style={{ background: '#f0fdf4', borderColor: '#bbf7d0' }}>
                      <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                        <div>
                          <div style={{ fontWeight: 800, fontSize: '0.88rem', color: '#14532d' }}>
                            <i className="bi bi-patch-check-fill me-1"></i>
                            Cryptographically Verified Offer Certificate
                          </div>
                          <div style={{ fontSize: '0.76rem', color: '#166534' }}>
                            ID: <strong>{placementCert.verificationId}</strong> · Signed with SHA-256 + HMAC-SHA256
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-sm btn-success"
                          style={{ background: '#1f5c3a', borderColor: '#1f5c3a' }}
                          onClick={() => setShowCertModal(true)}
                        >
                          <i className="bi bi-qr-code me-1"></i>View Certificate &amp; QR
                        </button>
                      </div>
                    </div>
                  )}

                  {showCertModal && placementCert && (
                    <OfferCertificateModal
                      placement={placementCert}
                      onClose={() => setShowCertModal(false)}
                    />
                  )}
                </>
              ) : (
                // Not placed
                <div className="text-center py-5" style={{ background: '#f8fafc', borderRadius: 12, border: '2px dashed #e2e8f0' }}>
                  <i className="bi bi-briefcase" style={{ fontSize: '3rem', color: '#cbd5e1' }}></i>
                  <h6 style={{ fontFamily: 'Syne,sans-serif', marginTop: 16, color: '#64748b', fontWeight: 700 }}>
                    Not Placed Yet
                  </h6>
                  <p style={{ fontSize: '0.85rem', color: '#94a3b8', maxWidth: 280, margin: '8px auto 0' }}>
                    Keep working hard! Your placement offer is on the way.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* ══════════════════════════════
    TAB: MOCK INTERVIEW
══════════════════════════════ */}
{activeTab === 'mock-interview' && isStudent && (
  <div className="fade-in">
    <MockInterview student={student} />
  </div>
)}

{/* ══════════════════════════════
    TAB: ATS SCORER
══════════════════════════════ */}
{activeTab === 'ats' && isStudent && (
  <div className="fade-in">
    <ATSScorer student={student} />
  </div>
)}

          {/* ══════════════════════════════
              TAB: PASSWORD (all users)
          ══════════════════════════════ */}
          {activeTab === 'password' && (
            <div className="form-card fade-in">
              <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid #e2e8f0' }}>
                <i className="bi bi-lock-fill text-primary me-2"></i>Change Password
              </h6>
              <form onSubmit={handleChangePassword}>
                <div className="row g-3">
                  <div className="col-12">
                    <label className="form-label">Current Password</label>
                    <div style={{ position: 'relative' }}>
                      <i className="bi bi-lock input-icon-left"></i>
                      <input
                        type={showPw.current ? "text" : "password"}
                        className="form-control input-with-icon"
                        style={{ paddingLeft: '2.5rem', paddingRight: '2.5rem' }}
                        placeholder="Enter current password"
                        value={pwForm.currentPassword}
                        onChange={e => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw(p => ({ ...p, current: !p.current }))}
                        style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0 }}
                        title={showPw.current ? "Hide password" : "Show password"}
                      >
                        <i className={`bi ${showPw.current ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                      </button>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">New Password</label>
                    <div style={{ position: 'relative' }}>
                      <i className="bi bi-key input-icon-left"></i>
                      <input
                        type={showPw.new ? "text" : "password"}
                        className="form-control input-with-icon"
                        style={{ paddingLeft: '2.5rem', paddingRight: '2.5rem' }}
                        placeholder="Minimum 6 characters"
                        value={pwForm.newPassword}
                        onChange={e => setPwForm({ ...pwForm, newPassword: e.target.value })}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw(p => ({ ...p, new: !p.new }))}
                        style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0 }}
                        title={showPw.new ? "Hide password" : "Show password"}
                      >
                        <i className={`bi ${showPw.new ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                      </button>
                    </div>
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">Confirm New Password</label>
                    <div style={{ position: 'relative' }}>
                      <i className="bi bi-key-fill input-icon-left"></i>
                      <input
                        type={showPw.confirm ? "text" : "password"}
                        className="form-control input-with-icon"
                        style={{ paddingLeft: '2.5rem', paddingRight: '2.5rem' }}
                        placeholder="Re-enter new password"
                        value={pwForm.confirmPassword}
                        onChange={e => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                        required
                      />
                      <button
                        type="button"
                        onClick={() => setShowPw(p => ({ ...p, confirm: !p.confirm }))}
                        style={{ position: 'absolute', right: 12, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0 }}
                        title={showPw.confirm ? "Hide password" : "Show password"}
                      >
                        <i className={`bi ${showPw.confirm ? 'bi-eye-slash' : 'bi-eye'}`}></i>
                      </button>
                    </div>
                    {/* Match indicator */}
                    {pwForm.confirmPassword && (
                      <div style={{ fontSize: '0.72rem', marginTop: 5, fontWeight: 600,
                        color: pwForm.newPassword === pwForm.confirmPassword ? '#059669' : '#dc2626' }}>
                        {pwForm.newPassword === pwForm.confirmPassword ? (
                          <span className="d-inline-flex align-items-center gap-1">
                            <i className="bi bi-check-circle-fill"></i> Passwords match
                          </span>
                        ) : (
                          <span className="d-inline-flex align-items-center gap-1">
                            <i className="bi bi-x-circle-fill"></i> Passwords do not match
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Password strength hint */}
                <div style={{ marginTop: 12, padding: '10px 14px', background: '#f8fafc', borderRadius: 8, fontSize: '0.75rem', color: '#64748b' }}>
                  <i className="bi bi-shield-check me-1 text-primary"></i>
                  Use at least 6 characters with a mix of letters and numbers for a strong password
                </div>

                <button type="submit" className="btn btn-primary mt-3 px-4">
                  <i className="bi bi-lock-fill me-2"></i>Update Password
                </button>
              </form>
            </div>
          )}

        </div>
      </div>
    </div>
  );
}