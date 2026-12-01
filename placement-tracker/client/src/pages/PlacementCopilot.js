import React, { useState, useEffect, useCallback } from 'react';
import axios from 'axios';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';

const SAMPLE_AMAZON_JD = `Amazon Web Services (AWS) - Software Development Engineer (SDE-1)
Responsibilities & Technical Requirements:
- Design and build high-throughput, low-latency distributed backend microservices on AWS (EC2, Lambda, S3).
- Architect scalable NoSQL data models using Amazon DynamoDB (partition keys, GSI/LSI, single-table design) and Distributed Caching with Redis / ElastiCache.
- Build resilient asynchronous event pipelines using Kafka or SQS with idempotency keys and dead letter queues.
- Apply Data Structures & Algorithms (Graphs, Dynamic Programming, LRU Cache, Trees) and System Design (sharding, consistent hashing, rate limiting).
- Write automated unit/integration tests and CI/CD workflows using Docker & Kubernetes.`;

const SAMPLE_RESUME_TEXT = `SUMMARY
Final-year Computer Science engineering student experienced in building full-stack MERN and REST API web applications.

TECHNICAL SKILLS
Languages: JavaScript, Java, Python, SQL
Backend & Databases: Node.js, Express.js, MySQL, MongoDB, JWT Authentication
Frontend: React, Bootstrap, HTML5, CSS3
CS Fundamentals: Data Structures, OOPs, DBMS Normalization, Operating Systems

PROJECTS
1. Student Placement Portal (Node.js, Express, MySQL, React)
- Built REST APIs for student eligibility filtering and campus drive tracking.
- Implemented MySQL relational schemas with JOIN queries and JWT role-based authentication.
2. Library Management Web App (Java, MySQL)
- Designed CRUD workflows and SQL indexing for book search.`;

const scoreColor = (score) => {
  if (score >= 78) return '#059669';
  if (score >= 60) return '#0891b2';
  if (score >= 42) return '#d97706';
  return '#dc2626';
};

const severityColors = {
  Critical: { bg: '#fef2f2', border: '#fecaca', text: '#dc2626', badge: '#fee2e2' },
  High:     { bg: '#fffbeb', border: '#fde68a', text: '#d97706', badge: '#fef3c7' },
  Medium:   { bg: '#eff6ff', border: '#bfdbfe', text: '#1d4ed8', badge: '#dbeafe' },
};

const sourceLabels = {
  company_jd:    { label: 'Company JD Vector', bg: '#e6eada', color: '#1f5c3a' },
  prep_question: { label: 'Question Bank Vector', bg: '#eff6ff', color: '#1d4ed8' },
  interview_exp: { label: 'Senior Experience Vector', bg: '#f5f3ff', color: '#6d28d9' },
  concept_guide: { label: 'Architecture Guide Vector', bg: '#ecfdf5', color: '#047857' },
};

export default function PlacementCopilot() {
  const [searchParams] = useSearchParams();
  const initialCompanyId = searchParams.get('companyId') || '';

  const [companies, setCompanies] = useState([]);
  const [selectedCompanyId, setSelectedCompanyId] = useState(initialCompanyId);
  const [companyName, setCompanyName] = useState('');
  const [role, setRole] = useState('Software Development Engineer');
  const [jd, setJd] = useState('');

  const [resumeMode, setResumeMode] = useState('pdf'); // 'pdf' | 'saved' | 'text'
  const [resumeFile, setResumeFile] = useState(null);
  const [resumeText, setResumeText] = useState('');
  const [savedResumeUrl, setSavedResumeUrl] = useState('');

  const [kbStats, setKbStats] = useState(null);
  const [history, setHistory] = useState([]);
  const [result, setResult] = useState(null);
  const [questionFilter, setQuestionFilter] = useState('All');
  const [expandedQuestion, setExpandedQuestion] = useState(0);

  const [analyzing, setAnalyzing] = useState(false);
  const [syncingKb, setSyncingKb] = useState(false);

  const fetchMetadata = useCallback(async () => {
    try {
      const [compRes, statsRes, histRes] = await Promise.all([
        axios.get('/api/copilot/companies'),
        axios.get('/api/copilot/knowledge-stats'),
        axios.get('/api/copilot/history'),
      ]);

      const compList = compRes.data.data || [];
      setCompanies(compList);
      if (compRes.data.savedResume) {
        setSavedResumeUrl(compRes.data.savedResume);
      }
      setKbStats(statsRes.data.data || null);
      setHistory(histRes.data.data || []);

      if (initialCompanyId) {
        const match = compList.find(c => c._id === initialCompanyId);
        if (match) {
          setSelectedCompanyId(match._id);
          setCompanyName(match.name);
          setRole((match.roles && match.roles[0]) || 'Software Engineer');
          setJd(match.effectiveJD || '');
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to load Copilot workspace');
    }
  }, [initialCompanyId]);

  useEffect(() => {
    fetchMetadata();
  }, [fetchMetadata]);

  const handleSelectCompany = (id) => {
    setSelectedCompanyId(id);
    if (!id) {
      setCompanyName('');
      setJd('');
      return;
    }
    const found = companies.find(c => c._id === id);
    if (found) {
      setCompanyName(found.name);
      setRole((found.roles && found.roles[0]) || 'Software Engineer');
      setJd(found.effectiveJD || '');
    }
  };

  const handleSyncKnowledgeBase = async () => {
    setSyncingKb(true);
    try {
      const res = await axios.post('/api/copilot/index-kb');
      toast.success(res.data.message || 'Vector Knowledge Base synced!');
      const statsRes = await axios.get('/api/copilot/knowledge-stats');
      setKbStats(statsRes.data.data || null);
    } catch (err) {
      toast.error(err.response?.data?.message || 'Failed to sync vector store');
    } finally {
      setSyncingKb(false);
    }
  };

  const loadSampleDemo = () => {
    setSelectedCompanyId('');
    setCompanyName('Amazon AWS');
    setRole('SDE-1');
    setJd(SAMPLE_AMAZON_JD);
    setResumeMode('text');
    setResumeText(SAMPLE_RESUME_TEXT);
    toast.info('Loaded Amazon AWS vs MySQL Resume scenario — click Run RAG Gap Analysis!');
  };

  const handleAnalyze = async (e) => {
    e.preventDefault();
    if (!jd.trim()) {
      toast.warning('Please select a drive or paste a Job Description (JD)');
      return;
    }
    if (resumeMode === 'pdf' && !resumeFile) {
      toast.warning('Please upload a Resume PDF or switch to Paste Resume Text');
      return;
    }
    if (resumeMode === 'saved' && !savedResumeUrl) {
      toast.warning('No saved resume found in your profile. Upload a PDF or paste text.');
      return;
    }
    if (resumeMode === 'text' && resumeText.trim().length < 20) {
      toast.warning('Please paste your resume text (at least 20 characters)');
      return;
    }

    setAnalyzing(true);
    try {
      const formData = new FormData();
      if (selectedCompanyId) formData.append('companyId', selectedCompanyId);
      formData.append('companyName', companyName.trim() || 'Target Company');
      formData.append('role', role.trim() || 'Software Engineer');
      formData.append('jobDescription', jd.trim());

      if (resumeMode === 'pdf' && resumeFile) {
        formData.append('resume', resumeFile);
      } else if (resumeMode === 'saved') {
        formData.append('useSavedResume', 'true');
      } else {
        formData.append('resumeText', resumeText.trim());
      }

      const res = await axios.post('/api/copilot/analyze', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });

      setResult(res.data.data);
      setExpandedQuestion(0);
      setQuestionFilter('All');
      toast.success('RAG Vector Similarity & Action Plan generated!');

      // Refresh KB stats & saved history
      const [statsRes, histRes] = await Promise.all([
        axios.get('/api/copilot/knowledge-stats'),
        axios.get('/api/copilot/history'),
      ]);
      setKbStats(statsRes.data.data || null);
      setHistory(histRes.data.data || []);
    } catch (err) {
      toast.error(err.response?.data?.message || 'RAG analysis failed');
    } finally {
      setAnalyzing(false);
    }
  };

  const filteredQuestions = (result?.practiceQuestions || []).filter(q =>
    questionFilter === 'All' ? true : q.type === questionFilter
  );

  const copyQuestionText = (q) => {
    const text = `[${q.type} | ${q.difficulty}] ${q.title}\n\n${q.question}\n\nKey Approach: ${q.keyApproach}`;
    navigator.clipboard?.writeText(text);
    toast.success('Question copied to clipboard!');
  };

  const sc = result ? scoreColor(result.semanticScore) : '#1f5c3a';

  return (
    <div>
      {/* Topbar */}
      <div className="topbar">
        <div>
          <h1 className="page-title d-flex align-items-center gap-2">
            <span>RAG AI Placement Copilot</span>
            <span className="badge" style={{ background: 'rgba(31,92,58,0.12)', color: '#1f5c3a', fontSize: '0.68rem', fontWeight: 700 }}>
              Vector Search + LLM
            </span>
          </h1>
          <p className="page-sub">Semantic vector embeddings, JD skill gap diagnosis, Round 1 concepts & tailored practice questions</p>
        </div>

        <div className="d-flex flex-wrap gap-2">
          <button
            type="button"
            className="btn btn-outline-primary btn-sm d-inline-flex align-items-center gap-1"
            onClick={loadSampleDemo}
          >
            <i className="bi bi-magic"></i>
            Try Amazon AWS Demo
          </button>
          <button
            type="button"
            className="btn btn-outline-secondary btn-sm d-inline-flex align-items-center gap-1"
            onClick={handleSyncKnowledgeBase}
            disabled={syncingKb}
          >
            <i className={`bi ${syncingKb ? 'bi-arrow-repeat' : 'bi-database-fill-gear'}`}></i>
            {syncingKb ? 'Indexing Vectors...' : 'Sync Vector KB'}
          </button>
        </div>
      </div>

      {/* RAG Telemetry Strip */}
      <div className="row g-3 mb-4">
        <div className="col-md-4">
          <div className="stat-card d-flex align-items-center gap-3 py-3">
            <div className="stat-icon" style={{ background: '#e6eada', marginBottom: 0 }}>
              <i className="bi bi-diagram-3-fill" style={{ color: '#1f5c3a' }}></i>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                MongoDB Vector Store
              </div>
              <div style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: '1.15rem' }}>
                {kbStats ? `${kbStats.totalVectors || kbStats.defaultGuidesCount} Indexed Chunks` : 'Loading...'}
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="stat-card d-flex align-items-center gap-3 py-3">
            <div className="stat-icon" style={{ background: '#eff6ff', marginBottom: 0 }}>
              <i className="bi bi-cpu-fill" style={{ color: '#1d4ed8' }}></i>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                Embedding Engine
              </div>
              <div style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: '1rem' }}>
                {kbStats?.embeddingModel === 'gemini-text-embedding-004'
                  ? 'Gemini text-embedding-004'
                  : `Semantic Vectorizer (${kbStats?.dimensions || 128}d)`}
              </div>
            </div>
          </div>
        </div>
        <div className="col-md-4">
          <div className="stat-card d-flex align-items-center gap-3 py-3">
            <div className="stat-icon" style={{ background: '#f5f3ff', marginBottom: 0 }}>
              <i className="bi bi-clock-history" style={{ color: '#7c3aed' }}></i>
            </div>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: 700 }}>
                Saved Copilot Audits
              </div>
              <div style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800, fontSize: '1.15rem' }}>
                {history.length} Completed
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* LEFT COLUMN: Input Configuration & History */}
        <div className="col-lg-5">
          <form className="form-card mb-3" onSubmit={handleAnalyze}>
            <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border)' }}>
              <i className="bi bi-sliders text-primary me-2"></i>1. Target Drive & Job Description
            </h6>

            <div className="mb-3">
              <label className="form-label">Select Registered Company / Drive</label>
              <select
                className="form-select"
                value={selectedCompanyId}
                onChange={(e) => handleSelectCompany(e.target.value)}
              >
                <option value="">-- Custom Company / Paste JD Below --</option>
                {companies.map(c => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.industry} · {(c.roles || ['SWE']).join(', ')})
                  </option>
                ))}
              </select>
            </div>

            <div className="row g-2 mb-3">
              <div className="col-6">
                <label className="form-label">Company Name *</label>
                <input
                  className="form-control"
                  placeholder="e.g. Amazon AWS"
                  value={companyName}
                  onChange={e => setCompanyName(e.target.value)}
                  required
                />
              </div>
              <div className="col-6">
                <label className="form-label">Target Role</label>
                <input
                  className="form-control"
                  placeholder="e.g. SDE-1"
                  value={role}
                  onChange={e => setRole(e.target.value)}
                />
              </div>
            </div>

            <div className="mb-4">
              <label className="form-label">Job Description (JD) *</label>
              <textarea
                className="form-control"
                rows={5}
                placeholder="Paste the complete Job Description (skills, architecture requirements, tech stack)..."
                value={jd}
                onChange={e => setJd(e.target.value)}
                required
              />
            </div>

            <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '0.85rem', paddingBottom: '0.6rem', borderBottom: '1px solid var(--border)' }}>
              <i className="bi bi-file-earmark-person-fill text-primary me-2"></i>2. Your Resume Input
            </h6>

            {/* Resume Mode Selector Tabs */}
            <div className="btn-group w-100 mb-3" role="group">
              <button
                type="button"
                className={`btn btn-sm ${resumeMode === 'pdf' ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => setResumeMode('pdf')}
              >
                <i className="bi bi-upload me-1"></i>Upload PDF
              </button>
              {savedResumeUrl && (
                <button
                  type="button"
                  className={`btn btn-sm ${resumeMode === 'saved' ? 'btn-primary' : 'btn-outline-secondary'}`}
                  onClick={() => setResumeMode('saved')}
                >
                  <i className="bi bi-check-circle me-1"></i>Profile PDF
                </button>
              )}
              <button
                type="button"
                className={`btn btn-sm ${resumeMode === 'text' ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => setResumeMode('text')}
              >
                <i className="bi bi-textarea-t me-1"></i>Paste Text
              </button>
            </div>

            {resumeMode === 'pdf' && (
              <div className="mb-3">
                <input
                  type="file"
                  accept=".pdf"
                  className="form-control"
                  onChange={e => setResumeFile(e.target.files?.[0] || null)}
                />
                <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 6 }}>
                  {resumeFile
                    ? `Selected: ${resumeFile.name} (${(resumeFile.size / 1024).toFixed(1)} KB)`
                    : 'Upload your resume PDF (max 5MB). Text is chunked & embedded locally/via Gemini.'}
                </div>
              </div>
            )}

            {resumeMode === 'saved' && (
              <div className="p-3 rounded mb-3" style={{ background: 'rgba(5,150,105,0.08)', border: '1px solid rgba(5,150,105,0.25)', fontSize: '0.82rem', color: '#059669' }}>
                <i className="bi bi-file-earmark-check-fill me-2"></i>
                Using your saved Profile Resume PDF automatically.
              </div>
            )}

            {resumeMode === 'text' && (
              <div className="mb-3">
                <textarea
                  className="form-control"
                  rows={5}
                  placeholder="Paste your resume summary, skills (e.g. MySQL, React, Node.js), and projects..."
                  value={resumeText}
                  onChange={e => setResumeText(e.target.value)}
                />
              </div>
            )}

            <button
              type="submit"
              className="btn btn-primary w-100 py-2 fw-bold"
              disabled={analyzing}
            >
              {analyzing ? (
                <><span className="spinner-border spinner-border-sm me-2" />Computing Vectors & Running RAG...</>
              ) : (
                <><i className="bi bi-stars me-2"></i>Run RAG JD Gap Analysis</>
              )}
            </button>
          </form>

          {/* Saved History Card */}
          {history.length > 0 && (
            <div className="form-card">
              <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '0.85rem', paddingBottom: '0.6rem', borderBottom: '1px solid var(--border)' }}>
                <i className="bi bi-clock-history text-primary me-2"></i>Recent Saved Analyses
              </h6>
              <div className="d-flex flex-column gap-2">
                {history.slice(0, 5).map(item => (
                  <button
                    key={item._id}
                    type="button"
                    onClick={() => {
                      setResult(item);
                      setExpandedQuestion(0);
                      setQuestionFilter('All');
                    }}
                    className="btn text-start p-2 border rounded d-flex align-items-center justify-content-between"
                    style={{ background: result?._id === item._id ? 'var(--primary-light)' : 'transparent' }}
                  >
                    <div className="text-truncate me-2">
                      <div style={{ fontWeight: 700, fontSize: '0.84rem', color: 'var(--text)' }}>
                        {item.companyName} · {item.role}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                        {new Date(item.createdAt).toLocaleDateString()} · {item.skillGaps?.length || 0} gaps found
                      </div>
                    </div>
                    <span className="badge" style={{ background: scoreColor(item.semanticScore), color: '#fff', fontSize: '0.75rem' }}>
                      {item.semanticScore}%
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN: RAG Analysis Output */}
        <div className="col-lg-7">
          {!result ? (
            <div className="form-card text-center py-5">
              <div style={{
                width: 68, height: 68, borderRadius: 20, margin: '0 auto 1rem',
                background: 'linear-gradient(135deg, #1f5c3a, #10b981)', color: '#fff',
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.8rem',
              }}>
                <i className="bi bi-robot"></i>
              </div>
              <h5 style={{ fontFamily: 'Syne, sans-serif', fontWeight: 800 }}>Ready for RAG-Powered Gap Analysis</h5>
              <p className="text-muted mx-auto mb-4" style={{ maxWidth: 460, fontSize: '0.88rem' }}>
                Unlike basic keyword counters, PlaceTrack embeds your resume chunks &amp; JD into dense vectors, retrieves company interview patterns from MongoDB, and builds a Round 1 action plan.
              </p>
              <button type="button" className="btn btn-outline-primary btn-sm" onClick={loadSampleDemo}>
                <i className="bi bi-lightning-charge-fill me-1"></i>Load Amazon AWS Demo Scenario
              </button>
            </div>
          ) : (
            <div className="d-flex flex-column gap-3">
              {/* 1. Semantic Similarity Gauge & Chunk Breakdown */}
              <div className="form-card">
                <div className="d-flex flex-wrap align-items-center gap-4">
                  <div style={{
                    width: 118, height: 118, borderRadius: '50%', flexShrink: 0,
                    border: `6px solid ${sc}`, background: `${sc}12`,
                    display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
                  }}>
                    <div style={{ fontFamily: 'Syne,sans-serif', fontWeight: 800, fontSize: '2rem', color: sc, lineHeight: 1 }}>
                      {result.semanticScore}%
                    </div>
                    <div style={{ fontSize: '0.62rem', fontWeight: 700, color: sc, textTransform: 'uppercase', marginTop: 4 }}>
                      {result.matchLevel}
                    </div>
                  </div>

                  <div style={{ flex: 1, minWidth: 220 }}>
                    <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                      <h5 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 800, margin: 0 }}>
                        {result.companyName} — {result.role}
                      </h5>
                      <span className="badge bg-light text-dark border" style={{ fontSize: '0.7rem' }}>
                        Cosine: {result.vectorSimilarityRaw}
                      </span>
                    </div>
                    <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginBottom: 10 }}>
                      {result.summary}
                    </p>
                    <div className="d-flex flex-wrap gap-1">
                      <span className="badge" style={{ background: '#e6eada', color: '#1f5c3a', fontSize: '0.7rem' }}>
                        <i className="bi bi-cpu me-1"></i>{result.embeddingEngine}
                      </span>
                      {(result.matchedSkills || []).slice(0, 6).map((s, idx) => (
                        <span key={idx} className="badge" style={{ background: '#dcfce7', color: '#166534', fontSize: '0.7rem' }}>
                          ✓ {s}
                        </span>
                      ))}
                    </div>
                  </div>
                </div>

                {/* Resume Chunk-Level Similarity Matrix */}
                {result.chunkMatches?.length > 0 && (
                  <div className="mt-3 pt-3 border-top">
                    <div style={{ fontSize: '0.72rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: 8 }}>
                      Resume Chunk-to-JD Vector Alignment
                    </div>
                    <div className="row g-2">
                      {result.chunkMatches.map((cm, idx) => (
                        <div key={idx} className="col-md-6">
                          <div className="p-2 rounded border" style={{ fontSize: '0.76rem' }}>
                            <div className="d-flex justify-content-between fw-bold mb-1">
                              <span className="text-truncate">{cm.section}</span>
                              <span style={{ color: scoreColor(cm.similarity) }}>{cm.similarity}%</span>
                            </div>
                            <div className="progress" style={{ height: 5 }}>
                              <div className="progress-bar" style={{ width: `${cm.similarity}%`, backgroundColor: scoreColor(cm.similarity) }} />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* 2. Skill Gap Diagnosis & Top 3 Round 1 Concepts */}
              <div className="form-card">
                <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '1rem', paddingBottom: '0.6rem', borderBottom: '1px solid var(--border)' }}>
                  <i className="bi bi-exclamation-diamond-fill text-warning me-2"></i>
                  Skill Gap Diagnosis &amp; Round 1 Concepts ({result.skillGaps?.length || 0})
                </h6>

                <div className="d-flex flex-column gap-3">
                  {(result.skillGaps || []).map((gap, i) => {
                    const st = severityColors[gap.gapSeverity] || severityColors.High;
                    return (
                      <div key={i} className="p-3 rounded" style={{ background: st.bg, border: `1px solid ${st.border}` }}>
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                          <div style={{ fontWeight: 800, fontSize: '0.92rem', color: st.text }}>
                            Missing: {gap.requiredSkill}
                          </div>
                          <span className="badge" style={{ background: st.badge, color: st.text, fontSize: '0.7rem' }}>
                            {gap.gapSeverity} Priority
                          </span>
                        </div>
                        <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#334155', marginBottom: 6 }}>
                          <i className="bi bi-arrow-left-right me-1"></i>{gap.resumeAlternative}
                        </div>
                        <p style={{ fontSize: '0.8rem', color: '#475569', marginBottom: 8 }}>
                          {gap.explanation}
                        </p>
                        {gap.topConcepts?.length > 0 && (
                          <div className="p-2 rounded bg-white border">
                            <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#1f5c3a', marginBottom: 4 }}>
                              Top {gap.topConcepts.length} {gap.requiredSkill} Concepts Asked in Round 1:
                            </div>
                            <ul className="mb-0 ps-3" style={{ fontSize: '0.78rem', color: '#1e293b' }}>
                              {gap.topConcepts.map((c, ci) => <li key={ci}>{c}</li>)}
                            </ul>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 3. Targeted Action Plan */}
              <div className="form-card">
                <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '1rem', paddingBottom: '0.6rem', borderBottom: '1px solid var(--border)' }}>
                  <i className="bi bi-map-fill text-success me-2"></i>Targeted Action Plan
                </h6>
                <div className="d-flex flex-column gap-2">
                  {(result.targetedActionPlan || []).map((plan, idx) => (
                    <div key={idx} className="p-3 rounded border d-flex gap-3 align-items-start">
                      <div style={{
                        width: 30, height: 30, borderRadius: '50%', flexShrink: 0,
                        background: '#1f5c3a', color: '#fff', fontWeight: 800,
                        display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.82rem',
                      }}>
                        {plan.step || idx + 1}
                      </div>
                      <div style={{ flex: 1 }}>
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-1">
                          <strong style={{ fontSize: '0.88rem' }}>{plan.title}</strong>
                          <div className="d-flex gap-1">
                            <span className="badge bg-light text-dark border" style={{ fontSize: '0.68rem' }}>{plan.priority}</span>
                            {plan.estimatedTime && (
                              <span className="badge" style={{ background: '#e6eada', color: '#1f5c3a', fontSize: '0.68rem' }}>
                                <i className="bi bi-clock me-1"></i>{plan.estimatedTime}
                              </span>
                            )}
                          </div>
                        </div>
                        <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: 0 }}>
                          {plan.action}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. 5 Company-Specific Practice Questions */}
              <div className="form-card">
                <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3 pb-2 border-bottom">
                  <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, margin: 0 }}>
                    <i className="bi bi-code-square text-primary me-2"></i>
                    5 Company-Specific Coding &amp; System Design Questions
                  </h6>
                  <div className="btn-group btn-group-sm">
                    {['All', 'Coding', 'System Design'].map(tab => (
                      <button
                        key={tab}
                        type="button"
                        className={`btn ${questionFilter === tab ? 'btn-primary' : 'btn-outline-secondary'}`}
                        onClick={() => setQuestionFilter(tab)}
                      >
                        {tab}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="d-flex flex-column gap-2">
                  {filteredQuestions.map((q, idx) => {
                    const isOpen = expandedQuestion === idx;
                    return (
                      <div key={idx} className="border rounded overflow-hidden">
                        <div
                          onClick={() => setExpandedQuestion(isOpen ? -1 : idx)}
                          style={{ padding: '0.85rem 1rem', cursor: 'pointer', background: isOpen ? 'var(--primary-light)' : 'transparent' }}
                          className="d-flex align-items-center justify-content-between gap-2"
                        >
                          <div>
                            <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                              <span className="badge" style={{
                                background: q.type === 'System Design' ? '#ede9fe' : '#e0f2fe',
                                color: q.type === 'System Design' ? '#6d28d9' : '#0369a1',
                                fontSize: '0.68rem',
                              }}>
                                {q.type}
                              </span>
                              <span className="badge bg-light text-dark border" style={{ fontSize: '0.68rem' }}>
                                {q.difficulty}
                              </span>
                              <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>{q.title}</span>
                            </div>
                          </div>
                          <i className={`bi ${isOpen ? 'bi-chevron-up' : 'bi-chevron-down'}`}></i>
                        </div>

                        {isOpen && (
                          <div className="p-3 border-top" style={{ fontSize: '0.83rem' }}>
                            <p className="fw-semibold mb-2">{q.question}</p>
                            <div className="p-2 rounded mb-2" style={{ background: '#f8fafc', border: '1px solid #e2e8f0' }}>
                              <strong style={{ color: '#1f5c3a', fontSize: '0.76rem' }}>Why {result.companyName} asks this: </strong>
                              <span style={{ color: '#475569' }}>{q.whyAsked}</span>
                            </div>
                            <div className="p-2 rounded mb-2" style={{ background: '#f0fdf4', border: '1px solid #bbf7d0' }}>
                              <strong style={{ color: '#166534', fontSize: '0.76rem' }}>Optimal Approach: </strong>
                              <span style={{ color: '#14532d' }}>{q.keyApproach}</span>
                            </div>
                            {q.hints?.length > 0 && (
                              <div className="mb-2">
                                <strong style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>Hints:</strong>
                                <ul className="mb-0 ps-3" style={{ fontSize: '0.78rem' }}>
                                  {q.hints.map((h, hi) => <li key={hi}>{h}</li>)}
                                </ul>
                              </div>
                            )}
                            <div className="d-flex justify-content-between align-items-center mt-2 pt-2 border-top">
                              <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                                <i className="bi bi-database me-1"></i>Grounded in: {q.retrievedFrom}
                              </span>
                              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => copyQuestionText(q)}>
                                <i className="bi bi-clipboard me-1"></i>Copy
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 5. RAG Transparency: Retrieved MongoDB Vector Chunks */}
              {result.retrievedSources?.length > 0 && (
                <div className="form-card">
                  <h6 style={{ fontFamily: 'Syne,sans-serif', fontWeight: 700, marginBottom: '0.85rem', paddingBottom: '0.6rem', borderBottom: '1px solid var(--border)' }}>
                    <i className="bi bi-layers-fill text-primary me-2"></i>
                    RAG Retrieval Transparency — Top-{result.retrievedSources.length} MongoDB Vector Chunks
                  </h6>
                  <div className="row g-2">
                    {result.retrievedSources.map((src, idx) => {
                      const badge = sourceLabels[src.sourceType] || sourceLabels.concept_guide;
                      return (
                        <div key={idx} className="col-md-6">
                          <div className="p-2 rounded border h-100" style={{ fontSize: '0.76rem' }}>
                            <div className="d-flex justify-content-between align-items-center mb-1">
                              <span className="badge" style={{ background: badge.bg, color: badge.color, fontSize: '0.66rem' }}>
                                {badge.label}
                              </span>
                              <span className="fw-bold" style={{ color: '#1f5c3a' }}>
                                Sim: {(src.similarityScore * 100).toFixed(0)}%
                              </span>
                            </div>
                            <div className="fw-bold text-truncate mb-1">{src.title}</div>
                            <div style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>{src.snippet}</div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
