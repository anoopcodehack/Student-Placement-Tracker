import {
  formatDate,
  formatPackage,
  cgpaColor,
  pkgColor,
  getInitials,
  placementRate,
  BRANCHES,
  SKILLS_LIST,
  INDUSTRIES,
  CHART_COLORS,
} from '../utils/helpers';

describe('helpers.js utility functions', () => {
  describe('formatDate', () => {
    it('returns a dash when date is null or undefined', () => {
      expect(formatDate(null)).toBe('—');
      expect(formatDate(undefined)).toBe('—');
      expect(formatDate('')).toBe('—');
    });

    it('formats valid date correctly into en-IN readable format', () => {
      const formatted = formatDate('2026-05-15');
      expect(formatted).toMatch(/15.*May.*2026/);
    });
  });

  describe('formatPackage', () => {
    it('returns a dash when package is empty, 0, or null', () => {
      expect(formatPackage(null)).toBe('—');
      expect(formatPackage(0)).toBe('—');
      expect(formatPackage('')).toBe('—');
    });

    it('formats package amount with rupee sign and LPA suffix', () => {
      expect(formatPackage(14)).toBe('₹14 LPA');
      expect(formatPackage('8.5')).toBe('₹8.5 LPA');
    });
  });

  describe('cgpaColor', () => {
    it('returns green (#059669) for CGPA >= 8', () => {
      expect(cgpaColor(8.0)).toBe('#059669');
      expect(cgpaColor(9.5)).toBe('#059669');
    });

    it('returns orange (#d97706) for 6 <= CGPA < 8', () => {
      expect(cgpaColor(6.0)).toBe('#d97706');
      expect(cgpaColor(7.99)).toBe('#d97706');
    });

    it('returns red (#dc2626) for CGPA < 6', () => {
      expect(cgpaColor(5.99)).toBe('#dc2626');
      expect(cgpaColor(4.0)).toBe('#dc2626');
    });
  });

  describe('pkgColor', () => {
    it('returns purple (#7c3aed) for pkg >= 20', () => {
      expect(pkgColor(20)).toBe('#7c3aed');
      expect(pkgColor(45)).toBe('#7c3aed');
    });

    it('returns blue (#1a56db) for 10 <= pkg < 20', () => {
      expect(pkgColor(10)).toBe('#1a56db');
      expect(pkgColor(19.9)).toBe('#1a56db');
    });

    it('returns green (#059669) for 5 <= pkg < 10', () => {
      expect(pkgColor(5)).toBe('#059669');
      expect(pkgColor(9.9)).toBe('#059669');
    });

    it('returns slate (#64748b) for pkg < 5', () => {
      expect(pkgColor(4.5)).toBe('#64748b');
      expect(pkgColor(3)).toBe('#64748b');
    });
  });

  describe('getInitials', () => {
    it('extracts two uppercase initials from full names', () => {
      expect(getInitials('Rahul Sharma')).toBe('RS');
      expect(getInitials('Sundar Pichai')).toBe('SP');
      expect(getInitials('John')).toBe('J');
      expect(getInitials('')).toBe('');
    });
  });

  describe('placementRate', () => {
    it('calculates percentage accurately with one decimal place', () => {
      expect(placementRate(50, 100)).toBe('50.0');
      expect(placementRate(1, 3)).toBe('33.3');
      expect(placementRate(0, 50)).toBe('0.0');
    });

    it('returns 0.0 when total is 0 or falsy', () => {
      expect(placementRate(0, 0)).toBe('0.0');
      expect(placementRate(5, 0)).toBe('0.0');
    });
  });

  describe('Constants verification', () => {
    it('contains essential engineering branches', () => {
      expect(BRANCHES).toContain('CSE');
      expect(BRANCHES).toContain('ECE');
      expect(BRANCHES).toContain('IT');
    });

    it('contains standard technical skill list', () => {
      expect(SKILLS_LIST).toContain('JavaScript');
      expect(SKILLS_LIST).toContain('Python');
      expect(SKILLS_LIST).toContain('DSA');
    });

    it('contains common placement industry sectors', () => {
      expect(INDUSTRIES).toContain('IT');
      expect(INDUSTRIES).toContain('Product');
      expect(INDUSTRIES).toContain('Finance');
    });

    it('provides chart color palette array', () => {
      expect(CHART_COLORS.length).toBeGreaterThanOrEqual(10);
    });
  });
});
