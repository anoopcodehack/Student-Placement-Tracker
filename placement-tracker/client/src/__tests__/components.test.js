import React from 'react';
import { render, screen } from '@testing-library/react';
import StatCard from '../components/StatCard';
import EmptyState from '../components/EmptyState';

describe('UI Component Unit Tests', () => {
  describe('<StatCard />', () => {
    it('renders label, value, and suffix correctly', () => {
      render(
        <StatCard
          icon="bi-people"
          iconBg="#e0f2fe"
          iconColor="#0284c7"
          value="120"
          label="Total Placed Students"
          suffix="+"
        />
      );

      expect(screen.getByText('120+')).toBeInTheDocument();
      expect(screen.getByText('Total Placed Students')).toBeInTheDocument();
    });

    it('renders positive trend indicator with arrow up', () => {
      render(
        <StatCard
          icon="bi-graph-up"
          value="85"
          label="Placement Rate"
          suffix="%"
          trend={12.5}
          trendLabel="vs last year"
        />
      );

      expect(screen.getByText(/↑.*12.5%/)).toBeInTheDocument();
      expect(screen.getByText('vs last year')).toBeInTheDocument();
    });

    it('renders negative trend indicator with arrow down', () => {
      render(
        <StatCard
          icon="bi-graph-down"
          value="4"
          label="Pending Backlogs"
          trend={-5}
        />
      );

      expect(screen.getByText(/↓.*5%/)).toBeInTheDocument();
    });
  });

  describe('<EmptyState />', () => {
    it('renders title and message with default values', () => {
      render(<EmptyState />);
      expect(screen.getByText('Nothing here')).toBeInTheDocument();
      expect(screen.getByText('No data found.')).toBeInTheDocument();
    });

    it('renders custom title, message, and action element', () => {
      render(
        <EmptyState
          title="No Companies Found"
          message="Please add a company or clear search filters."
          action={<button>Add Company</button>}
        />
      );

      expect(screen.getByText('No Companies Found')).toBeInTheDocument();
      expect(screen.getByText('Please add a company or clear search filters.')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Add Company' })).toBeInTheDocument();
    });
  });
});
