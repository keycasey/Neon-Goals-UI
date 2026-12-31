import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { apiClient } from '@/services/apiClient';
import { useAuthStore } from '@/store/useAuthStore';
import { WorkroomOwnerPairing } from './WorkroomOwnerPairing';

const state = useAuthStore.getState();
const endpoint = '/team-access/projects/pilot/pairing';
const view = () => ({
  transactionId:'9d90d45c-1b97-4720-8ca1-0c22ed083899',
  phrase:'0123-4567-89ab-cdef',
  scopeLabel:'Private Workroom pilot',
  expiresAt:new Date(Date.now()+60_000).toISOString(),
});

beforeEach(()=>{
  useAuthStore.setState({isDemoMode:false,user:{id:'fixture-owner'} as never});
});
afterEach(()=>{
  vi.restoreAllMocks();
  useAuthStore.setState(state);
});

it('requires an explicit start and verified DM confirmation, sends no phrase, and clears it after completion',async()=>{
  const pending = view();
  const post = vi.spyOn(apiClient,'post').mockResolvedValueOnce(pending).mockResolvedValueOnce({confirmed:true}).mockResolvedValueOnce({paired:true});
  render(<WorkroomOwnerPairing/>);
  expect(post).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button',{name:'Link Discord account'}));
  await screen.findByText(pending.phrase);
  expect(screen.getByText(/Discord bot’s direct message/)).toBeVisible();
  expect(screen.getByText(/Never post this phrase/)).toBeVisible();
  expect(screen.queryByText(/pilot thread/i)).toBeNull();
  expect(post).toHaveBeenNthCalledWith(1,endpoint+'/start',{action:'start_owner_pairing'});
  expect(post).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('button',{name:/Finish pairing/})).toBeNull();
  await screen.findByText('Owner paired. No team, worker, or project access was created.',{}, {timeout:3000});
  expect(post).toHaveBeenNthCalledWith(2,endpoint+'/confirmation',{transactionId:pending.transactionId},true,expect.any(AbortSignal));
  expect(post).toHaveBeenCalledTimes(3);
  expect(post).toHaveBeenNthCalledWith(3,endpoint+'/complete',{
    action:'complete_owner_pairing',transactionId:pending.transactionId,
  });
  expect(screen.queryByText(pending.phrase)).toBeNull();
});

it('refuses extra data, hides the flow in demo mode, and drops the view on account switch',async()=>{
  const pending = view();
  const post = vi.spyOn(apiClient,'post')
    .mockResolvedValueOnce({...pending,ownerRef:'must-not-render'})
    .mockResolvedValueOnce(pending);
  render(<WorkroomOwnerPairing/>);
  fireEvent.click(screen.getByRole('button',{name:'Link Discord account'}));
  await screen.findByRole('status');
  expect(screen.queryByText('must-not-render')).toBeNull();
  expect(screen.queryByText(pending.phrase)).toBeNull();
  fireEvent.click(screen.getByRole('button',{name:'Link Discord account'}));
  await screen.findByText(pending.phrase);
  act(()=>useAuthStore.setState({user:{id:'another-fixture-owner'} as never}));
  expect(screen.queryByText(pending.phrase)).toBeNull();
  expect(screen.queryByRole('button',{name:'The phrases match. Finish pairing'})).toBeNull();
  act(()=>useAuthStore.setState({isDemoMode:true}));
  await waitFor(()=>expect(screen.queryByRole('region',{name:'Link your Discord account'})).toBeNull());
  expect(post).toHaveBeenCalledTimes(2);
});

it.each([undefined,'false','true'])('offers fallback only when explicitly enabled (%s)',async flag=>{
  vi.stubEnv('VITE_WORKROOM_SETTINGS_OAUTH_ENABLED',flag);
  try {
    const pending = view();
    const post = vi.spyOn(apiClient,'post').mockResolvedValueOnce(pending);
    const panel=render(<WorkroomOwnerPairing/>);
    fireEvent.click(screen.getByRole('button',{name:'Link Discord account'}));
    await screen.findByText(pending.phrase);
    expect(screen.getByText(/Discord bot’s direct message/)).toBeVisible();
    expect(Boolean(screen.queryByRole('button',{name:/No DM/}))).toBe(flag==='true');
    expect(post).toHaveBeenCalledTimes(1);
    panel.unmount();
  } finally { vi.unstubAllEnvs(); }
});
