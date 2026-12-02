import jsPDF from 'jspdf';
import QRCode from 'qrcode';

/**
 * Builds the public verification URL encoded inside the Offer Certificate QR Code.
 */
export function buildVerifyUrl(placement, origin = (typeof window !== 'undefined' ? window.location.origin : '')) {
  const id = placement?.verificationId || '';
  const sigPrefix = placement?.certificateHash ? placement.certificateHash.slice(0, 16) : '';
  return `${origin}/verify/${encodeURIComponent(id)}${sigPrefix ? `?sig=${sigPrefix}` : ''}`;
}

/**
 * Generates a high-contrast QR Code PNG Data URL for the Digital Offer Certificate.
 */
export async function generateOfferQrDataUrl(placement) {
  const url = buildVerifyUrl(placement);
  return QRCode.toDataURL(url, {
    width: 220,
    margin: 2,
    color: {
      dark: '#153F28',
      light: '#FFFFFF',
    },
    errorCorrectionLevel: 'M',
  });
}

/**
 * Generates and downloads an official, cryptographically signed Digital Offer Certificate PDF
 * with an embedded scannable QR Code and SHA-256 + HMAC-SHA256 verification metadata.
 */
export async function downloadOfferCertificatePDF(placement) {
  const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
  const pageW = doc.internal.pageSize.getWidth();
  const pageH = doc.internal.pageSize.getHeight();

  const primary = [31, 92, 58]; // #1F5C3A
  const dark = [15, 23, 42];
  const muted = [100, 116, 139];

  // Outer institutional certificate frame
  doc.setDrawColor(...primary);
  doc.setLineWidth(1.6);
  doc.rect(10, 10, pageW - 20, pageH - 20);
  doc.setDrawColor(159, 230, 190);
  doc.setLineWidth(0.5);
  doc.rect(13, 13, pageW - 26, pageH - 26);

  // Header band
  doc.setFillColor(...primary);
  doc.rect(13, 13, pageW - 26, 26, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(17);
  doc.text('PLACETRACK — OFFICIAL DIGITAL OFFER CERTIFICATE', 22, 25);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text('TRAINING & PLACEMENT CELL · CRYPTOGRAPHICALLY SIGNED PLACEMENT CREDENTIAL', 22, 33);

  // Certificate ID Pill
  doc.setFillColor(240, 253, 244);
  doc.setDrawColor(...primary);
  doc.roundedRect(22, 46, 95, 11, 2, 2, 'FD');
  doc.setTextColor(...primary);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text(`VERIFICATION ID: ${placement.verificationId}`, 26, 53);

  // Status badge on top right
  const statusLabel = placement.isRevoked ? 'STATUS: REVOKED' : 'CRYPTOGRAPHICALLY VERIFIED';
  doc.setFillColor(placement.isRevoked ? 254 : 220, placement.isRevoked ? 226 : 252, placement.isRevoked ? 226 : 231);
  doc.roundedRect(pageW - 88, 46, 66, 11, 2, 2, 'F');
  doc.setTextColor(placement.isRevoked ? 185 : 22, placement.isRevoked ? 28 : 101, placement.isRevoked ? 28 : 52);
  doc.setFontSize(9);
  doc.text(statusLabel, pageW - 83, 53);

  // Candidate & Offer Title
  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(11);
  doc.text('This is to officially certify that', 22, 70);

  doc.setTextColor(...dark);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text(placement.student?.name || 'Verified Candidate', 22, 81);

  doc.setTextColor(...muted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10.5);
  const academicLine = [
    placement.student?.branch ? `Department of ${placement.student.branch}` : '',
    placement.student?.batch ? `Batch of ${placement.student.batch}` : '',
  ].filter(Boolean).join(' · ');
  if (academicLine) {
    doc.text(academicLine, 22, 89);
  }

  doc.text('has received and confirmed a verified campus placement offer with:', 22, 98);

  // Highlight Offer Details Box
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(203, 213, 225);
  doc.roundedRect(22, 104, 176, 46, 3, 3, 'FD');

  const offerDate = placement.dateOfOffer
    ? new Date(placement.dateOfOffer).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'Confirmed';

  const details = [
    ['Recruiting Organization', placement.company?.name || 'N/A'],
    ['Designation / Role', placement.role || 'N/A'],
    ['Offer Category & CTC', `${placement.offerType || 'FTE'} · Rs. ${placement.package} LPA`],
    ['Date of Offer', offerDate],
  ];

  let yPos = 115;
  details.forEach(([label, value]) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...muted);
    doc.text(`${label}:`, 28, yPos);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(...dark);
    doc.text(String(value), 82, yPos);
    yPos += 9.5;
  });

  // Embed QR Code on right
  const qrDataUrl = await generateOfferQrDataUrl(placement);
  doc.setFillColor(255, 255, 255);
  doc.setDrawColor(...primary);
  doc.roundedRect(pageW - 76, 98, 54, 62, 3, 3, 'FD');
  doc.addImage(qrDataUrl, 'PNG', pageW - 71, 102, 44, 44);
  doc.setTextColor(...primary);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text('SCAN TO VERIFY', pageW - 62.5, 151);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(6.8);
  doc.setTextColor(...muted);
  doc.text('Public Recruiter Audit', pageW - 62, 156);

  // Cryptographic Signature Footer Box
  doc.setFillColor(241, 245, 249);
  doc.roundedRect(22, 160, pageW - 44, 24, 2, 2, 'F');
  doc.setFont('courier', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(...dark);
  doc.text(`SHA-256 DIGEST : ${placement.certificateHash || 'N/A'}`, 26, 168);
  doc.text(`HMAC SIGNATURE : ${placement.certificateSignature || 'N/A'}`, 26, 174);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(...muted);
  doc.text(`Public Audit URL: ${buildVerifyUrl(placement)}`, 26, 180);

  doc.save(`${placement.verificationId || 'Offer-Certificate'}.pdf`);
}
