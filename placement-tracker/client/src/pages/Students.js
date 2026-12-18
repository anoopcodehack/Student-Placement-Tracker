import React, { useEffect, useState, useCallback } from 'react';
import axios from 'axios';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { useAuth } from '../context/AuthContext';
import ConfirmModal from '../components/ConfirmModal';
import { exportToExcel, exportToPDF } from '../utils/exportUtils';
import * as XLSX from 'xlsx';
import { Download } from 'lucide-react';

const BRANCHES = ['CSE','ECE','EEE','ME','CE','IT','AIDS','AIML','CSD'];

export default function Students() {
  const [students, setStudents] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [filters, setFilters] = useState({ branch:'', batch:'', isPlaced:'', search:'' });
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [showBulkModal, setShowBulkModal] = useState(false);
  const [bulkRows, setBulkRows] = useState([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkImporting, setBulkImporting] = useState(false);
  const { isAdmin } = useAuth();
  const navigate = useNavigate();
  const limit = 15;

  const fetchStudents = useCallback(async () => {
    setLoading(true);
    try {
      const params = { ...filters, page, limit };
      Object.keys(params).forEach(k => !params[k] && params[k] !== 0 && delete params[k]);
      const res = await axios.get('/api/students', { params });
      setStudents(res.data.data);
      setTotal(res.data.total);
    } catch { toast.error('Failed to load students'); }
    finally { setLoading(false); }
  }, [filters, page]);

  useEffect(() => { fetchStudents(); }, [fetchStudents]);

  const handleDelete = async () => {
    try {
      await axios.delete(`/api/students/${deleteTarget._id}`);
      toast.success(`${deleteTarget.name} deleted`);
      setDeleteTarget(null);
      fetchStudents();
    } catch (err) { toast.error(err.response?.data?.message || 'Delete failed'); }
  };

  const handleBulkFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const ws = wb.Sheets[wb.SheetNames[0]];
      const jsonRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
      const normalized = jsonRows.map((r) => {
        const getVal = (patterns) => {
          const key = Object.keys(r).find((k) => patterns.some((p) => p.test(k)));
          return key ? r[key] : '';
        };
        return {
          name: String(getVal([/name/i, /student/i])).trim(),
          rollNo: String(getVal([/roll/i, /usn/i, /reg/i])).trim().toUpperCase(),
          email: String(getVal([/mail/i])).trim().toLowerCase(),
          branch: String(getVal([/branch/i, /dept/i])).trim().toUpperCase(),
          batch: getVal([/batch/i, /year/i]),
          cgpa: getVal([/cgpa/i, /gpa/i]),
          backlogs: getVal([/backlog/i, /arrear/i]) || 0,
          phone: String(getVal([/phone/i, /mobile/i])).trim(),
        };
      }).filter((row) => row.rollNo && row.name && row.email);

      setBulkRows(normalized);
      setBulkFileName(file.name);
      if (normalized.length === 0) {
        toast.warning('No valid rows found (need Name, Roll No / USN, Email columns).');
      }
    } catch {
      toast.error('Failed to read Excel / CSV file.');
    } finally {
      e.target.value = '';
    }
  };

  const handleBulkSubmit = async () => {
    if (bulkRows.length === 0) return;
    setBulkImporting(true);
    try {
      const res = await axios.post('/api/students/bulk', { students: bulkRows });
      toast.success(res.data.message || 'Bulk student import completed!');
      setShowBulkModal(false);
      setBulkRows([]);
      setBulkFileName('');
      fetchStudents();
    } catch (err) {
      toast.error(err.response?.data?.message || 'Bulk import failed');
    } finally {
      setBulkImporting(false);
    }
  };

  const handleExport = async (type) => {
    try {
      toast.info(`Preparing ${type.toUpperCase()} report...`);
      const params = { ...filters, limit: 10000 }; // Get all matching students
      Object.keys(params).forEach(k => !params[k] && params[k] !== 0 && delete params[k]);
      const res = await axios.get('/api/students', { params });
      const allData = res.data.data;

      if (type === 'excel') {
        const excelData = allData.map(s => ({
          'Name': s.name,
          'Roll No': s.rollNo,
          'Email': s.email,
          'Branch': s.branch,
          'Batch': s.batch,
          'CGPA': s.cgpa,
          'Backlogs': s.backlogs,
          'Status': s.isPlaced ? 'Placed' : 'Unplaced',
          'Company': s.placementDetails?.company?.name || 'N/A',
          'Package (LPA)': s.placementDetails?.package || 'N/A',
          'Role': s.placementDetails?.role || 'N/A'
        }));
        exportToExcel(excelData, 'Students_Placement_Report');
      } else {
        const cols = ['Name', 'Roll No', 'Branch', 'Batch', 'CGPA', 'Status', 'Company', 'Package'];
        const pdfData = allData.map(s => [
          s.name,
          s.rollNo,
          s.branch,
          s.batch,
          s.cgpa,
          s.isPlaced ? 'Placed' : 'Unplaced',
          s.placementDetails?.company?.name || 'N/A',
          s.placementDetails?.package ? `${s.placementDetails.package} LPA` : 'N/A'
        ]);
        exportToPDF(cols, pdfData, 'Students Placement Report', 'Students_Placement_Report');
      }
    } catch (err) {
      toast.error('Export failed');
    }
  };

  const setFilter = (key, val) => { setFilters(f => ({...f,[key]:val})); setPage(1); };
  const clearFilters = () => { setFilters({ branch:'',batch:'',isPlaced:'',search:'' }); setPage(1); };

  const pages = Math.ceil(total / limit);
  const cgpaCol = (c) => c>=8?'#059669':c>=6?'#d97706':'#dc2626';

  return (
    <div>
      <div className="topbar">
        <div>
          <h1 className="page-title">Students</h1>
          <p className="page-sub">{total.toLocaleString()} total students</p>
        </div>
        {isAdmin && (
          <div className="d-flex gap-2">
            <div className="dropdown">
              <button className="btn btn-outline-primary dropdown-toggle" type="button" data-bs-toggle="dropdown">
                <i className="bi bi-download me-2"></i>Export
              </button>
              <ul className="dropdown-menu dropdown-menu-end shadow-sm border-0">
                <li>
                  <button className="dropdown-item d-flex align-items-center gap-2 py-2" onClick={() => handleExport('excel')}>
                    <i className="bi bi-file-earmark-excel-fill text-success"></i> Export to Excel
                  </button>
                </li>
                <li>
                  <button className="dropdown-item d-flex align-items-center gap-2 py-2" onClick={() => handleExport('pdf')}>
                    <i className="bi bi-file-earmark-pdf-fill text-danger"></i> Export to PDF
                  </button>
                </li>
              </ul>
            </div>
            <button
              type="button"
              className="btn btn-outline-success"
              onClick={() => setShowBulkModal(true)}
            >
              <i className="bi bi-file-earmark-arrow-up me-2"></i>Bulk Import
            </button>
            <Link to="/students/add" className="btn btn-primary">
              <i className="bi bi-person-plus-fill me-2"></i>Add Student
            </Link>
          </div>
        )}
      </div>

      {/* Filter bar */}
      <div className="form-card mb-3 p-3">
        <div className="row g-2 align-items-center">
          <div className="col-md-4">
            <div style={{position:'relative'}}>
              <i className="bi bi-search input-icon-left" style={{position:'absolute',left:12,top:'50%',transform:'translateY(-50%)',color:'#94a3b8',fontSize:'0.85rem',pointerEvents:'none'}}></i>
              <input className="form-control input-with-icon" style={{paddingLeft:'2.4rem'}} placeholder="Search name, roll no, email..."
                value={filters.search} onChange={e=>setFilter('search',e.target.value)} />
            </div>
          </div>
          <div className="col-md-2">
            <select className="form-select" value={filters.branch} onChange={e=>setFilter('branch',e.target.value)}>
              <option value="">All Branches</option>
              {BRANCHES.map(b=><option key={b}>{b}</option>)}
            </select>
          </div>
          <div className="col-md-2">
            <select className="form-select" value={filters.batch} onChange={e=>setFilter('batch',e.target.value)}>
              <option value="">All Batches</option>
              {[2023,2024,2025,2026].map(b=><option key={b}>{b}</option>)}
            </select>
          </div>
          <div className="col-md-2">
            <select className="form-select" value={filters.isPlaced} onChange={e=>setFilter('isPlaced',e.target.value)}>
              <option value="">All Status</option>
              <option value="true">Placed</option>
              <option value="false">Unplaced</option>
            </select>
          </div>
          <div className="col-md-2">
            <button className="btn btn-outline-secondary w-100" onClick={clearFilters}>
              <i className="bi bi-x-circle me-1"></i>Clear
            </button>
          </div>
        </div>
      </div>

      {/* Summary pills */}
      <div className="d-flex gap-2 mb-3 flex-wrap">
        {[
          { label:'Total', val:total, color:'#1f5c3a' },
          { label:'Placed', val:students.filter(s=>s.isPlaced).length + (page>1?'…':''), color:'#059669' },
          { label:'Unplaced', val:students.filter(s=>!s.isPlaced).length + (page>1?'…':''), color:'#dc2626' },
        ].map((p,i)=>(
          <div key={i} style={{
            padding:'4px 14px',borderRadius:20,background:p.color+'12',
            border:`1px solid ${p.color}30`,fontSize:'0.78rem',fontWeight:600,color:p.color
          }}>
            {p.label}: {p.val}
          </div>
        ))}
      </div>

      {/* Table */}
      <div className="data-table">
        {loading ? (
          <div className="text-center py-5">
            <div className="spinner-border text-primary mb-2"/>
            <p className="text-muted mb-0" style={{fontSize:'0.85rem'}}>Loading students...</p>
          </div>
        ) : students.length === 0 ? (
          <div className="text-center py-5">
            <i className="bi bi-people" style={{fontSize:'3rem',color:'#cbd5e1'}}></i>
            <h6 className="mt-3 text-muted">No students found</h6>
            <p className="text-muted" style={{fontSize:'0.85rem'}}>Try adjusting your filters</p>
          </div>
        ) : (
          <>
            <div style={{overflowX:'auto'}}>
              <table className="table table-hover mb-0">
                <thead>
                  <tr>
                    <th>Student</th>
                    <th>Roll No</th>
                    <th>Branch</th>
                    <th>Batch</th>
                    <th>CGPA</th>
                    <th>Backlogs</th>
                    <th>Status</th>
                    <th>Package</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {students.map(s=>(
                    <tr key={s._id} style={{cursor:'pointer'}} onClick={()=>navigate(`/students/${s._id}`)}>
                      <td onClick={e=>e.stopPropagation()}>
                        <div className="d-flex align-items-center gap-2">
                          <div className="avatar" style={{
                            width:36,height:36,fontSize:'0.75rem',fontWeight:700,
                            background:s.isPlaced?'linear-gradient(135deg,#1f5c3a,#9fe6be)':'linear-gradient(135deg,#64748b,#94a3b8)',
                            color:'#fff',boxShadow:'0 2px 5px rgba(0,0,0,0.08)'
                          }}>
                            {s.name.split(' ').map(n=>n[0]).join('').slice(0,2).toUpperCase()}
                          </div>
                          <div>
                            <div className="fw-bold text-dark" style={{fontSize:'0.875rem',cursor:'pointer'}}
                              onClick={()=>navigate(`/students/${s._id}`)}>
                              {s.name}
                            </div>
                            <div className="text-muted d-flex align-items-center gap-1" style={{fontSize:'0.72rem'}}>
                              <span>{s.email}</span>
                              {s.resume && (
                                <span title="Resume Verified" className="text-danger ms-1">
                                  <i className="bi bi-file-earmark-pdf-fill"></i>
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="badge bg-light text-dark border font-monospace" style={{fontSize:'0.78rem',fontWeight:600}}>
                          {s.rollNo}
                        </span>
                      </td>
                      <td><span className="badge bg-secondary-subtle text-secondary px-2 py-1">{s.branch}</span></td>
                      <td className="fw-semibold text-muted" style={{fontSize:'0.85rem'}}>{s.batch}</td>
                      <td>
                        <span style={{fontWeight:800,color:cgpaCol(s.cgpa),fontSize:'0.9rem'}}>{s.cgpa}</span>
                        <span className="text-muted" style={{fontSize:'0.7rem'}}>/10</span>
                      </td>
                      <td>
                        <span style={{
                          fontWeight:700,fontSize:'0.85rem',
                          color:s.backlogs>0?'#dc2626':'#059669'
                        }}>{s.backlogs ?? 0}</span>
                      </td>
                      <td>
                        <span
                          className="d-inline-flex align-items-center gap-1 px-2 py-1 rounded-pill"
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            background: s.isPlaced ? 'rgba(5, 150, 105, 0.1)' : 'rgba(220, 38, 38, 0.1)',
                            color: s.isPlaced ? '#059669' : '#dc2626',
                            border: `1px solid ${s.isPlaced ? 'rgba(5, 150, 105, 0.25)' : 'rgba(220, 38, 38, 0.25)'}`
                          }}
                        >
                          <span
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: s.isPlaced ? '#059669' : '#dc2626',
                              display: 'inline-block'
                            }}
                          />
                          <span>{s.isPlaced ? 'Placed' : 'Unplaced'}</span>
                        </span>
                      </td>
                      <td>
                        {s.isPlaced && s.placementDetails?.package
                          ? <span style={{fontWeight:800,color:'#1f5c3a',fontSize:'0.875rem'}}>₹{s.placementDetails.package} <span className="text-muted" style={{fontSize:'0.7rem',fontWeight:500}}>LPA</span></span>
                          : <span className="text-muted opacity-50">—</span>}
                      </td>
                      <td onClick={e=>e.stopPropagation()}>
                        <div className="d-flex gap-1">
                          <button className="btn btn-sm btn-outline-secondary" style={{padding:'4px 8px'}}
                            onClick={()=>navigate(`/students/${s._id}`)}>
                            <i className="bi bi-eye"></i>
                          </button>
                          {isAdmin && <>
                            <button className="btn btn-sm btn-outline-primary" style={{padding:'4px 8px'}}
                              onClick={()=>navigate(`/students/edit/${s._id}`)}>
                              <i className="bi bi-pencil"></i>
                            </button>
                            <button className="btn btn-sm btn-outline-danger" style={{padding:'4px 8px'}}
                              onClick={()=>setDeleteTarget(s)}>
                              <i className="bi bi-trash"></i>
                            </button>
                          </>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pagination */}
            {pages > 1 && (
              <div className="d-flex justify-content-between align-items-center px-4 py-3" style={{borderTop:'1px solid #e2e8f0'}}>
                <span style={{fontSize:'0.8rem',color:'#64748b'}}>
                  Showing {((page-1)*limit)+1}–{Math.min(page*limit,total)} of {total}
                </span>
                <div className="d-flex gap-1">
                  <button className="btn btn-sm btn-outline-secondary" disabled={page===1} onClick={()=>setPage(p=>p-1)}>
                    <i className="bi bi-chevron-left"></i>
                  </button>
                  {Array.from({length:Math.min(pages,7)},(_,i)=>i+1).map(p=>(
                    <button key={p} className={`btn btn-sm ${page===p?'btn-primary':'btn-outline-secondary'}`}
                      onClick={()=>setPage(p)}>{p}</button>
                  ))}
                  <button className="btn btn-sm btn-outline-secondary" disabled={page===pages} onClick={()=>setPage(p=>p+1)}>
                    <i className="bi bi-chevron-right"></i>
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      <ConfirmModal
        show={!!deleteTarget}
        title="Delete Student"
        message={`Are you sure you want to delete "${deleteTarget?.name}"? This action cannot be undone.`}
        onConfirm={handleDelete}
        onCancel={()=>setDeleteTarget(null)}
        confirmText="Delete Student"
      />

      {showBulkModal && (
        <>
          <div className="modal-backdrop fade show" style={{ zIndex: 1040 }} onClick={() => setShowBulkModal(false)} />
          <div className="modal fade show d-block" style={{ zIndex: 1050 }} tabIndex="-1">
            <div className="modal-dialog modal-lg modal-dialog-centered modal-dialog-scrollable">
              <div className="modal-content" style={{ borderRadius: 16 }}>
                <div className="modal-header">
                  <h5 className="modal-title fw-bold" style={{ fontFamily: 'Syne, sans-serif' }}>
                    <i className="bi bi-file-earmark-spreadsheet-fill text-success me-2"></i>
                    Bulk Student Cohort Import (CSV / Excel)
                  </h5>
                  <button type="button" className="btn-close" onClick={() => setShowBulkModal(false)} />
                </div>
                <div className="modal-body">
                  <p className="small text-muted mb-3">
                    Upload an <code>.xlsx</code> or <code>.csv</code> file with columns:
                    <strong> Name, Roll No (USN), Email, Branch, Batch, CGPA, Backlogs</strong>. Existing roll numbers update seamlessly.
                  </p>
                  <input
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="form-control mb-3"
                    onChange={handleBulkFileChange}
                  />
                  {bulkRows.length > 0 && (
                    <div className="border rounded p-2 bg-light">
                      <div className="small fw-bold mb-2 text-success">
                        Ready to import {bulkRows.length} student record(s) from "{bulkFileName}"
                      </div>
                      <div className="table-responsive" style={{ maxHeight: 240 }}>
                        <table className="table table-sm mb-0" style={{ fontSize: '0.78rem' }}>
                          <thead>
                            <tr>
                              <th>Roll No</th>
                              <th>Name</th>
                              <th>Branch</th>
                              <th>Batch</th>
                              <th>CGPA</th>
                            </tr>
                          </thead>
                          <tbody>
                            {bulkRows.slice(0, 15).map((r, i) => (
                              <tr key={i}>
                                <td><code>{r.rollNo}</code></td>
                                <td>{r.name}</td>
                                <td>{r.branch || 'Auto'}</td>
                                <td>{r.batch || 'Auto'}</td>
                                <td>{r.cgpa || '—'}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </div>
                <div className="modal-footer">
                  <button type="button" className="btn btn-outline-secondary" onClick={() => setShowBulkModal(false)}>
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    disabled={bulkImporting || bulkRows.length === 0}
                    onClick={handleBulkSubmit}
                  >
                    {bulkImporting ? 'Importing...' : `Import ${bulkRows.length} Students`}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
