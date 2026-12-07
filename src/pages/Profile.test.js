// Profile-page redemption UX (#6 first slice): the redeem form's four states
// (success, invalid, already redeemed, rate limited), the tier refresh after a
// successful redemption, and the grant end date on the Membership row.

// jest-dom matchers are per-file here: the repo has no global setupTests.js.
import '@testing-library/jest-dom';
import { render, screen, waitFor, fireEvent } from '@testing-library/react';
import Profile from './Profile';
import { useAuth } from '../contexts/AuthContext';
import { redeemCode, RedemptionError } from '../services/redemptionApi';

jest.mock('../contexts/AuthContext', () => ({
  useAuth: jest.fn(),
}));

// Keep the real router exports (AiPoolPills renders a <Link>, which needs both
// the real component and a Router context); only stub navigation.
jest.mock('react-router-dom', () => ({
  ...jest.requireActual('react-router-dom'),
  useNavigate: () => jest.fn(),
}));
const { MemoryRouter } = require('react-router-dom');
const renderProfile = () => render(<MemoryRouter><Profile /></MemoryRouter>);

jest.mock('../services/redemptionApi', () => {
  class RedemptionError extends Error {
    constructor(message, code) {
      super(message);
      this.code = code;
    }
  }
  return { redeemCode: jest.fn(), RedemptionError };
});

// Display-only session getters behind the AI usage row (#6 visibility slice).
// Defaults (undefined) hide the row, matching a guest/free session, so the
// redemption tests above render unchanged.
jest.mock('../game/entitlements', () => ({
  ...jest.requireActual('../game/entitlements'),
  getHubEntitlementsSnapshot: jest.fn(),
  getUsageSnapshot: jest.fn(),
}));
const { getHubEntitlementsSnapshot, getUsageSnapshot } = require('../game/entitlements');

// Marketing email preference (hub-stored, via the Worker). Default: the hub
// is unreachable, so the row stays hidden and the tests above are unaffected.
jest.mock('../services/marketingApi', () => ({
  ...jest.requireActual('../services/marketingApi'),
  fetchMarketingPreference: jest.fn(() => Promise.resolve(null)),
  saveMarketingPreference: jest.fn(),
}));
const { fetchMarketingPreference, saveMarketingPreference } = require('../services/marketingApi');

const USER = {
  id: 'user-1',
  email: 'player@example.com',
  created_at: '2026-01-01T00:00:00Z',
  last_sign_in_at: '2026-07-01T00:00:00Z',
};

function mockAuth(overrides = {}) {
  const auth = {
    user: USER,
    tier: 'free',
    tierExpiresAt: null,
    refreshTier: jest.fn().mockResolvedValue('member'),
    signOut: jest.fn(),
    ...overrides,
  };
  useAuth.mockReturnValue(auth);
  return auth;
}

function typeAndRedeem(code = 'ABCD-EFGH-JKLM') {
  fireEvent.change(screen.getByLabelText(/redeem a code/i), { target: { value: code } });
  fireEvent.click(screen.getByRole('button', { name: /^redeem$/i }));
}

describe('Profile redemption', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('success: confirms the granted tier and end date, and refreshes the tier state', async () => {
    const auth = mockAuth();
    redeemCode.mockResolvedValue({ tier: 'member', expiresAt: '2026-08-06T12:00:00.000Z' });
    renderProfile();

    typeAndRedeem('abcd efgh jklm');

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(/code redeemed: member unlocked/i);
    });
    expect(screen.getByRole('status')).toHaveTextContent(
      new RegExp(`membership active until ${new Date('2026-08-06T12:00:00.000Z').toLocaleDateString()}`, 'i')
    );
    expect(redeemCode).toHaveBeenCalledWith('abcd efgh jklm');
    // Gates unlock without re-login: the same re-resolve sign-in uses.
    expect(auth.refreshTier).toHaveBeenCalledTimes(1);
    // The input clears for the next code.
    expect(screen.getByLabelText(/redeem a code/i)).toHaveValue('');
  });

  it('invalid code: one friendly line covering expired/disabled/exhausted/unknown', async () => {
    mockAuth();
    redeemCode.mockRejectedValue(new RedemptionError('That code is not valid', 'code_invalid'));
    renderProfile();

    typeAndRedeem();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/that code is not valid/i);
    });
    expect(useAuth().refreshTier).not.toHaveBeenCalled();
  });

  it('already redeemed: its own distinct message', async () => {
    mockAuth();
    redeemCode.mockRejectedValue(new RedemptionError('already', 'already_redeemed'));
    renderProfile();

    typeAndRedeem();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        /already redeemed this code on this account/i
      );
    });
  });

  it('rate limited: "too many attempts today"', async () => {
    mockAuth();
    redeemCode.mockRejectedValue(new RedemptionError('slow down', 'rate_limited'));
    renderProfile();

    typeAndRedeem();

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(/too many attempts today/i);
    });
  });

  it('shows the grant end date on the Membership row when the tier is grant-backed', () => {
    mockAuth({ tier: 'member', tierExpiresAt: '2026-08-06T12:00:00.000Z' });
    renderProfile();

    expect(screen.getByText('🔱 Member')).toBeInTheDocument();
    expect(
      screen.getByText(
        new RegExp(`active until ${new Date('2026-08-06T12:00:00.000Z').toLocaleDateString()}`)
      )
    ).toBeInTheDocument();
  });

  it('shows no end date for a stored (not time-boxed) tier', () => {
    mockAuth({ tier: 'premium', tierExpiresAt: null });
    renderProfile();

    expect(screen.getByText('💎 Premium')).toBeInTheDocument();
    expect(screen.queryByText(/active until/i)).not.toBeInTheDocument();
  });

  it('disables the Redeem button while the input is empty', () => {
    mockAuth();
    renderProfile();
    expect(screen.getByRole('button', { name: /^redeem$/i })).toBeDisabled();
  });
});

describe('Profile AI usage row (#6 visibility slice)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows the premium allowance meter for a member with usage data', () => {
    mockAuth({ tier: 'member' });
    getUsageSnapshot.mockReturnValue({
      premiumDaily: { used: 7, limit: 100 },
      premiumMonthly: { used: 42, limit: 800 },
    });
    renderProfile();

    expect(screen.getByText('AI usage')).toBeInTheDocument();
    expect(
      screen.getByText(/Premium generations: 7 of 100 today\s*· 42 of 800 this month/)
    ).toBeInTheDocument();
  });

  it('shows the hub credit balance, worded as granted (ledger has no debits yet)', () => {
    mockAuth({ tier: 'member' });
    getHubEntitlementsSnapshot.mockReturnValue({
      tier: 'members',
      credits: { month: '2026-07', balance: 800 },
    });
    renderProfile();

    expect(screen.getByText(/AI credits granted this month: 800/)).toBeInTheDocument();
    expect(screen.getByText(/managed at octonion\.io/)).toBeInTheDocument();
  });

  it('hides the row entirely when there is no usage and no credit data (free/guest)', () => {
    mockAuth({ tier: 'free' });
    renderProfile();

    expect(screen.queryByText('AI usage')).not.toBeInTheDocument();
    expect(screen.queryByText(/Premium generations/)).not.toBeInTheDocument();
  });
});

describe('Profile: email updates', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockAuth();
  });

  it('hides the row when the preference cannot be loaded', async () => {
    fetchMarketingPreference.mockRejectedValue(new Error('hub down'));
    renderProfile();
    await waitFor(() => expect(fetchMarketingPreference).toHaveBeenCalled());
    expect(screen.queryByLabelText('Email updates')).not.toBeInTheDocument();
  });

  it('shows the saved choice and saves a change', async () => {
    fetchMarketingPreference.mockResolvedValue({ asked: true, emailOptIn: false, updatedAt: null });
    saveMarketingPreference.mockResolvedValue({ asked: true, emailOptIn: true, updatedAt: null });
    renderProfile();
    const box = await screen.findByLabelText('Email updates');
    expect(box).not.toBeChecked();
    fireEvent.click(box);
    await waitFor(() => expect(saveMarketingPreference).toHaveBeenCalledWith(true));
    expect(await screen.findByText("You're on the list.")).toBeInTheDocument();
    expect(screen.getByLabelText('Email updates')).toBeChecked();
  });

  it('reports a failed save and keeps the old choice', async () => {
    fetchMarketingPreference.mockResolvedValue({ asked: true, emailOptIn: true, updatedAt: null });
    saveMarketingPreference.mockRejectedValue(new Error('nope'));
    renderProfile();
    const box = await screen.findByLabelText('Email updates');
    fireEvent.click(box);
    expect(await screen.findByRole('alert')).toHaveTextContent("Couldn't save that");
    expect(screen.getByLabelText('Email updates')).toBeChecked();
  });
});
